const assert=require('node:assert/strict');
const Game=require('../game.js');
const native=require('./original-workshop-grass.json');
const U=40,local=(g,x)=>(x-g.center)/U-4,world=(g,x)=>g.center+(x+4)*U;
const sort=a=>a.sort((a,b)=>a[0]-b[0]);
const nearby=g=>sort(g.state.fauna.grass.filter(c=>local(g,c.x)>=-22 && local(g,c.x)<=-9).map(c=>[local(g,c.x),c.stage]));
function restoreArea(positions,campLevel){
  const g=new Game(731615947);g.skipTutorial();const s=g.state;
  s.groves=[];s.people=[];s.enemies=[];s.animals=[];s.coins=[];s.waves=[];
  s.sites=s.sites.filter(b=>['camp','bow','hammer','scythe','catapult','tower','wall'].includes(b.kind));
  for(const b of s.sites){
    if(['bow','hammer','scythe'].includes(b.kind))b.level=1;
    if(b.kind==='tower')b.level=2;
  }
  g.camp.level=campLevel;g.camp.cooldown=0;
  s.fauna.grass=positions.map(x=>({x:world(g,x),variant:1,stage:1,tall:false,next:s.elapsed+10}));
  return Game.load(g.save());
}
for(const r of native.menu){
  const g=restoreArea(r.positions,6);
  const fresh=Game.loadMenuSave(g.saveForMenu());
  assert.deepEqual(nearby(fresh),r.first,r.case+' before building Start');
  const waiting=sort(fresh.state.fauna.grass.filter(c=>Number.isFinite(c.next)).map(c=>[local(fresh,c.x)]));
  assert.deepEqual(waiting.flat(),r.clocks,r.case+' grass with a first growth coroutine');
  const again=Game.load(fresh.save());
  fresh.step(.0001,{});again.step(.0001,{});
  assert.deepEqual(nearby(fresh),r.frame1,r.case+' after end-of-frame destruction');
  assert.equal(again.save(),fresh.save());
}
{
  const n=native.construction,g=restoreArea(n.before.map(p=>p[0]),3),s=g.state;
  const wall=s.sites.find(b=>b.kind==='wall' && local(g,b.x)===-12.5);wall.level=2;
  for(const [x,stage] of n.before)g.grassAt(world(g,x)).stage=stage;
  s.player.coins=32;
  s.animals.push({id:g.id(),kind:'rabbit',source:'r0',x:world(g,-79),home:world(g,-83),goal:world(g,-80),dir:1,hp:1,timer:1,mode:'idle'});
  const oldRabbit=s.animals[0].id;
  const offer=g.offer(g.camp);
  assert.equal(offer.cost,7);
  for(let i=0;i<offer.cost;i++)g.pay({...offer,entity:g.camp});
  assert.equal(g.camp.level,4);
  assert.deepEqual(nearby(g),n.before,'activation precedes the deferred removal');
  const mid=Game.load(g.save());
  for(const live of [g,mid]){
    live.step(1/30,{});
    assert.deepEqual(nearby(live),n.after,'one rendered update');
    assert(live.state.animals.some(a=>a.id===oldRabbit && a.hp===1));
    for(let i=0;i<500;i++)live.step(1/30,{});
    assert(live.grassAt(world(live,-18.5)));
    assert(!live.grassAt(world(live,-18)));
    assert(!live.grassAt(world(live,-13)));
  }
  assert.equal(mid.save(),g.save());
}
{
  const n=native.scaffolding;
  const before=restoreArea([...n.positions,3,2.5,2,1.5],6);
  const wall=before.state.sites.find(b=>b.kind==='wall' && local(before,b.x)===n.center);
  Object.assign(wall,{level:0,wreckLevel:3,totalWork:35,build:35});
  const restored=Game.loadMenuSave(before.saveForMenu());
  const next=Game.load(restored.save());
  for(const g of [restored,next]){
    g.step(.0001,{});
    assert.deepEqual(n.firstWaits.map(r=>r[0]),n.positions);
    assert(n.positions.every(x=>Number.isFinite(g.grassAt(world(g,x))?.next)));
    const building=g.state.sites.find(b=>b.id===wall.id);
    assert(building.build>0);g.complete(building);g.step(.0001,{});
    assert.equal(building.level,3);assert(n.positions.every(x=>!g.grassAt(world(g,x))));
  }
  assert.equal(restored.save(),next.save());
}
console.log('投石工坊按实际占地清草、三个不同菜单进度的两段重建、既有兔与中途存读均通过。');

