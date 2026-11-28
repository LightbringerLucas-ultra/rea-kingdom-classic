/* View-only replay of the FixedTransform.Start depth pass in Classic 1062187. */
(() => {
  'use strict';
  const cache=new WeakMap();
  // Per-block costs are the summed Start callbacks on the active authored
  // children, in calls to Unity Random. Tile uses 2, Foliage 3 and BirdsShrub
  // 18; FixedTransform, Grass and FirePlaceholder each use 1.
  const blockStarts={cliffWest:1,cliffEast:1,portal:7,village:14,archer:12,builder:12,
    clearing:10,meadow:12,chest:7,player:42,keep:55,mason:6,merchant:2};
  const prefabStarts={Farmhouse0:1,'Shrub Birds':21,Tower0:1,'Light Beam BG':1,Wall0:1,
    Shrub:3,Roots:1,WaterReed:9,Moss:3,Hill:1,'Shrub Big':3,Tree:12};
  function startDepths(blocks,objects,coinRandom,startingCoins=10){
    // Start runs after the opening coin positions. Replay it on a private copy
    // so a view does not advance the gameplay random stream.
    const visual=new coinRandom.constructor(0);visual.words=[...coinRandom.words];
    const skip=n=>{for(let i=0;i<n;i++)visual.next();};
    skip(startingCoins);
    for(const block of blocks)skip(blockStarts[block.kind]);
    const depths=[];
    for(const object of objects){
      if(object.prefab==='TreeBG'){
        depths[object.index]=Math.fround(visual.value()*Math.fround(.01));
        skip(3); // Foliage.Start follows FixedTransform.Start on each tree.
      }else if(object.prefab==='Hill'){
        depths[object.index]=Math.fround(Math.fround(-.19)+visual.value()*Math.fround(.01));
      }else if(object.prefab==='Shrub Big BG')break;
      else skip(prefabStarts[object.prefab]||0);
    }
    return depths;
  }
  let lastSeed,lastScene;
  function renderScene(seed){
    if(lastScene && lastSeed===seed)return lastScene;
    const node=typeof module!=='undefined'&&module.exports;
    const layouts=node?require('./layout.js'):globalThis.classicMapLayout;
    const world=node?require('./world.js'):globalThis.makeClassicWorld;
    const transition=node?require('./scene-transition.js'):globalThis.classicSceneTransition;
    const scatter=node?require('./scatter.js'):globalThis.classicScatterWorld;
    const variants=node?require('./scene-variants.js'):globalThis.classicRandomizeScene;
    const regions=node?require('./forest-regions.js'):globalThis.classicForestRegions;
    const hash=Array.from(String(seed)).reduce((v,c)=>Math.imul(v^c.charCodeAt(0),16777619)>>>0,2166136261)||1;
    const {map,random}=layouts.sceneLayout(seed,hash),blocks=world.compose(map);
    const cloned=transition.cloneSceneBlocks(random,blocks),{objects}=scatter(blocks,random);
    const chosen=variants(blocks,objects,random).byScatterIndex;
    const forest=transition.groupForestItems(regions.itemsForScene(blocks,objects,chosen));
    transition.initializeScene(random,{...cloned,...forest});
    const depths=startDepths(blocks,objects,random),byPosition=new Map();
    for(const o of objects)if(o.prefab==='TreeBG'){
      const root=chosen[o.index].root;
      const key=[o.finalLocalX,o.finalLocalZ,root.pick,root.scaleX*(root.flipX?-1:1)].join('/'),chosenDepth=depths[o.index];
      let entries=byPosition.get(key);
      if(!entries){entries=[];byPosition.set(key,entries);}
      entries.push(chosenDepth);
    }
    const panorama=[[],[],[],[]];
    for(const o of objects){
      let layer,name,baseZ,position,flip;
      switch(o.prefab){
        case 'BackdropFar':layer=0;name='backdrop_rocks';baseZ=30;break;
        case 'BackdropNear':layer=1;name='backdrop_hills';baseZ=26;break;
        case 'Rocks':case 'Hill':{
          const root=chosen[o.index].root;
          if(!root.enabled)continue;
          layer=3;name=root.sprite;baseZ=8;position=root.position;flip=root.flipX;
          break;
        }
        default:continue;
      }
      const local=position||[o.finalLocalX,o.finalLocalY,o.finalLocalZ];
      panorama[layer].push([name,local[0],local[1],Math.fround(baseZ+(depths[o.index]??local[2])),
        o.scaleX*(flip?-1:1),1,true]);
    }
    const kinds={keep:'camp',archer:'archerStatue',builder:'builderStatue',mason:'stoneShrine'};
    const landmarks=blocks.filter(b=>kinds[b.kind]).map(b=>[kinds[b.kind],b.x]);
    lastSeed=seed;lastScene={depths:byPosition,panorama,landmarks,width:blocks.at(-1).end};
    return lastScene;
  }
  function placements(items,state){
    if(!state.generatedBackgroundTrees || !state.forestFoliage?.length || !items.some(r=>r[6]))return items;
    const cached=cache.get(items);
    if(cached && cached.seed===state.seed)return cached.rows;
    const all=renderScene(state.seed).depths,used=new Map(),corrections=new Map();
    for(const plant of state.forestFoliage){
      const a=plant.backgroundTree;if(!a)continue;
      const key=a.join('/'),ordinal=used.get(key)||0,depth=all.get(key)?.[ordinal];
      // A supplied historical layout may share a seed with a different natural
      // map. Keep its saved depths as a group if its trees differ.
      if(depth===undefined){cache.set(items,{seed:state.seed,rows:items});return items;}
      used.set(key,ordinal+1);
      const surface=8+a[1],newSurface=8+depth;
      for(const offset of [0,-.2]){
        const drawKey=[a[0],surface+offset,a[3]].join('/');
        let values=corrections.get(drawKey);if(!values){values=[];corrections.set(drawKey,values);}
        values.push(newSurface+offset);
      }
    }
    const next=new Map();
    const rows=items.map(row=>{
      if(!row[6])return row;
      const key=[row[1],row[3],row[4]].join('/'),n=next.get(key)||0,depth=corrections.get(key)?.[n];
      if(depth===undefined)return row;
      next.set(key,n+1);
      const copy=row.slice();copy[3]=depth;return copy;
    }).sort((a,b)=>b[3]-a[3]);
    cache.set(items,{seed:state.seed,rows});
    return rows;
  }
  const panoramaCache=new WeakMap();
  const landmarkCache=new WeakMap();
  function panoramaPlacements(scene,state,layer,items){
    if(![0,1,3].includes(layer) || !state.generatedBackgroundTrees || !state.sites)return items;
    const data=renderScene(state.seed);
    let natural=landmarkCache.get(state);
    if(!natural || natural.data!==data){
      const matches=state.width===data.width && data.landmarks.every(([kind,x])=>state.sites.some(s=>s.kind===kind && s.x===x));
      natural={data,matches};landmarkCache.set(state,natural);
    }
    if(!natural.matches)return items;
    const cached=panoramaCache.get(items);
    if(cached && cached.data===data)return cached.rows;
    const generatedNames=/^(backdrop_(rocks|hills)|rocks_big_0[2-5]|hills_0[2-4])$/;
    const frames=new Map(scene.frames.map((f,i)=>[f[0],i]));
    const rows=items.filter(r=>!generatedNames.test(scene.frames[r[0]][0]));
    for(const [name,...row] of data.panorama[layer]){
      const id=frames.get(name);
      if(id!==undefined)rows.push([id,...row]);
    }
    rows.sort((a,b)=>b[3]-a[3]);
    panoramaCache.set(items,{data,rows});
    return rows;
  }
  function viewOrigin(campRelativeEye,ratio){
    const eye=campRelativeEye-4;
    const scaled=Math.fround(Math.fround(eye*Math.fround(1-Math.fround(ratio)))*32);
    const floor=Math.floor(scaled);
    return eye-(scaled-floor===.5?floor+(floor&1):Math.round(scaled))/32;
  }
  const api={placements,panoramaPlacements,viewOrigin};
  globalThis.classicBackgroundTreeDepth=api;
  if(typeof module!=='undefined'&&module.exports)module.exports=api;
})();
