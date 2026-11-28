const assert=require('node:assert/strict');
const Game=require('../game.js');
const reference=require('./original-troll-loot.json');
const U=40, dt=reference.fixedStep;
function lane(){
  const g=new Game('original-loot-contact');
  g.skipTutorial();
  const s=g.state;
  s.sites=[g.camp];s.people=[];s.tools=[];s.coins=[];s.enemies=[];s.waves=[];
  s.player.x=g.center-12*U;
  return g;
}
function troll(g,dx=0){
  const e={id:g.id(),kind:'greed',x:g.center+dx*U,y:0,hp:1,maxHp:1,side:1,
    home:g.center+100*U,dir:1,cooldown:0,lootScanIn:0};
  g.state.enemies.push(e);return e;
}
const coin=(g,x,y)=>g.coin(g.center+x*U,0,0,false,y*U,0);
const step=g=>g.enemyTick(dt);
// Sweep the same five fixed offsets, then the rising first-step coin and the
// overlap exempt from a friendly wallet's Nobody restriction.
for(const entry of reference.contact){
  const g=lane(),e=troll(g),c=coin(g,entry.dx,entry.dy);
  step(g);
  assert.equal(!!c.taken,entry.pickedUp);
  assert.equal(e.loot==='coin',entry.pickedUp);
}
for(const entry of [reference.air,reference.nobody]){
  const g=lane(),e=troll(g),c=coin(g,entry.offsetX,entry.offsetY);
  c.vy=U;c.nobodyUntil=entry.policy==='Nobody'?1:0;
  assert.equal(c.age,0);assert.equal(entry.step,1);
  step(g);assert(c.taken);assert.equal(e.loot,'coin');
  step(g);assert.equal(e.action,'flee');
}
// Compare the scanner's set. Native broad-phase ties have no distance sort
// and depend on Unity's entire physics tree; compare order on isolated claims below.
{
  const g=lane(),e=troll(g);
  const items=reference.scanner.offsets.map(([x,y])=>coin(g,x,y));
  step(g);
  assert.deepEqual(items.flatMap((c,i)=>e.lootSight.includes(c.id)?[i]:[]),
    [...reference.scanner.nativeQueryOrder].sort((a,b)=>a-b));
}
{
  const g=lane(),e=troll(g);step(g);
  // An empty prior query stays cached until its interval elapses.
  coin(g,10,0);step(g);
  const item=coin(g,1.6,.32);
  for(let t=0;t<.90;t+=dt){e.x=g.center;step(g);assert(!item.enemyClaimer);}
  for(let i=0;i<8;i++){e.x=g.center;step(g);}
  assert.equal(item.enemyClaimer,e.id);
}
{
  const v=reference.above,g=lane(),e=troll(g),c=coin(g,0,v.originalHeight);
  e.x=g.center;step(g);assert(!c.taken);assert.equal(c.enemyClaimer,e.id);
  c.y=v.lowerHeight*U;step(g);
  assert.equal(v.pickup.step,v.lowerStep+1);assert.equal(e.loot,'coin');
}
{
  const v=reference.pursuit,g=lane(),e=troll(g),c=coin(g,v.farX,v.farHeight);
  step(g);assert.equal(c.enemyClaimer,e.id);
  const near=coin(g,v.nearX,v.nearHeight);
  for(let i=v.addNearStep;i<v.placeAtFeetStep;i++){
    e.x=g.center;step(g);assert.equal(e.lootTarget,c.id);assert(!near.enemyClaimer);
  }
  const saved=Game.load(g.save()),raider=saved.state.enemies[0];
  const distant=saved.state.coins.find(x=>x.id===c.id);
  assert.equal(distant.enemyClaimer,raider.id);
  distant.x=raider.x+v.pickup.offsetX*U;distant.y=v.pickup.offsetY*U;
  step(saved);assert.equal(raider.loot,'coin');assert(distant.taken);
  assert.equal(v.pickup.step,v.placeAtFeetStep+1);
}
{
  const v=reference.shared,g=lane(),rivals=v.workersX.map(x=>troll(g,x)),c=coin(g,v.coinX,v.coinHeight);
  step(g);const owner=rivals.find(e=>e.id===c.enemyClaimer),other=rivals.find(e=>e!==owner);
  assert(owner && other.lootTarget==null);
  rivals.forEach((e,i)=>e.x=g.center+v.workersX[i]*U);
  c.x=other.x+v.pickup.offsetX*U;c.y=v.pickup.offsetY*U;
  step(g);assert.equal(other.loot,'coin');assert(!owner.loot);
  assert.equal(v.pickup.step,v.movedStep+1);
}
// Reuse the original one-second charge-recovery interval. A coin moved into
// the body while the raider is recovering becomes eligible once it recovers.
{
  const g=lane(),e=troll(g);g.state.player.x=e.x;
  g.state.player.coins=8;g.random=()=>.75;
  step(g);assert.equal(g.state.player.coins,7);
  const c=g.state.coins[0];c.x=e.x;c.y=.3*U;
  g.state.player.x-=12*U;
  for(let i=0;i<48;i++){step(g);assert(!c.taken);}
  for(let i=0;i<4 && !c.taken;i++)step(g);
  assert(c.taken);assert.equal(e.loot,'coin');
  const run=reference.royal.coins;
  assert.equal(run.hits.length,3);
  assert(run.hits.every(row=>row.state.startsWith('Charge/True/')));
  assert.equal(run.firstRetreatStep,run.firstLootStep+1);
}
console.log('通过原版掠夺怪的八个扫描点、五个身体边界、空中与限领币、争抢归属、保存后续追及攻击后撤场。');
