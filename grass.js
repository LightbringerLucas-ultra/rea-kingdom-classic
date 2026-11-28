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

  function sprite(g,name,x,y,flip=false) {
    const [sx,sy,w,h,dx,dy]=data.frames[name];
    if(flip) {
      g.save();g.translate(x,y);g.scale(-1,1);
      g.drawImage(atlas,sx,sy,w,h,dx,dy,w,h);
      g.restore();
    } else g.drawImage(atlas,sx,sy,w,h,x+dx,y+dy,w,h);
  }

  globalThis.drawClassicGrass=function(g,state,cam,ground,width) {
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
        sprite(g,layer.sprites[n%layer.sprites.length],x+layer.offsetX,tallY+layer.offsetY,layer.flip && !!(n&0x100));
      }
    }
    for(const patch of patches){
      const row=data.stages[patch.stage];
      if(row)sprite(g,row[patch.variant??(variant(state,patch)%row.length)],Math.round((patch.x-cam)/scale),baseY);
    }
    g.restore();return true;
  };
})();
