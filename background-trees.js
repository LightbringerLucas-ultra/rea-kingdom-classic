/* The trunk and leaf renderers of a background tree use matching variants.
   Foliage owns the saved appearance so removal follows the tree's forest item. */
(() => {
  'use strict';
  const cache=new WeakMap();
  function saveAppearance(variant){
    const root=variant.root;
    return [root.position[0],root.position[2],root.pick,root.scaleX*(root.flipX?-1:1)];
  }
  function placements(scene,state){
    const original=scene.placements[3],foliage=state.forestFoliage;
    if(!state.generatedBackgroundTrees || !Array.isArray(foliage))return original;
    const cached=cache.get(foliage);
    if(cached && cached.scene===scene)return cached.items;
    const trunks=[],leaves=[];
    for(let i=0;i<scene.frames.length;i++){
      const match=/^trees_bg_(trunk|leaves)_0([1-4])$/.exec(scene.frames[i][0]);
      if(match)(match[1]==='trunk'?trunks:leaves)[Number(match[2])-1]=i;
    }
    const items=original.filter(row=>!trunks.includes(row[0])&&!leaves.includes(row[0]));
    for(const item of foliage){
      if(!item.backgroundTree)continue;
      const [x,z,pick,sx]=item.backgroundTree;
      if(trunks[pick]===undefined || leaves[pick]===undefined)continue;
      items.push([trunks[pick],x,0,8+z,sx,1,true],[leaves[pick],x,0,8+z-.2,sx,1,true]);
    }
    items.sort((a,b)=>b[3]-a[3]);
    cache.set(foliage,{scene,items});
    return items;
  }
  function viewOrigin(campRelativeEye){
    // The authored camp is at world X -4. Parallax2D rounds its own travel
    // to 1/32 unit using the game's midpoint-to-even pixel snapping.
    const eye=campRelativeEye-4,scaled=eye*8,base=Math.floor(scaled);
    const offset=(scaled-base===.5 ? base+(base&1) : Math.round(scaled))/32;
    return eye-offset;
  }
  const api={saveAppearance,placements,viewOrigin};
  globalThis.classicBackgroundTrees=api;
  if(typeof module!=='undefined'&&module.exports)module.exports=api;
})();
