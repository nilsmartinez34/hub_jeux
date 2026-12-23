'use strict';

/* ===== Hub Jeux — utilitaires partagés ===== */

/* ---------- Thème sauvegardé (appliqué sur toutes les pages) ---------- */
try{
  var _savedTheme=localStorage.getItem('hub-theme');
  if(_savedTheme) document.documentElement.setAttribute('data-theme',_savedTheme);
}catch(e){}

/* ---------- Utilitaires DOM ---------- */
function $(sel, root){ return (root || document).querySelector(sel); }
function $$(sel, root){ return Array.prototype.slice.call((root || document).querySelectorAll(sel)); }

function shuffle(arr){
  for(var i=arr.length-1;i>0;i--){
    var j=Math.floor(Math.random()*(i+1));
    var t=arr[i];arr[i]=arr[j];arr[j]=t;
  }
  return arr;
}
function pick(arr){ return arr[Math.floor(Math.random()*arr.length)]; }

/* Bandeau de texte sous le jeu */
function message(t){ var el=$('#message'); if(el) el.textContent=t; }

/* ---------- Records (localStorage, sans planter s'il est bloqué) ---------- */
function loadNumber(key){
  try{ var n=parseInt(localStorage.getItem(key),10); return isNaN(n)?null:n; }catch(e){ return null; }
}
function saveNumber(key,value){ try{ localStorage.setItem(key,String(value)); }catch(e){} }

/* ---------- Sons (WebAudio, aucun fichier requis) ---------- */
var _audioCtx=null;
function beep(freq, dur, type, vol){
  freq=freq||520; dur=dur||0.08; type=type||'square'; vol=vol||0.04;
  try{
    var AC=window.AudioContext||window.webkitAudioContext;
    if(!AC) return;
    _audioCtx=_audioCtx||new AC();
    if(_audioCtx.state==='suspended') _audioCtx.resume();
    var o=_audioCtx.createOscillator();
    var g=_audioCtx.createGain();
    o.type=type;o.frequency.value=freq;
    g.gain.setValueAtTime(vol,_audioCtx.currentTime);
    g.gain.exponentialRampToValueAtTime(0.0001,_audioCtx.currentTime+dur);
    o.connect(g);g.connect(_audioCtx.destination);
    o.start();o.stop(_audioCtx.currentTime+dur);
  }catch(e){}
}
function fanfare(){
  [523,659,784,1047].forEach(function(f,i){
    setTimeout(function(){ beep(f,0.16,'triangle',0.05); }, i*130);
  });
}

/* ---------- Confettis ---------- */
function reducedMotion(){
  return !!(window.matchMedia&&matchMedia('(prefers-reduced-motion: reduce)').matches);
}
function confetti(count){
  if(reducedMotion()) return;
  count=count||140;
  var cv=document.createElement('canvas');
  cv.style.cssText='position:fixed;inset:0;pointer-events:none;z-index:1200';
  document.body.appendChild(cv);
  var ctx=cv.getContext('2d');
  var dpr=window.devicePixelRatio||1;
  var W=window.innerWidth,H=window.innerHeight;
  cv.width=W*dpr;cv.height=H*dpr;cv.style.width=W+'px';cv.style.height=H+'px';ctx.scale(dpr,dpr);
  var colors=['#f43f5e','#f59e0b','#10b981','#3b82f6','#8b5cf6','#ec4899','#facc15'];
  var parts=[];
  for(var i=0;i<count;i++){
    parts.push({
      x:Math.random()*W,y:-20-Math.random()*H*0.4,
      w:5+Math.random()*7,h:7+Math.random()*8,
      c:colors[Math.floor(Math.random()*colors.length)],
      vx:(Math.random()-0.5)*2.4,vy:2+Math.random()*3.5,
      r:Math.random()*Math.PI,vr:(Math.random()-0.5)*0.25
    });
  }
  var start=performance.now();
  function tick(t){
    ctx.clearRect(0,0,W,H);
    for(var i=0;i<parts.length;i++){
      var p=parts[i];
      p.x+=p.vx;p.y+=p.vy;p.vy+=0.05;p.r+=p.vr;
      ctx.save();ctx.translate(p.x,p.y);ctx.rotate(p.r);
      ctx.fillStyle=p.c;ctx.fillRect(-p.w/2,-p.h/2,p.w,p.h);
      ctx.restore();
    }
    if(t-start<2800) requestAnimationFrame(tick); else cv.remove();
  }
  requestAnimationFrame(tick);
}

/* ---------- Fenêtre de fin de partie ---------- */
/* opts : emoji, title, text, content (élément DOM), onReplay, home,
   buttons ([{label,primary,action}] : remplace « Rejouer » et « Accueil »). */
