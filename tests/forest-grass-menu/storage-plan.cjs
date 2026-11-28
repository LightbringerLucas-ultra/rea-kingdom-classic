'use strict';
const {creationOrder}=require('./persistence-order.cjs');
const {regionItem,groupItems}=require('../../forest-regions.js');
const walls=require('./wall-thresholds.json');
const kind=o=>o.prefab?.split('/').at(-1),halves={ShopBow:1.25,ShopHammer:1.25,ShopScythe:1.25,Workshop:2.5};
function geometry(storage){
 const sorted=creationOrder(storage),order=new Map(sorted.map((o,i)=>[o.uid,i]));
 const gaps=sorted.flatMap(o=>{
   const k=kind(o);let half=halves[k]||(/^Wall[1-4]$/.test(k||'')?.75:/^Farmhouse[12]$/.test(k||'')?2:0);
   const nativeWall=walls[k],work=o.data.WorkableBuilding?.currentBuildPoints;
   if(nativeWall && work<nativeWall.build)return [];
   return half && work!==0 ? [{x:o.x,half,order:order.get(o.uid)}]:[];
 });
 const byX=new Map(sorted.filter(r=>kind(r)==='Grass').map(r=>[r.x,r]));
 const intersects=(x,g,full)=>(full?x-.05:x+.125)<=g.x+g.half+.02 && (full?x+.55:x+.375)>=g.x-g.half-.02;
 const fringe=x=>gaps.some(g=>intersects(x,g,true))&&!gaps.some(g=>intersects(x,g,false));
 const extra=[];
 for(const o of byX.values())for(const sign of [-.5,.5]){
  const x=o.x+sign;if(byX.has(x)||!fringe(x))continue;
  const addition={uid:'new:'+x,prefab:'Prefabs/Grass',x};
  byX.set(x,addition);extra.push(addition);
 }
 return {extra,disabled:new Set([...byX.values()].filter(o=>gaps.some(g=>g.order<(order.get(o.uid)??Infinity) && intersects(o.x,g,true))).map(o=>o.uid))};
}
function forestCount(slot){
 return groupItems(creationOrder(slot).map((o,i)=>regionItem(kind(o),o.x,o.path?.includes('BackgroundNearLayer')?.75:o.path?.includes('BackgroundFarLayer')?.5:1,null,i)).filter(Boolean)).created;
}

function restorationPlan(slot){
 const {extra,disabled}=geometry(slot);
 return {priorBirds:48,forestStarts:forestCount(slot),extraGrass:extra,disabled,
   firstPurseCoin:slot.some(o=>kind(o)==='Player' && o.data.Wallet?.coins>0),
   assignedTowerArchers:slot.filter(o=>kind(o)==='Archer' && o.data.Archer?.tower).length,
   startCount(o){
     // Other wall tiers have different fire/decoration components; this restoration
     // calibration covers the third tier instantiated by the observed campaign saves.
     if(kind(o)!=='Wall3')return;
     const w=walls.Wall3;
     if(o.data.WorkableBuilding?.currentBuildPoints<w.build)return 1;
     const lost=Math.fround(1-Math.fround(o.data.Damageable.hitPoints/w.hp));
     return 2+(lost>0?w.thresholds.filter(order=>order<=lost).length:0);
   }
 };
}
module.exports={restorationPlan,kind};
