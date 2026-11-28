// Replay the native campaign's dated enemy batches after its first blood moon.
// Portal side and wave preset are inputs to this cross-engine comparison.
const assert = require('node:assert/strict');
const Game = require('../game.js');
const original = require('./original-later-campaign.json');
const types = {TrollWeak:'greed', ToughTroll:'tough', Squid:'floater', Ogre:'ogre', Boss:'breeder', KillerBoss:'killer'};
const presets = {Regular:'regular', Boss:'blood', Recovery:'recovery'};
const moons = original.waves.filter(row => row.wave === 'Boss');
assert(moons.length >= 2, 'need two directly observed blood moons');
assert.equal(original.initial.wallet, 0);
assert.equal(original.sourceSaveUnchanged, true);
assert(original.inputChanges > 0);
assert(original.cadence.length && original.cadence.every(r =>
  r.nominalCapture === 20 && r.fixedStep === .02 && r.minDt === .05 && r.maxDt === .05));

for (const moon of moons) {
  assert.equal(moon.bothSides, false);
  assert(original.waves.filter(row => row.targetDay === moon.targetDay).length === 1);
}

// Start the director-only replay at its recorded independent RNG checkpoint.
// Generating a denser forest now consumes a different number of random draws.
const dates = new Game(original.directorReplaySeed);
dates.skipTutorial();
dates.state.rng=432153235;
dates.state.bossDay=6;
const lastNight = moons.at(-1).targetDay;
const fullDates = [];
for (let day = 0; day <= lastNight; day++) {
  assert.equal(dates.state.day-1, day);
  dates.waveTick(1/30);
  if (dates.state.raidSchedule.some(phase => phase.name === 'blood')) fullDates.push(day);
  dates.dawn();
}
assert.deepEqual(fullDates, moons.map(row => row.targetDay));

for (const row of original.waves.filter(row => row.targetDay > moons[0].targetDay)) {
  const game = new Game('captured-later-' + row.targetDay + '-' + row.side);
  game.skipTutorial();
  const state = game.state;
  state.raidDay = state.day;
  state.raidSchedule = [];
  game.queueClassicWave(presets[row.wave], row.targetDay, row.side);
  for (let frame = 0; frame < 10000 && state.waves.length; frame++) game.waveTick(1/30);
  assert.equal(state.waves.length, 0);
  const actual = {};
  for (const enemy of state.enemies) {
    assert.equal(enemy.side, row.side);
    actual[enemy.kind] = (actual[enemy.kind] || 0) + 1;
  }
  const expected = {};
  for (const [kind, n] of Object.entries(row.roster || {})) {
    assert(types[kind]);
    expected[types[kind]] = n;
  }
  assert.deepEqual(actual, expected, row.wave + ' on native date ' + row.targetDay);
}

// Native regular attacks dispatch on both sides. The recovery date following a
// blood moon has no nonempty portal batch (even if a preset callback ran).
for (const moon of moons) {
  const rows = original.waves.filter(row => row.targetDay === moon.targetDay + 1);
  assert(rows.every(row => !row.roster || !Object.keys(row.roster).length));
  // The run can stop at the dawn immediately following its last moon.
  if (!rows.length) continue;
  assert.equal(rows.length, 1);
  assert.equal(rows[0].wave, 'Recovery');
  assert.equal(rows[0].bothSides, false);
  const game = new Game('observed-recovery-' + moon.targetDay);
  game.skipTutorial();
  game.state.bossDay = moon.targetDay + 1;
  game.state.day = game.state.bossDay + 1;
  game.state.time = 0;
  game.state.raidDay = undefined;
  game.waveTick(1/30);
  assert.equal(game.state.raidSchedule.length, 1);
  const plan = game.state.raidSchedule[0];
  assert.equal(plan.name, 'recovery');
  assert.equal(plan.departure-plan.warning, game.state.dayLength/4);
  game.state.time = (plan.warning+.01)/game.state.dayLength;
  game.waveTick(1/30);
  assert(game.state.sites.some(site => site.kind === 'portal' && site.side === plan.side && site.open));
  game.state.time = (plan.departure+.01)/game.state.dayLength;
  game.waveTick(1/30);
  assert.equal(game.state.waves.length, 0);
}

for (const tax of original.tax.filter(row => row.day > moons[0].targetDay)) {
  const level = /^Castle(\d+)$/.exec(tax.castle);
  assert(level, 'missing observed castle on date ' + tax.day);
  const game = new Game('observed-later-chest-' + tax.day);
  game.camp.level = Number(level[1]);
  game.state.day = tax.day + 1;
  game.becomeSafe();
  assert.equal(game.state.tax, tax.amount);
}

// Native Wall.Start exposes the actual health of each newly built wall. A
// rebuilt wall at the same position can appear as a separate native instance.
for (const sample of original.walls.filter(row => row.event === 'WallStarted')) {
  const game = new Game('observed-wall-' + sample.x);
  game.skipTutorial();
  const wall = game.state.sites.find(site => site.kind === 'wall');
  wall.level = sample.level-1;
  game.complete(wall);
  assert.equal(wall.level, sample.level);
  assert.equal(wall.hp, sample.hp);
}

// Match the observed breach and subsequent morning. Health just before the
// final blow and the attacker's identity were not captured in the native run.
for (const breach of original.walls.filter(row => row.event === 'WallFell')) {
  assert.equal(breach.hp, 0);
  const birth = original.walls.find(row => row.event === 'WallStarted' &&
    row.x === breach.x && row.level === breach.level && row.scaled < breach.scaled);
  assert(birth, 'the breached wall must have previously existed');
  const game = new Game('native-breach-' + breach.day);
  game.skipTutorial();
  const state = game.state;
  state.people = [];
  state.coins = [];
  const side = breach.x < 0 ? -1 : 1;
  const x = game.center + side*300;
  const wall = game.site('wall', x, breach.level, side);
  wall.hp = 1;
  const raider = {id:game.id(),kind:'greed',hp:1,maxHp:1,side,home:x+side*400,
    x, dir:-side,y:0,loot:'',flee:false,cooldown:0};
  state.enemies = [raider];
  game.enemyTick(1/30);
  assert.equal(wall.hp, breach.hp);
  assert.equal(wall.wreckLevel, breach.level);
  assert.equal(wall.level, 0);
  const cleared = original.safety.find(row => row.event === 'OnWavesDefeated' &&
    row.day === breach.day && row.scaled > breach.scaled);
  const tax = original.tax.find(row => row.day === breach.day && row.scaled > breach.scaled);
  if (!cleared || !tax || cleared.scaled > tax.scaled) continue;
  const level = Number(tax.castle.replace('Castle',''));
  game.camp.level = level;
  state.time = 22/24;
  state.kingdomSafe = false;
  state.day = breach.day;
  raider.flee = true;
  game.checkRaidOutcome(true);
  assert.equal(state.kingdomSafe, false);
  game.dawn();
  assert.equal(state.tax, tax.amount);
  assert.equal(wall.level, 0, 'a new morning does not rebuild the breached wall');
}

console.log('通过原版后续血月、恢复夜阵容与同期晨税逐项对照。');
