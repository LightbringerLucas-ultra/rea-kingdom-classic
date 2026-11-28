(() => {
  'use strict';
  const byId=id=>document.getElementById(id),menu=byId('menu'),credits=byId('pauseNames');
  const base=new URL('assets/',document.currentScript.src),images={};
  let active=null;
  for(const [name,file] of Object.entries({edge:'pause/shield_edge.png',back:'pause/shield_bg.png',
    shine:'pause/shield_shine.png',day:'pause/daycounter.png',roman:'pause/roman.png',scenery:'classic-scenery.png'})){
    const im=images[name]=new Image();
    im.onload=()=>{if(active)paint();};im.src=new URL(file,base).href;
  }
  function layout(){
    if(!active)return;
    const w=menu.clientWidth,h=menu.clientHeight;
    const scale=Math.min(4,Math.max(w<h?1.55:1,Math.min(w/400,h/200)));
    menu.style.setProperty('--pause-pixel',scale+'px');
  }
  function paint(){
    if(!active || !Object.values(images).every(i=>i.complete && i.naturalWidth))return;
    const shield=byId('pauseShield'),g=shield.getContext('2d');
    g.clearRect(0,0,shield.width,shield.height);g.imageSmoothingEnabled=false;
    g.drawImage(images.back,28,20);
    const coat=globalThis.localClassicCoatFor(active.state);
    // Both native banner slots are twice their sprite's nominal size. Clip
    // their recoloured pixels to the wooden shield below the silver edge.
    g.globalCompositeOperation='source-atop';
    for(const [sprite,top] of [[coat.cloth,2],[coat.emblem,4]]){
      const [sx,sy,w,h,dx,dy]=ClassicSceneryData.frames[sprite];
      g.drawImage(images.scenery,sx,sy,w,h,46+dx*2,top+dy*2,w*2,h*2);
    }
    g.globalCompositeOperation='source-over';
    g.drawImage(images.edge,0,0);g.globalAlpha=.172;g.drawImage(images.shine,28,20);g.globalAlpha=1;

    const day=byId('pauseDay'),ctx=day.getContext('2d'),width=day.width;
    ctx.clearRect(0,0,width,35);ctx.imageSmoothingEnabled=false;
    ctx.drawImage(images.day,0,0,36,35,0,0,36,35);
    for(let x=36;x<width-4;x+=30){
      const w=Math.min(30,width-4-x);
      ctx.drawImage(images.day,36,0,w,35,x,0,w,35);
    }
    ctx.drawImage(images.day,66,0,4,35,width-4,0,4,35);
    const glyphs=[...active.roman].map(c=>ClassicPauseDayGlyphs[c]).filter(Boolean);
    const scale=Math.min(.5,57/Math.max(1,glyphs.reduce((n,a)=>n+a[5],0)));
    let x=40;
    for(const [sx,w,h,dx,dy,advance] of glyphs){
      ctx.drawImage(images.roman,sx,0,w,h,Math.round(x+dx*scale),Math.round(23-dy*scale),w*scale,h*scale);
      x+=advance*scale;
    }
  }
  globalThis.setClassicPause=function(open,state,roman){
    menu.classList.toggle('classicPause',open);
    for(const id of ['pauseWall','pauseShield','pauseDay','pauseCredits','pauseReturn'])byId(id).hidden=!open;
    byId('help').textContent=open?'操作与设置':'操作手册';
    active=open?{state,roman}:null;
    if(!open){if(credits.open)credits.close();return;}
    byId('pauseDay').setAttribute('aria-label','第 '+state.day+' 天');
    layout();paint();
    requestAnimationFrame(()=>{if(active && !credits.open && !byId('guide').open)(byId('play').disabled?byId('other'):byId('play')).focus({preventScroll:true});});
  };
  byId('pauseCredits').addEventListener('click',()=>{
    byId('pauseNameList').textContent=globalThis.classicCredits;credits.showModal();
  });
  menu.addEventListener('keydown',e=>{
    if(!active || !['ArrowUp','ArrowDown','Home','End'].includes(e.key))return;
    const nodes=Array.from(menu.querySelectorAll('.buttons button:not(:disabled)')).filter(b=>!b.hidden);
    const index=nodes.indexOf(document.activeElement);
    const next=e.key==='Home'?0:e.key==='End'?nodes.length-1:(index+(e.key==='ArrowDown'?1:-1)+nodes.length)%nodes.length;
    e.preventDefault();nodes[next].focus();
  });
  window.addEventListener('resize',layout);
})();
