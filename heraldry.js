/* Banner colours belong to the realm and follow the sovereign across its buildings. */
(() => {
  'use strict';
  const fromHex=s=>[1,3,5].map(i=>parseInt(s.slice(i,i+2),16)/255);
  function hsv([r,g,b]){
    const hi=Math.max(r,g,b),lo=Math.min(r,g,b),delta=hi-lo;
    let h=0;
    if(delta)h=(hi===r?(g-b)/delta:hi===g?2+(b-r)/delta:4+(r-g)/delta)/6;
    return [(h+1)%1,hi?delta/hi:0,hi];
  }
  function distance(a,b){
    const [h,s,v]=hsv(a),[hh,ss,vv]=hsv(b),dh=Math.abs(h-hh);
    return (Math.min(dh,1-dh)+Math.abs(s-ss)+2*Math.abs(v-vv))/4;
  }
  function palette(state){
    let hash=2166136261;
    for(const ch of String(state.seed??'classic'))hash=Math.imul(hash^ch.charCodeAt(0),16777619);
    const random=()=>{hash^=hash<<13;hash^=hash>>>17;hash^=hash<<5;return (hash>>>0)/4294967296;};
    function colour(primary=false){
      const chromatic=random()<.7;
      if(primary||chromatic){
        const bright=random()<.5,h=random()*6,s=bright?.6:.7,v=bright?.8:.6;
        return [5,3,1].map(i=>{const k=(i+h)%6;return v-v*s*Math.max(0,Math.min(k,4-k,1));});
      }
      const pick=random();return pick<.4?[.1,.1,.1]:pick<.8?[.95,.95,.95]:[1,.77,.3];
    }
    const primary=/^#[\da-f]{6}$/i.test(state.player?.outfitColor)?fromHex(state.player.outfitColor):colour(true);
    let secondary;
    for(let i=0;i<20;i++){secondary=colour();if(distance(primary,secondary)>=.3)break;}
    let emblem=primary,best=-1;
    for(let i=0;i<4;i++){
      const c=colour(),contrast=distance(primary,c)*distance(secondary,c);
      if(contrast>best){best=contrast;emblem=c;}
    }
    return {primary,secondary,emblem,patternIndex:Math.floor(random()*2147483647),emblemIndex:Math.floor(random()*2147483647)};
  }
  function create(state,image,data){
    const colours=state.coatOfArms??palette(state);
    const patternCount=Object.keys(data.frames).filter(k=>/^banner_1_pattern_\d+$/.test(k)).length;
    const emblemCount=Object.keys(data.frames).filter(k=>/^banner_1_emblem_\d+$/.test(k)).length;
    function tint(name,onlyEmblem=false){
      const [sx,sy,w,h,dx,dy]=data.frames[name],sheet=document.createElement('canvas');
      sheet.width=w;sheet.height=h;
      const g=sheet.getContext('2d',{willReadFrequently:true});g.drawImage(image,sx,sy,w,h,0,0,w,h);
      const bitmap=g.getImageData(0,0,w,h),rgba=bitmap.data;
      for(let i=0;i<rgba.length;i+=4){
        if(!rgba[i+3])continue;
        if(onlyEmblem){
          for(let channel=0;channel<3;channel++)rgba[i+channel]*=colours.emblem[channel];
          continue;
        }
        const fill=rgba[i+3]===208?colours.primary:rgba[i+3]===176?colours.secondary:null;
        if(!fill)continue;
        const value=Math.max(rgba[i],rgba[i+1],rgba[i+2]);
        for(let channel=0;channel<3;channel++)rgba[i+channel]=value*fill[channel];
        rgba[i+3]=255;
      }
      g.putImageData(bitmap,0,0);return {sheet,dx,dy};
    }
    return {cloth:tint('banner_1_pattern_'+(colours.patternIndex%patternCount)),
      emblem:tint('banner_1_emblem_'+(colours.emblemIndex%emblemCount),true),
      shield:tint('castle_shield'),empty:tint('castle_shield_banner_0'),full:tint('castle_shield_banner_1')};
  }
  globalThis.classicHeraldry={create,palette};
})();
