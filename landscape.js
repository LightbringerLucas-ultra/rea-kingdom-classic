(() => {
  'use strict';
  const scene=globalThis.classicLandscape;
  const atlas=new Image();
  atlas.src=(globalThis.classicAtlasURL?.('assets/landscape.png') ?? 'assets/landscape.png');
  const worldUnit=40;
  globalThis.drawClassicProjectile=function(g,name,x,y,angle=0){
    const id=scene?.projectiles?.[name];
    if(id==null || !atlas.complete || !atlas.naturalWidth)return;
    const [,ax,ay,sw,sh,px,py,ppu]=scene.frames[id], scale=worldUnit/ppu;
    g.save();g.translate(Math.round(x),Math.round(y));g.rotate(angle);
    g.drawImage(atlas,ax,ay,sw,sh,-px*scale,-py*scale,sw*scale,sh*scale);g.restore();
  };
  function blend(a,b,f){return Array.isArray(a)?a.map((v,i)=>v+(b[i]-v)*f):a+(b-a)*f;}
  const stateKeys=new WeakMap();
  function overlay(result,state,weight,parameters){
    if(weight<=0)return;
    let enabled=stateKeys.get(state);
    if(!enabled){
      enabled=parameters.filter(key=>!state.disabled.includes(key));
      stateKeys.set(state,enabled);
    }
    for(const key of enabled)result[key]=blend(result[key],state[key],weight);
  }
  globalThis.classicLightAt=function(s,eye=s.player.x){
    const data=globalThis.classicEnvironment;
    const today=data.days[s.dayArt]||data.days[3748];
    const yesterday=data.days[s.previousDayArt]||today;
    const hour=s.time*24+5;
    let current=s.day===1?today[0][2]:yesterday[3][2],old=current,amount=1,oldAmount=0;
    for(const [begin,end,id] of today){
      if(hour<begin)break;
      old=current;current=id;
      if(old===current){amount=1;oldAmount=0;continue;}
      amount=Math.min(1,(hour-begin)/Math.max(.001,end-begin));
      // Blender.AddState leaves the old weather at full strength until the new
      // fade is complete, then releases it over three scaled seconds.
      oldAmount=1-Math.max(0,Math.min(1,(hour-end)*(s.dayLength||240)/24/3));
    }
    const c={},base=data.states[3705];
    for(const key of data.parameters)c[key]=base[key];
    overlay(c,data.states[old],oldAmount,data.parameters);
    overlay(c,data.states[current],amount,data.parameters);
    const grove=s.groves?.find(r=>eye>r.left && eye<r.right);
    // Forest/AmbientRegion in sharedassets2 shrinks the trigger by four units,
    // and reaches full forest lighting fourteen units further inside.
    const weight=grove?Math.max(0,Math.min(1,(Math.min(eye-grove.left,grove.right-eye)/worldUnit-4)/14)):0;
    overlay(c,data.states[3714],weight,data.parameters);
    return c;
  };
  const shoreTiles=new Map();
  const shoreOrder=new WeakMap();
  function bankObjects(items){
    let sorted=shoreOrder.get(items);
    if(!sorted){
      // Horizontal scenery is generated from left to right. At equal depth
      // the later reed in an overlapping pair paints over its left neighbour.
      sorted=items.slice().sort((a,b)=>b[3]-a[3] || a[1]-b[1]);
      shoreOrder.set(items,sorted);
    }
    return sorted;
  }
  function litTile(id,frame,ambient) {
    let tile=shoreTiles.get(id);
    if(!tile){
      const [,x,y,w,h]=frame,canvas=document.createElement('canvas');
      canvas.width=w;canvas.height=h;
      const ctx=canvas.getContext('2d',{willReadFrequently:true});
      ctx.drawImage(atlas,x,y,w,h,0,0,w,h);
      const pixels=ctx.getImageData(0,0,w,h);
      tile={canvas,ctx,pixels,original:new Uint8ClampedArray(pixels.data),key:null};
      shoreTiles.set(id,tile);
    }
    const key=ambient.slice(0,3).map(value=>Math.round(value*512)).join(',');
    if(key!==tile.key){
      const out=tile.pixels.data,original=tile.original;
      for(let i=0;i<out.length;i+=4){
        out[i]=original[i]*ambient[0];
        out[i+1]=original[i+1]*ambient[1];
        out[i+2]=original[i+2]*ambient[2];
      }
      tile.ctx.putImageData(tile.pixels,0,0);
      tile.key=key;
    }
    return tile.canvas;
  }
  globalThis.drawClassicLandscape=function(g,cam,w,foot,s,range,shoreAmbient,curtain) {
    if(!scene || !atlas.complete || !atlas.naturalWidth)return false;
    const eye=(cam+w/2-s.campX)/worldUnit;
    const backgroundTrees=globalThis.classicBackgroundTrees;
    const terrain=globalThis.classicBackgroundTreeDepth;
    function drawItems(items,look,ratio,blockBase){
      const nativeView=terrain?.viewOrigin(eye,ratio)??backgroundTrees?.viewOrigin(eye);
      for(const [id,pos,y,,sx,sy,generated] of (shoreAmbient?bankObjects(items):items)){
        const frame=scene.frames[id];
        const [,ax,ay,sw,sh,px,py,ppu]=frame;
        const unit=worldUnit/ppu;
        // Level.ApplyParallaxCorrection rounds each tile object's scaled local x
        // to the same 32 px/unit grid as the generated world.
        const at=blockBase==null?pos:Math.round((blockBase+pos)*ratio*32)/32;
        const x=w/2+(at-(generated?nativeView:look))*worldUnit, screenY=foot+(.875-y)*worldUnit;
        if(x+sw*unit*Math.abs(sx)<0 || x-sw*unit*Math.abs(sx)>w)continue;
        g.save();
        // The atlas includes the serialized colour of the curtain. Its native
        // renderer replaces that colour with Blender.treeCurtainColor at runtime.
        const curtainTint=curtain&&frame[0]==='trees_curtain_01'&&[curtain[0]/.25296,curtain[1]/.334,curtain[2]/.28705];
        if(shoreAmbient || curtainTint){
          // The source camera draws 32 native pixels per world unit.
          const pixel=worldUnit/32;
          g.translate(Math.round(x/pixel)*pixel,Math.round(screenY/pixel)*pixel);g.scale(sx,sy);
          g.drawImage(litTile(id,frame,shoreAmbient||curtainTint),-px*unit,-py*unit,sw*unit,sh*unit);
        }else if(generated){
          const pixel=worldUnit/32;
          g.translate(Math.round(x/pixel)*pixel,Math.round(screenY/pixel)*pixel);g.scale(sx,sy);
          g.drawImage(atlas,ax,ay,sw,sh,-px*unit,-py*unit,sw*unit,sh*unit);
        }else{
          g.translate(Math.round(x),Math.round(screenY));g.scale(sx,sy);
          g.drawImage(atlas,ax,ay,sw,sh,-px*unit,-py*unit,sw*unit,sh*unit);
        }
        g.restore();
      }
    }
    for(const layer of range){
      const ratio=scene.ratios[layer],look=eye*ratio;
      let items=scene.placements[layer];
      if(layer===3 && backgroundTrees){
        items=backgroundTrees.placements(scene,s);
        if(globalThis.classicBackgroundTreeDepth)items=globalThis.classicBackgroundTreeDepth.placements(items,s);
      }
      if(terrain)items=terrain.panoramaPlacements(scene,s,layer,items);
      drawItems(items,look,ratio,null);
      if(!scene.cliffs)continue;
      // The LevelBlock origin is four units in from either block's left edge.
      const left=(4*worldUnit-s.campX)/worldUnit;
      const right=(s.width-16*worldUnit-s.campX)/worldUnit;
      if(Math.abs(eye-left)<42)drawItems(scene.cliffs.CliffLeft[layer],look,ratio,left);
      if(Math.abs(eye-right)<42)drawItems(scene.cliffs.CliffRight[layer],look,ratio,right);
    }
    return true;
  };
})();
