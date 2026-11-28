const assert=require('node:assert/strict');
const Game=require('../game.js');
const g=new Game('shrine-and-rift'),s=g.state;
g.skipTutorial();g.camp.level=6;
const shrine=s.sites.find(q=>q.kind==='archerStatue');
const worker=s.sites.find(q=>q.kind==='builderStatue');
assert.equal(g.offer(shrine).cost,5);assert.equal(g.offer(worker).cost,6);
function donate(){
  const o=g.offer(shrine);
  shrine.paid=o.cost-1;
  g.pay({entity:shrine,kind:shrine.kind,...o},true);
}
donate();assert.equal(s.blessing.archerStatue,240);
s.blessing.archerStatue=180;donate();assert.equal(s.blessing.archerStatue,480);
s.blessing.archerStatue=599.99;donate();assert.equal(s.blessing.archerStatue,720);
s.blessing.archerStatue=600;assert.equal(g.offer(shrine),null);
assert.equal(s.blessing.builderStatue,0);
for(const sample of require('./original-runtime-samples.json').statueComponentTests.cases){
  const statue=sample.deity==='Archer'?shrine:worker;
  const key=statue.kind,day=s.dayLength*sample.daysPerCharge;
  s.blessing[key]=sample.before*day;
  const offer=g.offer(statue);
  assert.equal(Boolean(offer),sample.canPay);
  if(offer){
    assert.equal(offer.cost,sample.price);
    statue.paid=offer.cost-1;
    g.pay({entity:statue,kind:key,...offer},true);
  }
  assert(Math.abs(s.blessing[key]-sample.after*day)<1e-7);
}
const x=g.center+10000;
s.people=[];s.sites=[g.camp];
const source=g.site('teleporter',x-800,1);
const tree=g.site('forest',x,1);
assert(g.overlapsRiftSite(x+59));assert(!g.overlapsRiftSite(x+60));
tree.level=0;assert(!g.overlapsRiftSite(x));
g.site('chest',x,1);assert(!g.overlapsRiftSite(x));
const field=g.site('farmField',x+230,1);
assert(g.overlapsRiftSite(field.x-83));assert(!g.overlapsRiftSite(field.x-85));
const merchant=g.person('merchant',x+440);
assert(g.overlapsRiftSite(merchant.x+59));assert(!g.overlapsRiftSite(merchant.x+61));
const start=s.player.x;
s.travel={sourceId:source.id,cursorX:x,speed:120,remaining:15};
g.updateTravel(1/60,{});assert(Math.abs(s.travel.speed-96)<1e-8);
assert.equal(Game.load(g.save()).state.travel,null);
g.updateTravel(15,{});assert.equal(s.player.x,start);
s.travel={sourceId:source.id,cursorX:field.x,speed:0,remaining:15};
g.arrive();assert.equal(s.player.x,field.x);assert(!s.sites.some(b=>b.sourceId===source.id));
s.travel={sourceId:source.id,cursorX:x,speed:0,remaining:15};
g.arrive();const rift=s.sites.find(b=>b.sourceId===source.id);
assert.equal(rift.expires,s.elapsed+30);
assert(!Game.load(g.save()).state.sites.some(b=>b.id===rift.id));
assert(s.sites.includes(rift),'保存不能擦除当前世界的出口');
rift.paid=4;g.pay({entity:rift,kind:'linkRift',cost:5},true);
assert.equal(Game.load(g.save()).state.sites.find(b=>b.id===rift.id).linked,source.id);
console.log('通过：神像收费、续期取整和供奉门槛，传送视野惯性、超时、出口避让和存档。');
