const assert = require('node:assert/strict');
const Game = require('../game.js');
const trace = require('./original-portal-defenses.json');

const queues = trace.queues.filter(row => row.roster.length);
const elapsed = row => Math.round(1000 * Number(row.scaled));
const intervals = queues.slice(1).map((row, i) => elapsed(row) - elapsed(queues[i]));
assert.deepEqual(intervals, [8000, 8000, 8000]);
assert(queues.every(row => row.x === trace.firstHit.x && row.roster === 'TrollWeak:1'));
assert.equal(trace.squad.knights, '163.128:Charge:4:Right');
assert.equal(Number(trace.firstHit.hp) - Number(trace.lastHit.hp) + 1, 22);

const game = new Game('native-portal-defense-wave');
game.skipTutorial();
const s = game.state;
const at = x => game.center + (Number(x) + 4) * 40;
s.people = []; s.enemies = []; s.waves = []; s.sites = [game.camp];
s.time = Number(queues[0].hour) / 24;
s.day = Number(queues[0].day);
s.raidDay = s.recoveryScheduledDay = s.day;
s.raidSchedule = [];
const gate = game.site('portal', at(trace.firstHit.x), 1, 1);
gate.maxHp = 100; gate.hp = Number(trace.firstHit.hp);
s.player.x = at(trace.survey.x);
game.person('knight', at(trace.squad.knights.split(':')[0]), 1);

function observe(g, frames) {
  const events = [];
  for (let f = 0; f < frames; f++) {
    const state = g.state;
    const previous = state.waves.some(wave => wave.gate === gate.id);
    g.waveTick(1 / 30);
    const next = state.waves.find(wave => wave.gate === gate.id);
    if (!previous && next) {
      const batch = next.batches[0];
      assert.equal(batch.name, 'defense');
      assert.equal(next.count, 1);
      assert.equal(batch.group.greed, 1);
      events.push(f);
    }
  }
  return events;
}

const first = observe(game, 9 * 30);
assert.equal(first.length, 1);
const resumed = Game.load(game.save());
const next = observe(game, 25 * 30);
const resumedNext = observe(resumed, 25 * 30);
assert.deepEqual(resumedNext, next);
const times = [first[0], ...next.map(f => 9 * 30 + f)].slice(0, queues.length);
assert.equal(times.length, 4);
assert.deepEqual(times.slice(1).map((f, i) => (f - times[i]) * 1000 / 30), intervals);
assert(game.state.enemies.every(enemy => enemy.kind === 'greed' && enemy.home === gate.x));
assert.deepEqual(resumed.state.enemies, game.state.enemies);
console.log('通过原版远征中同一座门四次守卫出队的单兵编组、八秒间隔和学习版中途读档。');