var _winReturnFocus=null,_winTimer=null;
function winOpen(){ return !!$('.modal-backdrop'); }
/* Ouverture différée, annulée si une nouvelle partie démarre entre-temps. */
function showWinLater(opts, delay){
  clearTimeout(_winTimer);
  _winTimer=setTimeout(function(){ showWin(opts); },delay);
}
function showWin(opts){
  hideWin();
  _winReturnFocus=document.activeElement;
  var back=document.createElement('div');
  back.className='modal-backdrop';
  back.innerHTML=
    '<div class="modal" role="dialog" aria-modal="true" aria-labelledby="winTitle">'+
      '<div class="modal-emoji"></div><h2 id="winTitle"></h2><p></p><div class="row"></div>'+
    '</div>';
  back.querySelector('.modal-emoji').textContent=opts.emoji||'🏆';
  back.querySelector('h2').textContent=opts.title||'Bravo !';
  back.querySelector('p').textContent=opts.text||'';
  var row=back.querySelector('.row');
  if(opts.content) row.parentNode.insertBefore(opts.content,row);
  var buttons=opts.buttons||(opts.onReplay?[{label:'Rejouer',primary:true,action:opts.onReplay}]:[]);
  buttons.forEach(function(def){
    var b=document.createElement('button');
    b.type='button';b.textContent=def.label;
    b.className='btn btn-big '+(def.primary?'btn-primary':'btn-ghost');
    b.addEventListener('click',function(){ hideWin(); def.action(); });
    row.appendChild(b);
  });
  if(!opts.buttons){
    var home=document.createElement('a');
    home.className='btn btn-ghost btn-big';home.textContent='Accueil';
    home.href=opts.home||'../index.html';row.appendChild(home);
  }
  back.addEventListener('keydown',function(e){
    if(e.key==='Escape'){
      /* Avec des boutons imposés, fermer laisserait le joueur sans suite. */
      if(!opts.buttons) hideWin();
      e.preventDefault();return;
    }
    if(e.key!=='Tab')return;
    var items=$$('button:not([disabled]),a[href]',back);
    if(!items.length){e.preventDefault();return;}
    var first=items[0],last=items[items.length-1];
    if(e.shiftKey&&document.activeElement===first){last.focus();e.preventDefault();}
    else if(!e.shiftKey&&document.activeElement===last){first.focus();e.preventDefault();}
  });
  document.body.appendChild(back);
  setTimeout(function(){var first=back.querySelector('button,a[href]');if(first)first.focus();},60);
}
function hideWin(){
  clearTimeout(_winTimer);_winTimer=null;
  var back=$('.modal-backdrop');if(!back)return;
  back.remove();
  if(_winReturnFocus&&document.contains(_winReturnFocus))_winReturnFocus.focus();
  _winReturnFocus=null;
}

/* ---------- Navigation clavier dans une grille de boutons ---------- */
/* cols peut être un nombre ou une fonction retournant le nombre de colonnes.
   Les cases désactivées gardent leur place : les flèches les enjambent. */
function gridKeyboard(container, cols){
  document.addEventListener('keydown',function(e){
    if(winOpen()) return;
    var c=typeof cols==='function'?cols():cols;
    var step=e.key==='ArrowRight'?1:e.key==='ArrowLeft'?-1:e.key==='ArrowDown'?c:e.key==='ArrowUp'?-c:0;
    if(!step) return;
    var items=$$('button',container);
    var i=items.indexOf(document.activeElement);
    if(i<0){
      /* Rien de sélectionné : la première flèche entre dans la grille. */
      if(document.activeElement&&document.activeElement!==document.body) return;
      var first=items.filter(function(b){ return !b.disabled; })[0];
      if(first){ first.focus(); e.preventDefault(); }
      return;
    }
    e.preventDefault();
    for(var n=i+step;n>=0&&n<items.length;n+=step){
      if(!items[n].disabled){ items[n].focus(); return; }
    }
  });
}
/* Reconstruit une grille sans faire perdre sa place au joueur clavier. */
function keepFocus(container, rebuild){
  var i=$$('button',container).indexOf(document.activeElement);
  rebuild();
  if(i<0) return;
  var b=$$('button',container)[i];
  if(b&&!b.disabled) b.focus();
}
/* Vrai si la touche doit rester au bouton ou au lien qui a le focus. */
function keyBelongsToControl(e){
  return !!(e.target&&e.target.closest&&e.target.closest('button,a,input,select,textarea'));
}

/* Jeux d'adresse : après un clic de souris ou de doigt, le bouton rend le focus,
   sinon Espace le réactiverait au lieu de tirer. Au clavier (detail=0), il le garde. */
document.addEventListener('click',function(e){
  if(!e.detail||winOpen()||!document.body.classList.contains('arcade-page')) return;
  var b=e.target.closest&&e.target.closest('button');
  if(b) b.blur();
});

/* ---------- Canvas net sur tous les écrans ---------- */
/* Le jeu dessine toujours en W x H ; la résolution réelle suit l'affichage. */
function fitCanvas(canvas, W, H){
  var ctx=canvas.getContext('2d');
  function resize(){
    var shown=canvas.getBoundingClientRect().width||W;
    var scale=Math.max(1,Math.min(3,shown*(window.devicePixelRatio||1)/W));
    var w=Math.round(W*scale),h=Math.round(H*scale);
    if(canvas.width!==w||canvas.height!==h){ canvas.width=w;canvas.height=h; }
    ctx.setTransform(w/W,0,0,h/H,0,0);
  }
  window.addEventListener('resize',resize);
  resize();
  return ctx;
}
/* Position du pointeur dans le repère du jeu */
function canvasPoint(canvas, e, W, H){
  var rect=canvas.getBoundingClientRect();
  return {x:(e.clientX-rect.left)*(W/rect.width),y:(e.clientY-rect.top)*(H/rect.height)};
}
