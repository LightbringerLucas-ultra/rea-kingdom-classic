const assert=require('node:assert/strict');
const Game=require('../game.js');
const g=new Game('rural-life');
g.skipTutorial();
const s=g.state,U=40;
function advance(seconds){for(let i=0;i<Math.round(seconds*30);i++)g.step(1/30,{});}
s.time=.2;s.kingdomSafe=true;s.people=[];s.coins=[];
// An isolated section of grass with an upgraded farmhouse, early enough in the day to harvest.
s.sites=s.sites.filter(b=>b.kind==='camp');
s.forestFoliage=[];
g.updateGroveBounds();
const house=g.site('farm',g.center+18*U,1,1);
g.economyTick(1);
const fields=()=>s.sites.filter(b=>b.farmId===house.id);
assert.equal(fields().length,2);
for(const initial of fields())g.extendFarm(initial);
assert.equal(fields().length,4);
for(const field of fields())g.extendFarm(field);
assert.equal(fields().length,4);
g.complete(house);for(const field of fields())g.extendFarm(field);
assert.equal(fields().length,6);
const field=fields()[0],farmer=g.person('farmer',field.x);
farmer.held=15;s.player.x=g.center-10*U;
advance(2.8);assert.equal(field.crop,0);advance(.4);assert.equal(field.crop,1);
advance(65.6);assert.equal(field.crop,11);advance(1);
assert.equal(field.crop,0);assert.equal(s.coins.filter(c=>c.harvest===field.id).length,4);
assert.equal(farmer.held,15);
// An unsafe dawn or a night interrupts work, even while a fully mature plot is nearby.
s.kingdomSafe=false;g.plan();assert.equal(farmer.task,null);
assert(Math.abs(farmer.goal-house.x)<=.5*U);assert(!farmer.rushHome);
house.level=1;g.plan();assert(Math.abs(farmer.goal-g.center)<=2.5*U);assert(farmer.rushHome);
const before=field.crop;advance(1);assert.equal(field.crop,before);
s.kingdomSafe=true;g.plan();assert.equal(farmer.task,field.id);
// A closer recruit takes the nearly ripe plot when crossing assignments saves maturity and distance.
for(const b of fields())b.crop=0;
field.crop=11;s.farmRoster=null;g.assignFarmers();assert.equal(farmer.plotId,field.id);
// The first unattended cycle wilts. A further cycle can prune an unlinked tip.
const tip=fields().find(b=>b.index===3);
tip.crop=8;tip.decayed=false;tip.decaysAt=s.elapsed-.1;g.economyTick(1);
assert(tip.decayed && tip.withered);assert.equal(tip.crop,0);
tip.decaysAt=s.elapsed-.1;g.economyTick(1);assert(!fields().includes(tip));
assert(!fields().some(b=>b.child===tip.id));
const parent=fields().find(b=>b.index===1 && b.child);parent.decayed=true;parent.decaysAt=s.elapsed-.1;
g.economyTick(1);assert(fields().includes(parent));
// Real axe reach depends on the item's padded renderer bounds and the position within its stand.
const grove=999;
const trees=[0,5.9,6.1,16].map(x=>{const t=g.site('forest',g.center-60*U+x*U,1,-1);t.grove=grove;return t;});
g.camp.level=1;g.updateGroveBounds();
assert(g.offer(trees[1]));assert(!g.offer(trees[2]));
const village=g.site('village',trees[0].x,1,-1);
g.complete(trees[0]);assert(!village.clearAt);
advance(4.05);assert(village.clearAt>s.elapsed+5 && village.clearAt<=s.elapsed+16);
// Belonging to a camp differs from merely standing beside its tents.
const other=g.site('village',g.center+80*U,1,1);
const attached=g.person('vagrant',other.x-30*U);attached.campId=other.id;
const remote=g.person('vagrant',other.x+34*U);remote.campId=other.id;
const stranger=g.person('vagrant',other.x);stranger.bornAt=s.elapsed;
const permanent=g.person('vagrant',other.x);permanent.bornAt=s.elapsed-100;permanent.settler=true;
g.planVagrant(permanent);assert(!permanent.campId);
other.reviewAt=s.elapsed;g.updateVillages();assert(!other.pending);
stranger.bornAt=s.elapsed-51;g.planVagrant(stranger);assert.equal(stranger.campId,other.id);
other.reviewAt=s.elapsed;g.updateVillages();assert.equal(other.pending,'hunger');
other.reviewAt=s.elapsed;g.updateVillages();assert(s.people.includes(stranger));
attached.role=remote.role='citizen';other.reviewAt=s.elapsed;g.updateVillages();
assert.equal(other.pending,'spawn');assert.equal(other.reviewAt,s.elapsed+120);
other.reviewAt=s.elapsed;g.updateVillages();
assert.equal(s.people.filter(p=>p.role==='vagrant' && p.campId===other.id).length,2);
// On contact the purse keeps one coin; a running monarch does not trigger the handover.
s.player.x=farmer.x;farmer.held=4;s.player.running=true;g.peopleTick(.01);assert(!farmer.taxOffer);
s.player.running=false;g.peopleTick(.01);assert(farmer.taxOffer);
const original=s.elapsed;
for(const delay of [.41,.52,.63]){s.elapsed=original+delay;g.peopleTick(.01);}
assert.equal(farmer.held,1);assert.equal(s.coins.filter(c=>c.taxPayer===farmer.id).length,3);
console.log('PASS two farm levels, safety and shelter, full purse harvest, plot decay, forestry reach, village membership and food balance, resident taxes');
