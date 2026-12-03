const assert=require('node:assert/strict');
const Game=require('../game.js');

{
  const g=new Game(731615947);
  g.skipTutorial();
  const farm=g.state.sites.find(b=>b.kind==='farm');
  g.complete(farm);
  g.step(1/30,{});
  g.complete(farm);
  assert.equal(farm.level,2);
  assert.equal(farm.farmBuiltAt,g.state.elapsed);
  g.step(1/30,{});
  for(const restored of [Game.load(g.save()),Game.loadMenuSave(g.saveForMenu())]){
    const copy=restored.state.sites.find(b=>b.id===farm.id);
    assert.equal(copy.farmBuiltAt,farm.farmBuiltAt);
    assert.equal(restored.state.elapsed,g.state.elapsed);
  }
}

// Eight-coin chest in build 1062187. The first open frame is our time origin.
const game=new Game(731615947);
game.skipTutorial();
const s=game.state,chest=s.sites.find(b=>b.kind==='chest');
s.player.x=chest.x;s.player.dir=1;
const drops=[];
const drop=game.dropChestCoin;
game.dropChestCoin=function(x){drops.push(s.frameClock);return drop.call(this,x);};
const step=()=>game.step(1/30,{});
step();
const opened=chest.chestOpenedAt;
assert(Number.isFinite(opened));
for(let i=1;i<=45;i++){
  step();
  if(i===20){
    const spill=s.chestSpills.find(c=>c.siteId===chest.id);
    const menu=Game.load(game.save(true),true);
    const refilled=menu.state.sites.find(b=>b.id===chest.id);
    assert.equal(refilled.chestCoins,spill.count);
    assert.equal(refilled.level,1);
    assert.equal(refilled.chestOpenedAt,undefined);
    const seamless=Game.load(game.save());
    assert.deepEqual(seamless.state.chestSpills,s.chestSpills);
  }
}
assert.equal(Math.round((chest.chestEmptyAt-opened)*30),45);
assert.deepEqual(drops.map(t=>Math.round((t-opened)*30)),[13,17,21,25,29,33,37,41]);
assert.equal(Game.load(game.save(true),true).state.sites.find(b=>b.id===chest.id).level,0);
for(let i=0;i<332;i++)step();
assert.equal(chest.chestOpenedAt,undefined);
assert.equal(drops.length,8);

// Acquiring a target starts the arm. Losing the worker or target does not
// cancel a released mechanism, and reloading a checkpoint cannot duplicate it.
for(const side of [-1,1]){
  const g=new Game('siege-clock');g.skipTutorial();
  const q=g.site('catapult',g.front(side)-side*100,1,side);
  q.unitX=q.x;q.wind=1;
  const e={id:g.id(),kind:'greed',x:q.x+side*160,hp:1};
  g.state.enemies=[e];g.siegeTick(1/30);
  assert(q.firing && !q.firing.released);
  g.state.enemies=[];
  const resumed=Game.load(g.save());
  for(const clock of [g,resumed]){
    const engine=clock.state.sites.find(b=>b.id===q.id);
    for(let f=0;f<4;f++)clock.siegeTick(1/30);
    assert.equal(clock.state.shots.length,0);
    clock.siegeTick(1/30);
    const shots=clock.state.shots;
    assert.equal(shots.length,1);assert.equal(Math.sign(shots[0].vx),side);
    assert(Math.abs(shots[0].y/40-.9062)<.002);
    assert(Math.abs((shots[0].x-q.unitX)*side/40+.2553)<.002);
    for(let f=0;f<32;f++)clock.siegeTick(1/30);
    assert.equal(shots.length,1);assert.equal(engine.firing,undefined);
  }
}
for(const side of [-1,1]){
  const g=new Game('siege-wreck'),s=g.state;g.skipTutorial();
  s.sites=[g.camp];s.people=[];s.animals=[];s.coins=[];s.tools=[];s.waves=[];s.shots=[];
  const x=g.center+side*320,q=g.site('catapult',g.center,1,side);
  q.unitX=x;q.hp=1;
  s.player.x=g.center-side*1600;
  s.enemies=[{id:g.id(),kind:'ogre',x,y:0,side,dir:-side,home:x+side*1000,hp:10,maxHp:10,cooldown:0}];
  g.enemyTick(1/30);
  assert.equal(q.level,0);assert.equal(s.siegeWrecks.length,1);
  const debris=s.siegeWrecks[0];assert.equal(debris.x,x);assert.equal(debris.parts.length,6);
  assert(debris.parts.every(p=>Number.isInteger(p.until) && p.until>=3 && p.until<10));
  assert.equal(Game.load(g.save(true),true).state.siegeWrecks,undefined);
  for(let i=0;i<15;i++)g.step(1/30,{});
  assert(debris.parts[1].x<-.5);
  assert(debris.parts.every(p=>Number.isFinite(p.x+p.y+p.angle)));
  const copy=Game.load(g.save());
  for(let i=0;i<300;i++)copy.step(1/30,{});
  assert.equal(copy.state.siegeWrecks,undefined);
}
console.log('通过八币宝箱逐帧开箱、菜单恢复余币和淡出；投石车双向触发、第九帧放石与中途读档。');
