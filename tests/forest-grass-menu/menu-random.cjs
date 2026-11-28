'use strict';
const {creationOrder}=require('./persistence-order.cjs');
// Component draws made during prefab instantiation. The last path segment is
// the resource name, shared by authored duplicates and numbered pool members.
const awake = new Map(Object.entries({
  'Shrub Birds':4, Beggar:5, Portal:1, Grass:1, WaterReed:3, 'Light Beam BG':2,
  Hill:3, Player:2, Farmland:4, ShopBow:3, Catapult:1, Farmhouse1:6, Archer:6,
  Wall3:3, ShopHammer:3, ShopScythe:3, Troll:5, Peasant:5, Knight:5
}));
const variants={
  'Tree Curtain':3,Rocks:3,'Light Beam BG':2,Hill:3,TreeBG:4,'Shrub Big BG':2,
  'Tile Big':2,'Shrub Birds':3,Shrub:3,Moss:2,'Shrub Big':3,Tree:11,
  ShopBow:3,ShopHammer:3,ShopScythe:3,Farmland:4,Farmhouse1:6,Wall3:3,Roots:2,WaterReed:9
};
const starts={
  Moss:3,'Shrub Big':3,Tree:12,Tower0:1,'Shrub Birds':21,Farmhouse0:1,Wall0:1,Beggar:1,
  'Tile Big':2,'Beggar Camp':2,Portal:1,Chest:1,Shrub:3,Roots:1,WaterReed:9,
  TreeBG:4,'Shrub Big BG':4,'Light Beam BG':1,Hill:1,'Statue BG':1,'Statue Worker':3,
  'Statue Archer':3,Player:1,Peasant:1,Archer:1,Knight:1,Castle1:1,Farmland:1,ShopBow:1,ShopHammer:1,ShopScythe:1,
  'Wall3 Wreck':1,Tower2:2,Farmhouse1:2,Castle6:1,TeleporterRift:1,ShopShield:1,Catapult:3,Troll:1
};
function kindOf(item){return item.prefab?.split('/').at(-1);}
function advance(random,count){for(let i=0;i<count;i++)random.next();}
function restoreVariants(random,storage,priorBirds=0,onItem){
  const items=creationOrder(storage),grass=new Map();
  // ClearLevel's birds take their two flight parameters when removed.
  advance(random,priorBirds*2);
  for(const item of items){
    const kind=kindOf(item);
    onItem?.(item,random);
    if(kind==='Grass')grass.set(item.uid,random.integer(0,8));
    else advance(random,awake.get(kind)||0);
  }
  return grass;
}
function restoringGrass(random,storage,{priorBirds=48,firstPurseCoin=false,assignedTowerArchers=0,
  forestStarts=0,extraGrass=[],disabled=new Set(),startCount,onClock}={}){
  const result=restoreVariants(random,storage,priorBirds);
  advance(random,2*Number(firstPurseCoin)+assignedTowerArchers);
  for(const item of storage)advance(random,variants[kindOf(item)]||0);
  advance(random,forestStarts);
  for(const g of extraGrass)result.set(g.uid,random.integer(0,8));
  const tiles=storage.filter(o=>kindOf(o)==='Tile Big').map(o=>o.x);
  const left=Math.min(...tiles),right=Math.max(...tiles),delays=new Map();
  for(const item of [...creationOrder(storage),...extraGrass]){
    const kind=kindOf(item);
    if(disabled.has(item.uid))continue;
    if(kind==='Grass'){
      random.next(); // FixedTransform.Start chooses its depth first.
      delays.set(item.uid,Math.fround(15*random.value()));onClock?.(item,random);
      continue;
    }
    if(kind==='Archer' && item.data?.Archer?.tower)continue;
    if(kind==='Tile Big' && (item.x<left+20 || item.x>right-20))continue;
    advance(random,startCount?.(item)??starts[kind]??0);
  }
  return {variants:result,delays};
}
module.exports={restoreVariants,restoringGrass,advance};
