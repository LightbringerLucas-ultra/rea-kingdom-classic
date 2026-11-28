(() => {
  'use strict';
  function opacity(state) {
    if(state.status!=='playing' || state.day<2 || state.time<0)return 0;
    const seconds=state.time*state.dayLength;
    return Math.max(0,Math.min(1,seconds/.3,11-seconds));
  }
  if(typeof module!=='undefined' && module.exports)module.exports={opacity};
  if(typeof document==='undefined')return;

  const font=new Image();
  font.src=new URL('assets/pause/roman.png',document.currentScript.src).href;
  const bitmap=document.getElementById('dawnDay');
  bitmap.style.cssText='position:absolute;left:50%;image-rendering:pixelated;pointer-events:none;transform:translateX(-50%)';
  let lastText='';
  function paint(text) {
    const glyphs=Array.from(text,c=>ClassicPauseDayGlyphs[c]);
    bitmap.width=glyphs.reduce((n,g)=>n+g[5],0);
    bitmap.height=30;
    const ctx=bitmap.getContext('2d');
    let x=0;
    for(const [sx,w,h,left,ascent,advance] of glyphs){
      ctx.drawImage(font,sx,0,w,h,x+left,30-ascent,w,h);
      x+=advance;
    }
    // This overlay's Text is black. The pause atlas contains the same glyph
    // masks coloured for a different material.
    ctx.globalCompositeOperation='source-in';
    ctx.fillStyle='#000';
    ctx.fillRect(0,0,bitmap.width,bitmap.height);
  }
  globalThis.drawClassicDawnDay=function(canvas,state,roman){
    const alpha=opacity(state);
    if(!alpha || !font.naturalWidth){bitmap.hidden=true;return;}
    const text=roman(state.day);
    if(text!==lastText){
      lastText=text;paint(text);bitmap.setAttribute('aria-label','第 '+state.day+' 天');
    }
    const pixel=Math.max(1,Math.round(canvas.clientWidth/canvas.width));
    bitmap.style.width=bitmap.width*pixel+'px';
    bitmap.style.height=bitmap.height*pixel+'px';
    // In the native 512×256 interface, the baseline is 58 logical pixels
    // above centre. The font ascender is 30 pixels.
    bitmap.style.top='calc(50% - '+88*pixel+'px)';
    bitmap.style.opacity=alpha;
    bitmap.hidden=false;
  };
})();
