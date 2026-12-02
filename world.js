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
  const node=typeof module!=='undefined' && module.exports;
  const colours=node?require('./initial-colours.js'):globalThis.classicInitialColours;
  const transition=node?require('./scene-transition.js'):globalThis.classicSceneTransition;
  const scatter=node?require('./scatter.js'):globalThis.classicScatterWorld;
  const chooseVariants=node?require('./scene-variants.js'):globalThis.classicRandomizeScene;
  const regions=node?require('./forest-regions.js'):globalThis.classicForestRegions;
  const treeAppearance=node?require('./tree-appearance.js'):globalThis.classicTreeAppearance;
  const backgroundTrees=node?require('./background-trees.js'):globalThis.classicBackgroundTrees;

  function populate(game,layout,random){
    const s=game.state,clones=transition.cloneSceneBlocks(random,layout);
    const origin=-clones.worldBounds.left*U, pixel=x=>origin+x*U;
    Object.assign(s.player,colours.rider(clones.player));
    const vagrants=new Map(clones.villagers.map(v=>[pixel(v.x),v]));
    for(const person of s.people)Object.assign(person,colours.vagrant(vagrants.get(person.x)));
    const {objects}=scatter(layout,random);
    const variants=chooseVariants(layout,objects,random),visual=variants.byScatterIndex;
    const siteKinds={Farmhouse0:'farm',Tower0:'tower',Wall0:'wall'};
    for(const object of objects){
      const kind=siteKinds[object.prefab];
      if(kind)game.site(kind,pixel(visual[object.index]?.position[0]??object.finalLocalX));
    }
    const items=regions.itemsForScene(layout,objects,visual);
    const nativeRegions=transition.groupForestItems(items,true);
    const ecology=transition.initializeScene(random,{...clones,...nativeRegions});
    const villages=new Map(s.sites.filter(b=>b.kind==='village').map(b=>[b.x,b]));
    const herds=[],birdShrubs=[];
    s.generatedBackgroundTrees=true;
    s.forestFoliage=[];
    for(const group of nativeRegions.forests){
      const key=game.id();
      herds.push({key,interval:ecology.forestIntervals[group.populationIndex]});
      for(const item of group.items){
        if(item.prefab==='Tree'){
          const tree=game.site('forest',pixel(item.x),1);
          tree.grove=key;
          tree.classicTreeAppearance=treeAppearance(visual[item.index]);
          continue;
        }
        const foliage={grove:key,left:pixel(item.left),right:pixel(item.right),padding:item.padding*U,delay:item.delay};
        if(item.prefab==='Shrub Birds'){
          const appearance=visual[item.index]??variants.objects.find(o=>o.index===null && o.prefab.startsWith('Shrub Birds'));
          birdShrubs.push({foliage,x:pixel(item.x),y:(appearance?.position[1]||0)*U,index:item.index,
            sprite:appearance?.root?.sprite,scale:appearance?.root?.scaleX??1});
        }
        if(item.prefab==='TreeBG')foliage.backgroundTree=backgroundTrees.saveAppearance(visual[item.index]);
        if(item.prefab==='Beggar Camp'){
          const village=villages.get(pixel(item.x));
          if(village){village.forestGrove=key;foliage.village=village.id;}
        }
        s.forestFoliage.push(foliage);
      }
    }
    s.sites.sort((a,b)=>a.x-b.x);
    s.forestRng=random.words[0]>>>0;
    game.updateGroveBounds();
    const grass=ecology.grass.map(p=>({...p,x:pixel(p.x)}));
    game.initializeFauna(null,grass,herds);
    const deer=ecology.deer.map(a=>({...a,x:pixel(a.x)}));
    const left=Math.max(...nativeRegions.forests.filter(r=>r.right< -4).map(r=>r.right));
    function startGrass(){
      const onBirds=globalThis.classicBirds?(index,birds)=>{
        const shrub=birdShrubs.find(q=>q.index===index);if(shrub)shrub.initial=birds;
      }:null;
      const delays=transition.initialGrassDelays(random,{blocks:layout,authoredGrass:clones.authoredGrass,
        objects,forests:nativeRegions.forests,grassBorn:ecology.grassBorn,onBirds});
      globalThis.classicBirds?.configure(s,birdShrubs);
      const now=s.frameClock??s.elapsed;
      for(const [x,delay] of delays)game.grassAt(pixel(x)).next=now+delay;
    }
    return {random,origin,left,deer,startGrass};
  }
  function makeClassicWorld(game,map,random) {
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
          for(const pos of [26.5,25.875])game.person('vagrant',at(pos));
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
          for(const pos of [-.73,.59])game.person('vagrant',b.x+Math.round(pos*32)/32*U);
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
    return populate(game,layout,random);
  }
  makeClassicWorld.compose=compose;
  makeClassicWorld.forestGroups=forestGroups;
  makeClassicWorld.structureAllowed=structureAllowed;
  globalThis.makeClassicWorld=makeClassicWorld;
  if(typeof module!=='undefined' && module.exports)module.exports=makeClassicWorld;
})();
