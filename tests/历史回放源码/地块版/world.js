/* Classic's placement numbers sort authored terrain blocks. Object coordinates
   come from each block's width and local offset after the blocks are joined. */
(() => {
  'use strict';
  const U=40;
  // Width and landmark offset from the left edge, in Unity world units.
  // The four tile masks permit trees, wall mounds, tower rocks and streams.
  const blocks={
    keep:     [64,28,53254,32771,32771,7],
    player:   [40,4,793,1023,1023,1023],
    cliffWest:[20,3.23,0,0,0,0], cliffEast:[20,17,0,0,0,0],
    village:  [20,10,27,31,31,31], portal:[12,6,5,7,7,7],
    chest:    [12,5.83,5,7,7,7], merchant:[4,2,1,0,0,0],
    mason:    [12,6,5,5,5,7], archer:[16,8,9,9,9,9], builder:[16,8,9,9,9,9],
    meadow:   [20,8.453,17,27,27,27], clearing:[16,8,9,15,15,15]
  };
  function compose(map) {
    const order=[['cliffWest',-100],['cliffEast',100],['keep',0],['player',map.player],
      ['merchant',map.merchant],['mason',map.mason],['archer',map.archer],
      ['builder',map.builder],['meadow',map.meadow]];
    for(const [kind,positions] of [['village',map.villages],['portal',map.portals],
      ['chest',map.chests],['clearing',map.clearings]]) {
      for(const position of positions)order.push([kind,position]);
    }
    order.sort((a,b)=>a[1]-b[1]);
    let end=0;
    return order.map(([kind,weight])=>{
      const shape=blocks[kind], start=end;
      end+=shape[0]*U;
      return {kind,weight,start,end,x:start+shape[1]*U,shape};
    });
  }
  function rangesFor(layout,index) {
    const ranges=[];
    for(const block of layout) for(let tile=0;tile<block.shape[0]/4;tile++){
      const mask=typeof index==='function' ? index(block.kind) : block.shape[index];
      if(!(mask & (1<<tile)))continue;
      const start=block.start+tile*4*U,end=start+4*U,previous=ranges.at(-1);
      if(previous && previous.end===start)previous.end=end;
      else ranges.push({start,end});
    }
    return ranges;
  }
  function scatterCandidates(ranges,random,spacing,irregularity,halfWidth,edgePadding,add) {
    for(const range of ranges){
      const center=(range.start+range.end)/2;
      const allowedShift=(range.end-range.start)/2-halfWidth;
      function place(anchor){
        const shift=(2*random()-1)*irregularity*spacing;
        const x=anchor+Math.max(-allowedShift,Math.min(allowedShift,shift));
        // A failed step leaves the sweep cursor at the requested anchor.
        if(x-halfWidth<range.start+edgePadding || x+halfWidth>range.end-edgePadding)return anchor;
        if(add(x)===false)return anchor;
        return x;
      }
      const first=place(center);
      for(const side of [-1,1]){
        const edge=side<0 ? range.start : range.end;
        let x=first;
        while((edge-x)*side>0)x=place(x+side*spacing);
      }
    }
  }
  const structures={
    farm:{mask:5,spacing:40,jitter:.5,half:2,avoids:['Wall','Tower']},
    tower:{mask:4,spacing:14,jitter:.8,half:1.5,avoids:['Farmhouse','Wall']},
    wall:{mask:3,spacing:8,jitter:.7,half:.5,avoids:['Farmhouse','Tower']}
  };
  function structureRect(kind,x,campX){
    if(kind==='wall')return x>campX ? [x-.75*U,x+1.95*U] : [x-1.95*U,x+.75*U];
    const half=kind==='tower' ? .75*U : 2*U;
    return [x-half,x+half];
  }
  function structureAllowed(kind,x,sites,campX){
    const [left,right]=structureRect(kind,x,campX),avoids=structures[kind].avoids;
    return !sites.some(b=>{
      const tag=b.kind==='farm'?'Farmhouse':b.kind==='tower'?'Tower':b.level?'Wall':'WallFoundation';
      if(!avoids.includes(tag))return false;
      const [a,z]=structureRect(b.kind,b.x,campX);
      return left<z && a<right;
    });
  }
  function scatterBuilding(game,layout,kind){
    const {mask,spacing,jitter,half}=structures[kind];
    const sites=game.state.sites.filter(b=>Object.hasOwn(structures,b.kind));
    scatterCandidates(rangesFor(layout,mask),()=>game.random(),spacing*U,jitter,half*U,0,x=>{
      if(!structureAllowed(kind,x,sites,game.state.campX))return false;
      sites.push(game.site(kind,x));return true;
    });
  }
  // Tile flags from the clean LevelBlock records, in the same order as vegetation below.
  const forestMasks={
    keep:[0,0,0,61440,57350,61446,61446,53254,61446],player:[1,1,0,1023,1023,1023,769,1023,1023],
    village:[31,0,31,31,27,31,27,27,31],portal:[0,0,0,7,7,7,7,7,7],
    chest:[0,0,2,7,5,7,5,7,7],mason:[0,0,2,7,5,7,5,7,7],merchant:[0,0,0,1,1,1,1,1,1],
    archer:[0,0,15,15,9,15,0,15,15],builder:[0,0,15,15,9,15,0,15,15],
    meadow:Array(9).fill(17),clearing:Array(9).fill(9)
  };
  // Spacing, irregularity, placement half-width, edge clearance, ForestItem half-width and parallax.
  const vegetation=[
    [18,.5,1.5,10,1,1], [15,.432,1,0,1,1], [10,.886,1.5,6,7.5,.75],
    [10,.5,8,0,8,1.1], [6,.628,1,0,1,1], [4,.685,1.5,.5,1.5,1],
    [2.5,.5,1,0,1,1], [1.5,.72,2,1,2,.75], [1.4,.5,1,.5,1,.75]
  ];
  function forestGroups(items) {
    const groups=[];
    for(const item of items.sort((a,b)=>a.left-b.left)){
      let group=groups.at(-1);
      if(!group || item.left>=group.right){
        group={left:item.left,right:item.right,trees:[],foliage:[]};groups.push(group);
      }else group.right=Math.max(group.right,item.right);
      if(item.tree)group.trees.push(item.tree);
      else group.foliage.push(item);
    }
    return groups;
  }
  function makeForests(game,layout) {
    const add=(x,half,tree,padding=0,delay=5,village)=>items.push({left:x-half,right:x+half,tree,padding,delay,village});
    const items=[];
    const s=game.state;
    scatterCandidates(rangesFor(layout,2),()=>game.random(),1.5*U,.88,2*U,0,x=>add(x,4*U,game.site('forest',x,1)));
    for(const site of s.sites)if(site.kind==='village')add(site.x,2*U,null,0,10,site.id);
    add(layout.find(b=>b.kind==='player').start+16.5625*U,U);
    // Decoration controls initial forest membership even when it later fades away.
    // Its random draws are independent of saved game and combat randomness.
    let rng=s.rng>>>0;
    const random=()=>{rng=(Math.imul(1664525,rng)+1013904223)>>>0;return rng/4294967296;};
    for(const [i,spec] of vegetation.entries()){
      const [step,jitter,width,edge,forestHalf,ratio]=spec;
      scatterCandidates(rangesFor(layout,kind=>forestMasks[kind]?.[i]||0),random,step*U,jitter,width*U,edge*U,x=>{
        const local=x-s.campX;
        const corrected=ratio===1 ? local : Math.round(local/U*ratio*32)/32/ratio*U;
        const padding=i===0?U:i===2?6*U:0;
        add(s.campX+corrected,forestHalf*U,null,padding,i===0||i===2?10:5);
      });
    }
    s.forestFoliage=[];
    s.forestRng=rng;
    for(const [i,group] of forestGroups(items).entries()){
      const key=group.trees.length ? game.id() : 'foliage'+i;
      for(const tree of group.trees)tree.grove=key;
      for(const {left,right,padding,delay,village} of group.foliage){
        const item={grove:key,left,right,padding,delay};
        if(village){item.village=village;s.sites.find(b=>b.id===village).forestGrove=key;}
        s.forestFoliage.push(item);
      }
    }
  }
  function makeClassicWorld(game,map) {
    const s=game.state, layout=compose(map);
    s.width=layout.at(-1).end;
    s.campX=layout.find(b=>b.kind==='keep').x;
    const at=offset=>s.campX+offset*U;
    s.outerPortalX={};
    for(const b of layout){
      switch(b.kind){
        case 'cliffWest':s.outerPortalX[-1]=b.x;s.westLimit=b.start+7.22*U;break;
        case 'cliffEast':s.outerPortalX[1]=b.x;s.eastLimit=b.start+12.81*U;break;
        case 'keep':{
          game.site('camp',b.x);game.site('hammer',at(-4.5));game.site('bow',at(4.5));
          game.site('scythe',at(11));game.site('farm',at(26));
          const camp=game.site('village',at(26),1);camp.cooldown=120;camp.starting=true;
          for(const pos of [-17,-8.5,8.5,15.5])game.site('wall',at(pos));
          for(const pos of [-15.5,-7,7,14])game.site('tower',at(pos));
          for(const pos of [2.04,2.67])game.person('vagrant',at(Math.round(pos*32)/32)).settler=true;
          for(const side of [-1,1]){
            for(const offset of [1.375,1.90625])game.site('shield',at(side*offset)).shieldSlot=true;
            game.site('standard',at(side*7.2));
            // Both launch directions are ordered at the single western workshop.
            game.site('catapult',at(-11.5+side*1.2),0,side);
          }
          break;
        }
        case 'village': {
          const camp=game.site('village',b.x,1);camp.cooldown=120;
          for(const pos of [-.73,.59])game.person('vagrant',b.x+pos*U);
          break;
        }
        case 'portal':{const gate=game.site('portal',b.x,1);gate.hp=gate.maxHp=100;break;}
        case 'chest':game.site('chest',b.x,1);break;
        case 'mason':game.site('stoneShrine',b.x);break;
        case 'archer':game.site('archerStatue',b.x);break;
        case 'builder':game.site('builderStatue',b.x);break;
        case 'meadow':game.site('steed',b.x,1);break;
        case 'player':s.player.x=b.x;break;
        case 'merchant':s.merchantSpawn=b.x;break;
      }
    }
    for(const kind of ['farm','tower','wall'])scatterBuilding(game,layout,kind);
    makeForests(game,layout);
    s.sites.sort((a,b)=>a.x-b.x);
    game.updateGroveBounds();
    const seeds=layout.flatMap(b=>b.kind==='keep'?[-25,-6,4,17].map(offset=>b.x+offset*U):
      b.kind==='clearing'?[b.x]:b.kind==='meadow'?[b.start+10*U]:[]);
    game.initializeFauna(seeds);
  }
  makeClassicWorld.forestGroups=forestGroups;
  makeClassicWorld.structureAllowed=structureAllowed;
  globalThis.makeClassicWorld=makeClassicWorld;
  if(typeof module!=='undefined' && module.exports)module.exports=makeClassicWorld;
})();
