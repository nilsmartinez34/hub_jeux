'use strict';

/* ===== Mini-golf — parcours et physique, sans affichage =====
   Unités : pixels du terrain (900 x 540) et secondes. */
var GolfEngine=(function(){
  var FIELD={x:45,y:45,w:810,h:450};
  var BALL_R=10,CUP_R=17,CAPTURE_SPEED=430,MAX_SPEED=950,MIN_SPEED=70;
  var ROLL=90,DRAG=0.55,SAND=620;      /* frottements */
  var BOUNCE=0.74;

  /* start : départ ; hole : trou ; walls, water, sand : rectangles ;
     mill : ailes de moulin en rotation {x,y,len,speed} */
  var HOLES=[
    {name:'Entrée',par:2,start:{x:120,y:270},hole:{x:780,y:270},
      walls:[],water:[],sand:[],tip:'Tout droit ! Plus tu t\'éloignes de la balle, plus tu frappes fort.'},
    {name:'Dogleg',par:3,start:{x:120,y:110},hole:{x:780,y:430},
      walls:[{x:400,y:45,w:28,h:290}],water:[],sand:[],tip:'Passe sous le mur, ou joue la bande.'},
    {name:'Obstacle d\'eau',par:3,start:{x:120,y:270},hole:{x:780,y:270},
      walls:[],water:[{x:350,y:135,w:200,h:270}],sand:[],tip:'Contourne l\'étang en t\'aidant des bords.'},
    {name:'Le pont',par:4,start:{x:120,y:120},hole:{x:780,y:420},
      walls:[],water:[{x:300,y:45,w:300,h:180},{x:300,y:315,w:300,h:180}],sand:[],tip:'Place-toi d\'abord en face du pont.'},
    {name:'Bunker',par:3,start:{x:120,y:270},hole:{x:780,y:270},
      walls:[{x:620,y:170,w:24,h:200}],water:[],sand:[{x:380,y:110,w:180,h:320}],tip:'Le sable freine fort : passe à côté ou frappe franchement.'},
    {name:'Slalom',par:4,start:{x:120,y:120},hole:{x:780,y:420},
      walls:[{x:250,y:45,w:28,h:320},{x:450,y:175,w:28,h:320},{x:650,y:45,w:28,h:320}],water:[],sand:[],tip:'Un mur à la fois, en zigzag.'},
    {name:'L\'anneau',par:4,start:{x:120,y:270},hole:{x:660,y:270},
      walls:[{x:570,y:180,w:180,h:20},{x:570,y:340,w:180,h:20},{x:570,y:180,w:20,h:180}],water:[],sand:[],tip:'L\'entrée est derrière : sers-toi de la bande du fond.'},
    {name:'Labyrinthe',par:5,start:{x:120,y:120},hole:{x:785,y:120},
      walls:[{x:200,y:45,w:24,h:310},{x:200,y:345,w:190,h:24},{x:500,y:165,w:24,h:330},{x:680,y:45,w:24,h:310},{x:610,y:331,w:94,h:24}],
      water:[],sand:[],tip:'Descends, traverse, remonte… et recommence !'},
    {name:'Le moulin',par:5,start:{x:110,y:270},hole:{x:795,y:120},
      walls:[{x:715,y:45,w:24,h:250}],
      water:[{x:220,y:45,w:140,h:170},{x:220,y:325,w:140,h:170}],
      sand:[{x:630,y:330,w:85,h:165}],
      mill:{x:510,y:270,len:92,speed:1.5},tip:'Attends que les ailes du moulin te laissent passer.'}
  ];
  var BORDERS=[{x:0,y:0,w:900,h:45},{x:0,y:495,w:900,h:45},{x:0,y:0,w:45,h:540},{x:855,y:0,w:45,h:540}];

  function makeState(h,pos){
    return {h:h,x:pos?pos.x:h.start.x,y:pos?pos.y:h.start.y,vx:0,vy:0,t:0,moving:false,event:null,hit:0};
  }
  function speedFor(p){ return MIN_SPEED+(MAX_SPEED-MIN_SPEED)*Math.max(0,Math.min(1,p)); }
  function shoot(s,angle,p){
    var v=speedFor(p);s.vx=Math.cos(angle)*v;s.vy=Math.sin(angle)*v;s.moving=true;s.event=null;
  }
  function inside(r,x,y){ return x>r.x&&x<r.x+r.w&&y>r.y&&y<r.y+r.h; }
  function inAny(rects,x,y){ return rects.some(function(r){ return inside(r,x,y); }); }

  /* Rebond sur une surface de normale (nx,ny), animée de la vitesse (sx,sy) */
  function bounce(s,nx,ny,sx,sy){
    var rel=(s.vx-sx)*nx+(s.vy-sy)*ny;
    if(rel>=0) return;
    s.vx-=(1+BOUNCE)*rel*nx;s.vy-=(1+BOUNCE)*rel*ny;
    s.hit=Math.max(s.hit,-rel);
  }
  function hitRect(s,r){
    var nx=Math.max(r.x,Math.min(s.x,r.x+r.w)),ny=Math.max(r.y,Math.min(s.y,r.y+r.h));
    var dx=s.x-nx,dy=s.y-ny,d=Math.sqrt(dx*dx+dy*dy);
    if(d>=BALL_R) return;
    if(d<1e-6){
      /* Centre dans le mur : sortie par le côté le plus proche */
      var sides=[[s.x-r.x,-1,0],[r.x+r.w-s.x,1,0],[s.y-r.y,0,-1],[r.y+r.h-s.y,0,1]].sort(function(a,b){return a[0]-b[0];});
      dx=sides[0][1];dy=sides[0][2];s.x+=dx*(sides[0][0]+BALL_R);s.y+=dy*(sides[0][0]+BALL_R);
    }else{dx/=d;dy/=d;s.x+=dx*(BALL_R-d);s.y+=dy*(BALL_R-d);}
    bounce(s,dx,dy,0,0);
  }
  function millAngle(m,t){ return m.speed*t; }
  function hitMill(s,m){
    var base=millAngle(m,s.t);
    for(var k=0;k<2;k++){
      var a=base+k*Math.PI/2,ux=Math.cos(a),uy=Math.sin(a);
      var l=Math.max(-m.len,Math.min(m.len,(s.x-m.x)*ux+(s.y-m.y)*uy));
      var px=m.x+ux*l,py=m.y+uy*l,dx=s.x-px,dy=s.y-py,d=Math.sqrt(dx*dx+dy*dy),min=BALL_R+6;
      if(d>=min) continue;
      if(d<1e-6){dx=-uy;dy=ux;d=1;}
      dx/=d;dy/=d;s.x=px+dx*min;s.y=py+dy*min;
      bounce(s,dx,dy,-uy*l*m.speed,ux*l*m.speed);
      s.moving=true;
    }
  }
  /* Avance de dt (petit pas). s.event : null, 'water' ou 'hole'. */
  function step(s,dt){
    var h=s.h,i;
    s.t+=dt;s.hit=0;
    if(s.event) return;
    if(h.mill) hitMill(s,h.mill);
    if(!s.moving) return;
    s.x+=s.vx*dt;s.y+=s.vy*dt;
    for(i=0;i<BORDERS.length;i++) hitRect(s,BORDERS[i]);
    for(i=0;i<h.walls.length;i++) hitRect(s,h.walls[i]);
    var v=Math.sqrt(s.vx*s.vx+s.vy*s.vy);
    var slow=(ROLL+DRAG*v+(inAny(h.sand,s.x,s.y)?SAND:0))*dt;
    if(v<=slow+2){s.vx=0;s.vy=0;s.moving=false;v=0;}
    else{s.vx*=(v-slow)/v;s.vy*=(v-slow)/v;}
    if(inAny(h.water,s.x,s.y)){s.event='water';s.moving=false;return;}
    var dx=h.hole.x-s.x,dy=h.hole.y-s.y;
    if(dx*dx+dy*dy<CUP_R*CUP_R&&v<CAPTURE_SPEED){s.event='hole';s.moving=false;}
  }
  return {FIELD:FIELD,BALL_R:BALL_R,CUP_R:CUP_R,HOLES:HOLES,makeState:makeState,shoot:shoot,speedFor:speedFor,
    step:step,millAngle:millAngle};
})();
