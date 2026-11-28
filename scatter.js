/* Classic 1062187. The caller supplies the ordered world.js block spans in pixels
   and the shared random stream at Level.AddScatteredObjects entry. */
(() => {
  'use strict';
  const {specs,masks,layers,prefill}=typeof module!=='undefined'&&module.exports?
    require('./scatter-settings.js'):globalThis.classicScatterSettings;
  const f=Math.fround;
  // The active prefab components run during cloning, before the sweep assigns
  // placement coordinates and applies FixedTransform. Other prefabs use zero.
  const cloneDraws={'Shrub Birds':4,'Light Beam BG':2,WaterReed:3,Hill:3};
  function pixel(x){
    const scaled=f(x*32),base=Math.floor(scaled);
    return (scaled-base===.5 ? base+(base&1) : Math.round(scaled))/32;
  }
  function intervals(blocks,origin,spec){
    const out=[],key=spec.name.replaceAll(' ','');
    for(const b of blocks){
      const mask=masks[b.kind][key]||0;
      for(let i=0;i<(b.end-b.start)/160;i++){
        if(!(mask&(1<<i)))continue;
        const x=(b.start-origin)/40+i*4;
        if(out.length && out.at(-1)[1]===x)out.at(-1)[1]=x+4;
        else out.push([x,x+4]);
      }
    }
    return out;
  }
  function footprint(name,x,scale){
    if(name==='Wall0')return [x+(scale<0?-1.95:-.75),x+(scale<0?.75:1.95)];
    const half=name==='Tower0'?.75:2;
    return [x-half,x+half];
  }
  function scatterWorld(blocks,random){
    const keep=blocks.find(b=>b.kind==='keep'),origin=(keep.start+keep.end)/2;
    const obstacles=prefill.map(s=>({tag:s.tag,left:s.rect[0],right:s.rect[0]+s.rect[2]}));
    const siblings=Object.fromEntries(Object.entries(layers).map(([layer,v])=>[layer,v.children]));
    const objects=[],stages=[];
    for(const spec of specs){
      const start=[...random.words],first=objects.length,regions=[];
      const base=layers[spec.layer],fixed=spec.fixed,spacing=f(spec.spacing),jitter=f(spec.jitter),half=f(spec.half),edge=f(spec.edge),ratio=f(spec.parallax);
      let rejected=0,skipped=0;
      for(const [lo,hi] of intervals(blocks,origin,spec)){
        regions.push({lo,hi,word:random.words[0]|0});
        const center=f((lo+hi)*.5),allow=f((hi-lo)*.5-half);
        function place(anchor){
          const shift=f(spacing*random.range(-jitter,jitter));
          // Mathf.Clamp checks the lower bound first, even for a narrow interval.
          const clamped=shift< -allow?-allow:shift>allow?allow:shift;
          const x=f(anchor+clamped);
          if(f(x-half)<f(lo+edge)||f(x+half)>f(hi-edge)){skipped++;return anchor;}
          for(let i=0;i<(cloneDraws[spec.name]||0);i++)random.next();
          let scale=spec.scaleX,z=f(spec.z),y=f(spec.y);
          if(fixed){
            if(fixed.symmetric)scale=(x>0?1:-1)*(fixed.flip?-1:1);
            if(fixed.z!==null)z=f(f(fixed.z)+random.value()*f(fixed.zOffset));
            if(fixed.y!==null)y=f(fixed.y);
          }
          if(spec.avoids.length){
            const [left,right]=footprint(spec.name,x,scale);
            if(obstacles.some(o=>spec.avoids.includes(o.tag)&&left<o.right&&o.left<right)){rejected++;return anchor;}
            obstacles.push({tag:spec.tag,left,right});
          }
          const finalLocalX=ratio===1?x:pixel(f(x*ratio)),finalLocalY=ratio===1?y:pixel(y);
          objects.push({prefab:spec.name,parentLayer:spec.layer,index:objects.length,siblingIndex:siblings[spec.layer]++,
            localX:x,localY:y,localZ:z,finalLocalX,finalLocalY,finalLocalZ:z,
            x:f(finalLocalX+base.offset[0]),y:f(finalLocalY+base.offset[1]),z:f(z+base.offset[2]),scaleX:scale,word:random.words[0]|0});
          return x;
        }
        const anchor=place(center),distance=spec.adjacent?f(spacing/ratio):spacing;
        for(const dir of [-1,1]){
          const boundary=dir<0?lo:hi;
          let px=anchor;
          while(dir*px<dir*boundary)px=place(f(px+dir*distance));
        }
      }
      stages.push({prefab:spec.name,start,end:[...random.words],first,count:objects.length-first,rejected,skipped,regions});
    }
    return {objects,stages,words:[...random.words]};
  }
  globalThis.classicScatterWorld=scatterWorld;
  if(typeof module!=='undefined'&&module.exports)module.exports=scatterWorld;
})();
