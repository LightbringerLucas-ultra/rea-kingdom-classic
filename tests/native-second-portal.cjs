const assert = require('node:assert/strict');
const Game = require('../game.js');
const native = require('./original-second-portal.json');
const arrows = require('./original-arrow-surfaces.json');

assert.deepEqual(native.lineage.map(link => [link.from, link.to]), [['y','bo'],['bo','br'],['br','by'],['by','bz']]);
assert.equal(native.lineage.at(-1).sha256, native.afterDeregistration.sha256);
assert.equal(Number(native.firstGate.x), 106);
assert.equal(Number(native.firstGate.hp), 0);
assert.deepEqual(native.hitColumns, ['line','day','hour','scaled','x','hp']);
assert.deepEqual(native.hits.map(row => row.slice(-2)), Array.from({length:100}, (_, i) => [166, 99-i]));
assert(native.beforeFall.line > native.hits.at(-2)[0] && native.beforeFall.line < native.fall.line);
assert(native.afterFall.line > native.fall.line && native.afterFall.line < native.registered.line);
assert.equal(native.queues[1].scaled, native.fall.scaled);
assert.equal(native.queues[0].roster, 'TrollWeak:1');
assert.equal(native.queues[2].roster, 'TrollWeak:1');
assert(native.queues[2].line > native.fall.line && native.queues[2].line < native.registered.line);
assert.equal(Number(native.start.registered),3);
assert.equal(Number(native.registered.registered),2);
assert.equal(native.reopen.hour, native.registered.hour);
assert.equal(native.reopen.portals, native.reopenedCensus.portals);
assert.equal(Number(native.reopenedCensus.registered),2);
assert.equal(Number(native.reopenedSurvey.regularGates),2);

const game = new Game('native-second-gate-collapses'); game.skipTutorial();
const s = game.state, U = 40;
const at = x => game.center + (x + 4) * U;
s.sites = [game.camp]; s.people = []; s.enemies = []; s.animals = []; s.shots = []; s.waves = [];
s.day = Number(native.fall.day) + 1; s.time = Number(native.fall.hour) / 24;
s.raidDay = s.day; s.raidSchedule = []; s.destroyed = 1;
function records(text) { return text.split(',').map(r => r.split(':')); }
for (const [x, health, outer] of records(native.start.portals)) {
  const site = game.site('portal', at(Number(x)), 1, Math.sign(Number(x)+4));
  site.maxHp = site.hp = Number(health); site.outerSpawner = outer === 'True';
}
const gate = s.sites.find(site => site.kind === 'portal' && site.x === at(166));
const flight = arrows.cases.hard2, [, y, vx, vy] = flight.start, [, dx, dy] = flight.structure;
gate.y = (y+dy) * U;
function shoot(g, expectedHP) {
  const target = g.state.sites.find(site => site.id === gate.id);
  g.launch(target.x-dx*U, (y-arrows.standingY)*U, target, 'arrow', 1, -1, true);
  const shot = g.state.shots.at(-1);
  Object.assign(shot,{vx:vx*U, vy:vy*U, gravityScale:flight.gravityScale});
  for (let tick=0; tick<100 && !shot.spent; tick++) g.shotTick(arrows.fixedStep);
  assert.deepEqual(shot.hitIds,[target.id]); assert.equal(target.hp,expectedHP);
}
for (const row of native.hits.slice(0,-1)) shoot(game,row.at(-1));
const localGate = g => g.state.sites.find(site => site.id === gate.id);
const wave = g => g.state.waves.find(w => w.gate === gate.id);
const defenders = g => wave(g)?.batches.filter(batch => batch.name === 'defense').length || 0;
const frame = 1/30;
const advance = (g,ticks) => { for(let f=0;f<ticks;f++)g.waveTick(frame); };
const sameCheckpoint = Game.load(game.save());
assert.equal(localGate(sameCheckpoint).hp,1);
// Stand by the live gate so the ordinary scanner starts the observed guard cycle.
s.player.x=gate.x;
for(let f=0;f<9*30 && !defenders(game);f++) game.waveTick(frame);
assert.equal(defenders(game),1);
const elapsedToFall = Number(native.queues[1].scaled)-Number(native.queues[0].scaled);
const ticksBeforeFall = Math.round(elapsedToFall/frame);
advance(game,ticksBeforeFall);
// The two alternate trajectories must start while the portal still persists.
// All three then run uninterrupted through the last arrow and the guard check.
const twin=Game.load(game.save()), left=Game.load(game.save());
for(const g of [game,twin,left])shoot(g,native.hits.at(-1).at(-1));
assert.equal(gate.collapsePending,true);
const retaliation=wave(game).batches.find(batch => batch.name === 'collapse');
const kinds={Boss:'breeder',Squid:'floater',ToughTroll:'tough',TrollWeak:'greed'};
const roster=Object.fromEntries(native.queues[1].roster.split(',').map(entry=>{
  const [name,count]=entry.split(':'); return [kinds[name],Number(count)];
}));
assert.deepEqual(Object.fromEntries(Object.entries(retaliation.group).filter(([, n])=>n)),roster);
assert.equal(wave(game).count,50);

const originalGuardGap=Number(native.queues[2].scaled)-Number(native.queues[0].scaled);
for (const g of [game,twin]) {
  let ticks=0;
  while(!defenders(g) && ticks<9*30){g.waveTick(frame);ticks++;}
  assert.equal(defenders(g),1,'已经启动的守卫循环在零血后仍可加入最后一名守卫');
  assert.equal(wave(g).batches.at(-1).group.greed,1);
  assert(Math.abs((ticksBeforeFall+ticks)*frame-originalGuardGap)<2*frame);
  g.state.player.x=game.center;
}
assert.deepEqual(twin.state.enemies,game.state.enemies);
assert.deepEqual(wave(twin),wave(game));
// Leave before the cooldown expires, then enter again during the still-pending collapse.
left.state.player.x=game.center; advance(left,8*30);
assert(localGate(left).collapsePending); assert.equal(defenders(left),0);
left.state.player.x=gate.x; advance(left,3*30);
assert(localGate(left).collapsePending); assert.equal(defenders(left),0);
// A gate that never started guarding cannot begin a fresh cycle from zero HP.
sameCheckpoint.state.player.x=gate.x;shoot(sameCheckpoint,0);advance(sameCheckpoint,9*30);
assert(localGate(sameCheckpoint).collapsePending); assert.equal(defenders(sameCheckpoint),0);

for(const g of [game,twin]){
  for(let f=0;f<1500 && localGate(g).collapsePending;f++)g.waveTick(frame);
  assert.equal(localGate(g).collapsePending,false);
  assert.equal(g.state.destroyed,2); assert.equal(g.state.finalBattle,false);
  const reloaded=Game.load(g.save());
  const comparison = reloaded.state.sites.filter(site=>site.kind==='portal' && site.level>0)
    .map(site=>[(site.x-game.center)/U-4,site.hp,!!site.outerSpawner]).sort((a,b)=>a[0]-b[0]);
  const observed = records(native.reopen.portals).map(([x,h,outer])=>[Number(x),Number(h),outer==='True'])
    .sort((a,b)=>a[0]-b[0]);
  assert.deepEqual(comparison,observed);
}
console.log('通过第二座东门的100次箭矢碰撞、50只反扑、倒塌后的单名守卫，以及剩两门的原版和学习版重载。');
