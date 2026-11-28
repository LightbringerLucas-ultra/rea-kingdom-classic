const assert = require('node:assert/strict');
const Game = require('../game.js');
const native = require('./original-border-wreck.json');
const events = native.events;
const frame = 1 / 30;

const game = new Game('native-outer-wall-falls');
game.skipTutorial();
const state = game.state;
state.sites = [game.camp];
for (const group of ['people', 'animals', 'tools', 'coins', 'enemies', 'shots', 'waves']) state[group] = [];
game.camp.level = 6;
state.player.x = game.center - 30 * 40;
state.time = .2;
const at = nativeX => game.center + (Number(nativeX) + 4) * 40;
const xOf = object => Number(object.split('@')[1].split(':')[0]);
const inner = game.site('wall', at(xOf(events.outerWallNoLongerIntact.intact)), 3, 1);
inner.hp = inner.maxHp = 200;
const outer = game.site('wall', at(xOf(events.beforeFall.outer)), native.wallTier, 1);
outer.hp = outer.maxHp = native.baseHitPoints;
const banner = game.site('standard', outer.x, 1, 1);
const portal = game.site('portal', at(166), 1, 1);
game.plan();

const site = (model, id) => model.state.sites.find(item => item.id === id);
function checkBanner(model, observation) {
  const flag = site(model, banner.id);
  assert.equal(Boolean(flag.hidden), observation.flag === '-');
  if (!flag.hidden) assert.equal(flag.x, at(xOf(observation.flag)));
  assert.equal(Boolean(model.offer(flag)), observation.canPay === 'True');
}
function until(model, predicate, description) {
  for (let ticks = 0; ticks < 1800 && !predicate(); ticks++) model.step(frame);
  assert(predicate(), description);
}
function raiderAt(wall) {
  state.enemies.push({id:game.id(), kind:'greed', x:wall.x + 8, y:0, side:1, dir:-1,
    home:portal.x, hp:1, maxHp:1, cooldown:0, retaliation:false});
}

// The original trace gives the border transitions. Use ordinary enemy attacks
// to reach those conditions, without assuming it recorded each attacker's hit.
for (let i = 0; i < 5; i++) raiderAt(outer);
raiderAt(inner);
const threshold = native.baseHitPoints * native.intactFraction;
until(game, () => outer.hp === threshold, '墙被正常攻击逐步打到完好阈值');
assert.equal(game.readWallEdges().intact[1], outer.x);
until(game, () => game.state.wallBorders.intact[1] === inner.x, '继续受击后完好墙退至内墙');
assert(outer.hp > 0 && outer.hp < threshold);
assert.equal(state.wallBorders.outer[1], at(events.outerWallNoLongerIntact.edge));
checkBanner(game, events.outerWallNoLongerIntact);

function siegeUntilWreck(model) {
  const wall = site(model, outer.id);
  until(model, () => !wall.level, '敌人把外墙击毁');
  assert.equal(wall.hp, 0);
  assert.equal(wall.wreckLevel, native.wallTier);
  assert.equal(model.offer(wall).kind, 'repairWreck');
  assert.equal(model.readWallEdges().outer[1], inner.x);
  assert.equal(model.state.wallBorders.outer[1], at(events.beforeFall.edge));
  checkBanner(model, events.beforeFall);
  until(model, () => model.state.wallBorders.outer[1] === inner.x, '墙废墟退出边界');
  assert.equal(model.state.wallBorders.intact[1], at(xOf(events.newEdge.intact)));
  checkBanner(model, events.newEdge);
}
const reloadedDuringCombat = Game.load(game.save());
for (const model of [game, reloadedDuringCombat]) siegeUntilWreck(model);
assert.deepEqual(game.state.wallBorders, reloadedDuringCombat.state.wallBorders);

function lastDamageBeforeSunrise(model) {
  const stillStanding = site(model, inner.id);
  const previousHealth = stillStanding.hp;
  until(model, () => stillStanding.hp < previousHealth, '内墙真实受击再次延后移旗');
  const flag = site(model, banner.id);
  assert(!flag.hidden);
  model.sunriseRaid();
  until(model, () => model.state.wallBorders.moveIn === Number(events.lastRecalculation.delay), '最后一次受击后的边界重算');
}
const reloadedAfterCollapse = Game.load(game.save());
for (const model of [game, reloadedAfterCollapse]) lastDamageBeforeSunrise(model);
assert.deepEqual(game.state.wallBorders, reloadedAfterCollapse.state.wallBorders);

const frameLengths = native.finalFrameRates.flatMap(({frames, fps}) => Array(frames).fill(1 / fps));
assert.equal(frameLengths.length, events.flagHidden.frame - events.lastRecalculation.frame);
const moveStep = events.moveBorderOnSide.frame - events.lastRecalculation.frame;
for (const model of [game, reloadedAfterCollapse]) {
  for (let i = 1; i < moveStep; i++) {
    model.step(frameLengths[i - 1]);
    assert(!site(model, banner.id).hidden, '倒计时期间旧军旗仍显示');
  }
  assert(Math.abs(model.state.wallBorders.moveIn - Number(events.lastBeforeMove.delay)) < 1e-5);
  const beforeMove = Game.load(model.save());
  for (const timeline of [model, beforeMove]) {
    timeline.step(frameLengths[moveStep - 1]);
    assert(Math.abs(timeline.state.wallBorders.moveIn - Number(events.moveBorderOnSide.delay)) < 1e-5);
    checkBanner(timeline, events.lastBeforeHidden);
    const pendingRemoval = Game.load(timeline.save());
    for (const continuation of [timeline, pendingRemoval]) {
      continuation.step(frameLengths[moveStep]);
      checkBanner(continuation, events.flagHidden);
      assert.equal(site(continuation, outer.id).wreckLevel, native.wallTier);
    }
  }
}
console.log('通过普通敌人攻破外墙、完好阈值、军旗延后移除和四处存档续跑。');
