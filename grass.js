/* Native Grass.set_stage uses eight persistent sprite alternatives per growth stage. */
(() => {
  'use strict';
  const data=globalThis.ClassicGrassData, atlas=new Image(), variants=new WeakMap();
  atlas.src=(globalThis.classicAtlasURL?.('assets/grass.png') ?? 'assets/grass.png');

  function mix(value) {
    value=Math.imul(value^(value>>>16),0x7feb352d);
    value=Math.imul(value^(value>>>15),0x846ca68b);
    return (value^(value>>>16))>>>0;
  }
  // Gradients along y=0 of the engine's periodic 2D Perlin noise. WindManager
  // samples this single slice at offset+x/5 as its offset advances with wind.
  const gradients='++--0+-+-0-+000++-+-00+0-0---00+++00--00+0+++--0-0+-0+++-++-0--00+-0-+++00--+0+00-+-+-0-0-00-+0-0-0+--000+00-0000++++--+-+--000-+00-0+-0++-0-0+-+0+--00++--0-+0-+++-+-00-0-00++++0+0+0--000+-+--00++-++------0+-0-+++0+0++000++-0-00+-000-000+0++0-+00--0-0+000-';
  const slopes=Array.from(gradients,c=>c==='+'?1:c==='-'?-1:0);
  const windClock=new WeakMap();
  function windNoise(x){
    const n=Math.abs(x),i=Math.floor(n),v=n-i;
    const fade=v*v*v*(v*(v*6-15)+10);
    return .465273082+.674308836*((1-fade)*v*slopes[i&255]+fade*(v-1)*slopes[(i+1)&255]);
  }
  function windSample(state,time,wind,x,capped=false){
    let record=windClock.get(state);
    if(!record||time<record.time){record={time:0,offset:0};windClock.set(state,record);}
    record.offset-=(time-record.time)*wind*1.2;record.time=time;
    const noise=windNoise(record.offset+(x===undefined?.2:x*.2));
    return wind*(capped?Math.min(1,1.5*noise):noise);
  }
  globalThis.classicWind={sample:windSample,noise:windNoise};

  function variant(state,patch) {
    let variant=variants.get(patch);
    if(variant!==undefined)return variant;
    // Cosmetic variation remains stable on save/load without consuming ecosystem RNG.
    let seed=0;
    for(const c of String(state.seed))seed=Math.imul(seed,31)+c.charCodeAt(0);
    variant=mix(seed^Math.round(patch.x/20));
    variants.set(patch,variant);
    return variant;
  }

  const autumnFrames=new Map();
  function leafTint(seed,autumn){
    const start=.5*mix(seed+1)/4294967295;
    if(autumn<=start)return null;
    const t=Math.min(1,(autumn-start)/(1-start));
    const sat=1-.208/.912+.2*(mix(seed+2)/4294967295-.5);
    const value=Math.min(1,.912+.2*(mix(seed+3)/4294967295-.5)),low=value*(1-sat);
    const green=low+(value-low)*(.776-.208)/(.912-.208);
    return [value,green,low].map(channel=>Math.round(255*(1+t*(channel-1))));
  }
  function dyed(name,tint){
    const key=name+','+tint.join(',');
    let tile=autumnFrames.get(key);
    if(tile)return tile;
    if(autumnFrames.size>=256)autumnFrames.clear();
    const [sx,sy,w,h]=data.frames[name];tile=document.createElement('canvas');tile.width=w;tile.height=h;
    const c=tile.getContext('2d',{willReadFrequently:true});c.drawImage(atlas,sx,sy,w,h,0,0,w,h);
    const im=c.getImageData(0,0,w,h);
    for(let i=0;i<im.data.length;i+=4)for(let k=0;k<3;k++)im.data[i+k]*=tint[k]/255;
    c.putImageData(im,0,0);autumnFrames.set(key,tile);return tile;
  }
  function sprite(g,name,x,y,flip=false,tint=null,bend=0) {
    const [sx,sy,w,h,dx,dy]=data.frames[name];
    const source=tint?dyed(name,tint):atlas,tx=tint?0:sx,ty=tint?0:sy;
    if(!flip&&!bend){g.drawImage(source,tx,ty,w,h,x+dx,y+dy,w,h);return;}
    g.save();g.translate(x,y);if(flip)g.scale(-1,1);
    if(Math.abs(bend*dy)<.5)g.drawImage(source,tx,ty,w,h,dx,dy,w,h);
    else for(let row=0;row<h;row++){
      const shift=Math.round(-(dy+row+.5)*bend);
      g.drawImage(source,tx,ty+row,w,1,dx+(flip?-shift:shift),dy+row,w,1);
    }
    g.restore();
  }

  globalThis.drawClassicGrass=function(g,state,cam,ground,width,light) {
    if(!atlas.complete || !atlas.naturalWidth)return false;
    const scale=40/data.pixelsPerUnit;
    const patches=(state.fauna?.grass||[]).filter(p=>p.x>=cam-80 && p.x<=cam+width+80);
    const y=height=>Math.round(ground/scale+(.875-height)*data.pixelsPerUnit);
    const baseY=y(data.baseY),tallY=y(data.tallY);
    g.save();g.scale(scale,scale);g.imageSmoothingEnabled=false;
    // The tall-grass prefab is behind the ground patches. Its back children
    // share depth and sit thirteen source pixels left and right of its root.
    for(const patch of patches)if(patch.tall && patch.stage===7){
      const choice=variant(state,patch),x=Math.round((patch.x-cam)/scale);
      for(const [index,layer] of data.tall.entries()){
        const n=mix(choice+index+1);
        const worldX=(patch.x-state.campX)/40-4+layer.offsetX/32;
        const bend=light && layer.name!=='Grass Tall'?.1875*windSample(state,state.elapsed,light.wind,worldX,true):0;
        const tint=light?.autumn>0?leafTint(n,light.autumn):null;
        sprite(g,layer.sprites[n%layer.sprites.length],x+layer.offsetX,tallY+layer.offsetY,layer.flip && !!(n&0x100),tint,bend);
      }
    }
    for(const patch of patches){
      const row=data.stages[patch.stage];
      if(row)sprite(g,row[patch.variant??(variant(state,patch)%row.length)],Math.round((patch.x-cam)/scale),baseY);
    }
    g.restore();return true;
  };
})();
