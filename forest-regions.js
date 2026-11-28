/* ForestItem and World.GenerateForests, measured in Classic world units.
   The region uses the renderer width, plus padding on both sides. */
(() => {
  'use strict';
  const f=Math.fround;
  const widths={
    Tree:4, 'Shrub Big BG':2, 'Shrub Big':2, TreeBG:4, Moss:3, Shrub:2,
    'Tree Curtain':16, 'Beggar Camp':4, 'Shrub Birds':2, 'Light Beam BG':3, Fireflies:0
  };
  function regionItem(prefab,localX,layerRatio,sprite,index){
    if(!Object.hasOwn(widths,prefab))return null;
    const padding=prefab==='Tree'?2:prefab==='Light Beam BG'?6:prefab==='Fireflies'?1:0;
    const rendererWidth=prefab==='Light Beam BG' && sprite==='light_forest_beam_02'?3.5:widths[prefab];
    const width=rendererWidth+padding*2,x=f(f(localX)/f(layerRatio)),left=f(x-width/2);
    const delay=['Light Beam BG','Fireflies','Beggar Camp'].includes(prefab)?10:5;
    return {prefab,index,x,left,right:f(left+width),padding,delay};
  }
  function itemsForScene(layout,objects,visuals){
    const items=[];
    for(const obj of objects){
      const ratio=obj.parentLayer==='BackgroundNearLayer'?.75:obj.parentLayer==='BackgroundFarLayer'?.5:1;
      const visual=visuals[obj.index];
      const item=regionItem(obj.prefab,visual?.position[0]??obj.finalLocalX,ratio,visual?.root?.sprite,obj.index);
      if(item)items.push(item);
    }
    const keep=layout.find(b=>b.kind==='keep'),origin=(keep.start+keep.end)/2;
    for(const b of layout){
      const start=(b.start-origin)/40;
      if(b.kind==='keep')items.push(regionItem('Beggar Camp',22,1,null,null));
      if(b.kind==='village')items.push(regionItem('Beggar Camp',start+10,1,null,null));
      if(b.kind==='player')items.push(regionItem('Shrub Birds',start+16.5625,1,null,null));
    }
    return items;
  }
  function groupItems(items){
    const transition=typeof module!=='undefined' && module.exports?require('./scene-transition.js'):globalThis.classicSceneTransition;
    const {forests,populationCount}=transition.groupForestItems(items,true);
    return {groups:forests,created:populationCount};
  }
  const api={regionItem,itemsForScene,groupItems};
  globalThis.classicForestRegions=api;
  if(typeof module!=='undefined' && module.exports)module.exports=api;
})();
