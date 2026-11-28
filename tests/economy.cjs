const assert=require('node:assert/strict');
const Game=require('../game.js');
const g=new Game('economic-regression'); const s=g.state;
const step=(n,keys={})=>{for(let i=0;i<Math.ceil(n*30);i++)g.step(1/30,keys);};
const hold=(obj,cost)=>{s.player.x=obj.x;s.player.running=false;step(.1);step(.5+cost*.3,{pay:true});step(.2);};
assert.equal(s.player.x-g.center,-64*40);
assert.equal(s.player.coins,0);assert.equal(s.coins.filter(c=>c.opening).length,10);
// Give the scenario its own paid-up purse after testing the opening separately.
g.skipTutorial();s.player.coins=10;s.coins=[];
for (let seed=1;seed<=20;seed++) {
  const a=new Game(seed);const sites=a.state.sites;assert.equal(sites.filter(b=>b.kind==='village' && !b.starting).length,6);
  assert.equal(sites.filter(b=>b.starting).length,1);
  assert.equal(sites.filter(b=>b.kind==='chest').length,2);
  for (const side of [-1,1]) assert.equal(sites.filter(b=>b.kind==='portal' && b.side===side).length,2);
  assert.equal(a.state.player.x-a.center,-64*40);
}
const chest=s.sites.find(b=>b.kind==='chest');s.player.x=chest.x;step(.3);assert.equal(chest.level,0);
assert.equal(s.chestSpills[0].count,8);assert.equal(s.coins.length,0);
// No player input here. Record each toss produced by a purse overflow. A coin
// that is still airborne or was picked up already belongs to another term.
const overflowCoins=[],toss=g.tossWalletCoin;
g.tossWalletCoin=function(){const coin=toss.call(this);overflowCoins.push(coin);return coin;};
step(2);g.tossWalletCoin=toss;
const sunk=overflowCoins.filter(c=>c.waterBound && !c.taken && c.age>.25 && c.vy<0 && !s.coins.includes(c));
assert.equal(s.coins.length+s.player.coins+sunk.length,18);assert(s.player.coins>10);
hold(g.camp,1);assert.equal(g.camp.level,1);
// Isolate the forest's expiry clock during these controlled clear-cuts.
// A work order can complete while its original tree or edge foliage is still present.
function nextForestEvent(){
 assert(Number.isFinite(s.forestExpiry) && s.forestExpiry>=s.elapsed-1e-7);
 s.elapsed=s.forestExpiry+1e-6;g.advanceForestEdges();g.economyTick(1);
}
for(const side of [-1,1]){
 const trees=s.sites.filter(b=>b.kind==='forest' && b.side===side);
 assert(trees.some(b=>g.offer(b)));assert(trees.some(b=>!g.offer(b)));
 const v=s.sites.find(b=>b.kind==='village' && b.side===side);
 const r=s.groves.find(r=>v.x>=r.left && v.x<=r.right);
 assert(r);
 for(const tree of trees.filter(b=>b.grove===r.key))g.complete(tree);
 while(!v.clearAt && !v.cleared)nextForestEvent();
 if(!v.cleared){
   assert(v.clearAt>s.elapsed && v.clearAt<=s.elapsed+16+1e-6);
   while(!v.cleared)nextForestEvent();
 }
}
const farm=s.sites.find(b=>b.kind==='farm' && b.x===g.center+26*40);
// Farmers can extend to the full four plots only after nearby forest has been felled.
const nearFarm=r=>r.left<farm.x+7*40 && r.right>farm.x-7*40;
const farmGroves=new Set(s.groves.filter(nearFarm).map(r=>r.key));
while(s.groves.some(nearFarm)){
  const tree=s.sites.find(b=>b.kind==='forest' && b.level && farmGroves.has(b.grove) && g.offer(b));
  if(tree)g.complete(tree);else nextForestEvent();
}
g.complete(farm);g.economyTick(1);
let fields=s.sites.filter(b=>b.farmId===farm.id);assert.equal(fields.length,2);
for(const f of fields)g.extendFarm(f);
assert.equal(s.sites.filter(b=>b.farmId===farm.id).length,4);
const f=fields[0];
for(let i=0;i<12;i++)g.tendPlot(f);
step(.4);assert.equal(f.crop,0);assert.equal(s.coins.filter(c=>c.harvest===f.id).length,4);
g.camp.level=2;g.complete(g.camp);assert.equal(s.sites.filter(b=>b.kind==='wall' && b.level===1).length,2);
g.camp.level=4;g.complete(g.camp);assert.equal(s.sites.filter(b=>b.kind==='wall' && b.level===3).length,2);
assert.equal(s.sites.filter(b=>b.kind==='tower' && b.level===2).length,2);
const gate=s.sites.find(b=>b.kind==='portal'); gate.level=gate.hp=0; gate.collapsePending=false;
s.stone=true;s.player.coins=35;hold(gate,5);
const entrance=s.sites.find(b=>b.kind==='teleporter');assert(entrance.build>0);g.complete(entrance);
hold(entrance,1);assert(s.travel);const start=s.player.x;
step(1.2,{move:1});assert.equal(s.player.x,start);assert(s.travel.cursorX>start+60);
for(let i=0;i<120 && s.sites.some(b=>Math.abs(b.x-s.travel.cursorX)<60);i++)step(1/30,{move:1});
const selecting=s.travel;step(1/30,{pay:true});step(.1);
assert.equal(s.travel,null);assert(Math.abs(s.player.x-selecting.cursorX)<1);
const exit=s.sites.find(b=>b.sourceId===entrance.id);assert(exit?.expires>0);hold(exit,5);assert.equal(exit.linked,entrance.id);
g.complete(exit);exit.cooldown=0;hold(exit,1);assert(Math.abs(s.player.x-entrance.x)<5);
const restored=Game.load(g.save());assert.equal(restored.state.sites.find(b=>b.id===exit.id).linked,entrance.id);
console.log('PASS 20 map seeds, chests, forest edge and camp clearance, farming, castle gifts, portal construction/aim/link/travel/save');
