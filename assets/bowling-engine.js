'use strict';

/* ===== Bowling — physique et score, sans affichage =====
   Unités : mètres et secondes. x = largeur (0 au centre), z = profondeur
   (0 à la ligne de faute). La piste est raccourcie pour rester lisible. */
var BowlingEngine=(function(){
  var LANE={half:0.525,gutter:0.80,head:9,pit:10.35};
  var BALL={r:0.108,m:6};
  var PIN={r:0.0605,h:0.38,m:1.55,gap:0.3048};
  var FALL_SPEED=0.32;      /* vitesse à partir de laquelle une quille bascule */
  var HOOK=1.1;             /* accélération latérale d'un effet maximal (m/s²) */
  var HOOK_START=3;         /* la boule accroche après ce point */

  function rack(){
    var pins=[],n=1;
    for(var row=0;row<4;row++) for(var c=0;c<=row;c++){
      pins.push(makePin((c-row/2)*PIN.gap,LANE.head+row*PIN.gap*0.866,n++));
    }
    return pins;
  }
  function makePin(x,z,n){
    return {n:n,x:x,z:z,vx:0,vz:0,tilt:0,spin:0,dir:0,down:false,out:false};
  }
  function makeState(pins){
    return {pins:pins||rack(),ball:{x:0,z:0,vx:0,vz:0,hook:0,gutter:0,roll:0,done:true},time:0,hits:0,bumpers:false};
  }
  /* shot : x (départ), angle (radians), speed (m/s), hook (-1 à 1) */
  function launch(s,shot){
    var b=s.ball;
    b.x=shot.x;b.z=0;b.roll=0;b.gutter=0;b.done=false;
    b.vx=Math.sin(shot.angle)*shot.speed;b.vz=Math.cos(shot.angle)*shot.speed;
    b.hook=shot.hook||0;
    s.time=0;s.hits=0;
  }

  /* Point du segment base-sommet d'une quille le plus proche de (x,z) */
  function pinPoint(p,x,z){
    if(!p.down) return {x:p.x,z:p.z};
    var len=PIN.h*Math.sin(p.tilt),dx=Math.sin(p.dir)*len,dz=Math.cos(p.dir)*len;
    var l2=dx*dx+dz*dz;
    var t=l2<1e-6?0:Math.max(0,Math.min(1,((x-p.x)*dx+(z-p.z)*dz)/l2));
    return {x:p.x+dx*t,z:p.z+dz*t};
  }
  /* Choc entre deux corps assimilés à des disques. Retourne la vitesse d'impact. */
  function collide(a,ax,az,ma,ra,b,bx,bz,mb,rb,rest){
    var dx=bx-ax,dz=bz-az,d=Math.sqrt(dx*dx+dz*dz),min=ra+rb;
    if(d>=min||d<1e-9) return 0;
    dx/=d;dz/=d;
    var push=(min-d)/(ma+mb);
    a.x-=dx*push*mb;a.z-=dz*push*mb;b.x+=dx*push*ma;b.z+=dz*push*ma;
    var rel=(a.vx-b.vx)*dx+(a.vz-b.vz)*dz;
    if(rel<=0) return 0;
    var j=(1+rest)*rel/(1/ma+1/mb);
    a.vx-=j*dx/ma;a.vz-=j*dz/ma;b.vx+=j*dx/mb;b.vz+=j*dz/mb;
    return rel;
  }
  function tip(s,p){
    if(p.down) return;
    var v=Math.sqrt(p.vx*p.vx+p.vz*p.vz);
    if(v<FALL_SPEED) return;
    p.down=true;p.dir=Math.atan2(p.vx,p.vz)+(Math.random()-0.5)*0.9;
    p.spin=2+v*1.6;s.hits++;
  }

  function stepBall(s,dt){
    var b=s.ball;
    if(b.done) return;
    if(!b.gutter&&b.z>HOOK_START&&b.z<LANE.head) b.vx+=b.hook*HOOK*dt;
    b.x+=b.vx*dt;b.z+=b.vz*dt;
    b.roll+=Math.sqrt(b.vx*b.vx+b.vz*b.vz)*dt/BALL.r;
    b.vz-=0.12*dt;
    if(!b.gutter&&b.z<LANE.pit){
      if(s.bumpers){
        var lim=LANE.half-BALL.r;
        if(Math.abs(b.x)>lim&&b.x*b.vx>0){b.x=b.x>0?lim:-lim;b.vx*=-0.75;b.hook*=-0.3;}
      }else if(Math.abs(b.x)>LANE.half) b.gutter=b.x>0?1:-1;
    }
    if(b.gutter){b.vx=0;b.x+=(b.gutter*(LANE.half+LANE.gutter)/2-b.x)*Math.min(1,dt*14);}
    if(b.vz<0.6) b.vz=0.6;
    if(b.z>LANE.pit+0.4) b.done=true;
  }
  function stepPin(p,dt){
    if(p.out) return;
    p.x+=p.vx*dt;p.z+=p.vz*dt;
    var v=Math.sqrt(p.vx*p.vx+p.vz*p.vz);
    var brake=(p.down?2.6:5)*dt,k=v>brake?(v-brake)/v:0;
    p.vx*=k;p.vz*=k;
    if(p.down&&p.tilt<Math.PI/2){
      p.spin+=22*Math.sin(p.tilt+0.15)*dt;
      p.tilt=Math.min(Math.PI/2,p.tilt+p.spin*dt);
    }
    /* Joues de part et d'autre du quillier : les quilles y rebondissent */
    if(Math.abs(p.x)>LANE.gutter&&p.x*p.vx>0){p.x=p.x>0?LANE.gutter:-LANE.gutter;p.vx*=-0.55;}
    if(p.z>LANE.pit) p.out=p.down=true;
  }
  function step(s,dt){
    s.time+=dt;
    stepBall(s,dt);
    var b=s.ball,pins=s.pins,i,j,q,q2;
    for(i=0;i<pins.length;i++) stepPin(pins[i],dt);
    if(!b.done&&!b.gutter&&b.z>LANE.head-0.5) for(i=0;i<pins.length;i++){
      if(pins[i].out) continue;
      q=pinPoint(pins[i],b.x,b.z);
      if(collide(b,b.x,b.z,BALL.m,BALL.r,pins[i],q.x,q.z,PIN.m,PIN.r,0.55)) tip(s,pins[i]);
    }
    for(i=0;i<pins.length;i++) for(j=i+1;j<pins.length;j++){
      var a=pins[i],c=pins[j];
      if(a.out||c.out) continue;
      if(Math.abs(a.x-c.x)>0.6||Math.abs(a.z-c.z)>0.6) continue;
      q=pinPoint(a,c.x,c.z);q2=pinPoint(c,q.x,q.z);
      if(collide(a,q.x,q.z,PIN.m,PIN.r,c,q2.x,q2.z,PIN.m,PIN.r,0.6)){tip(s,a);tip(s,c);}
    }
  }
  function settled(s){
    if(s.time>9) return true;
    if(!s.ball.done) return false;
    return s.pins.every(function(p){
      return p.out||(Math.abs(p.vx)+Math.abs(p.vz)<0.03&&(!p.down||p.tilt>=Math.PI/2));
    });
  }
  function standing(s){ return s.pins.filter(function(p){ return !p.down; }); }

  /* ===== Score officiel : le strike compte les deux lancers suivants, le spare le suivant =====
     rolls : quilles abattues à chaque lancer ; count : nombre de frames.
     total : null tant que le bonus n'est pas connu. */
  function score(rolls,count){
    var frames=[],i=0,sum=0,known=true,cur=null;
    for(var f=0;f<count;f++){
      var last=f===count-1,r=rolls.slice(i),mine,pts=null,done;
      if(!last){
        if(r[0]===10){mine=[10];done=true;if(r.length>=3)pts=10+r[1]+r[2];i+=1;}
        else{
          mine=r.slice(0,2);done=mine.length===2;i+=mine.length;
          if(done) pts=mine[0]+mine[1]<10?mine[0]+mine[1]:(r.length>=3?10+r[2]:null);
        }
      }else{
        var bonus=r[0]===10||(r.length>=2&&r[0]+r[1]===10);
        mine=r.slice(0,bonus?3:2);done=mine.length===(bonus?3:2);i+=mine.length;
        if(done) pts=mine.reduce(function(a,b){return a+b;},0);
      }
      if(pts===null) known=false;
      if(known) sum+=pts;
      frames.push({rolls:mine,marks:marks(mine,last),total:known?sum:null,done:done});
      if(!done&&cur===null) cur=f;
    }
    var over=cur===null,active=over?null:frames[cur].rolls;
    return {frames:frames,over:over,frame:over?count-1:cur,roll:over?0:active.length+1,
      provisional:rolls.reduce(function(a,b){return a+b;},0),total:sum,
      freshRack:over||freshRack(active)};
  }
  /* Faut-il un quillier neuf avant le prochain lancer de cette frame ? */
  function freshRack(r){
    if(!r.length) return true;
    if(r.length===1) return r[0]===10;
    return r[1]===10||(r[0]!==10&&r[0]+r[1]===10);
  }
  function marks(r,last){
    var out=[];
    for(var i=0;i<r.length;i++){
      var spare=(i===1&&r[0]!==10&&r[0]+r[1]===10)||(last&&i===2&&r[0]===10&&r[1]!==10&&r[1]+r[2]===10);
      out.push(spare?'/':r[i]===10?'X':r[i]===0?'–':String(r[i]));
    }
    return out;
  }
  return {LANE:LANE,BALL:BALL,PIN:PIN,rack:rack,makePin:makePin,makeState:makeState,launch:launch,step:step,
    settled:settled,standing:standing,score:score};
})();
