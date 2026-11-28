const assert = require('node:assert/strict');
const Game = require('../game.js');
const native = require('./original-paired-rally.json');
const squad = row => row.knights.split(',').map(member => {
  const [x, state, guards, side] = member.split(':');
  return {x:Number(x), state, guards:Number(guards), side};
});
const millisecond = point => Math.round(Number(point.scaled) * 1000);
const purses = native.wallet.map(row => Number(row.wallet));
assert.deepEqual(purses, [10, 9, 8, 7, 6]);
assert.equal(native.paid.x, native.order.x);
assert.equal(native.paid.scaled, native.order.scaled);
assert.equal(Number(native.holdAfterPayment.wallet), purses.at(-1));
assert.equal(millisecond(native.order) - millisecond(native.wallet.at(-1)), 333);
const originalSteps = [...native.wallet.slice(1), native.order].map(millisecond);
const originalAfterFirst = originalSteps.map(t => t - originalSteps[0]);
for (let i = 0; i < native.march.length; i++) {
  const teams = squad(native.march[i]);
  assert.equal(teams.length, 2);
  assert(teams.every(member => member.state === 'Charge' && member.guards === 4 && member.side === 'Right'));
  if (i) assert(teams.every((member, j) => member.x > squad(native.march[i-1])[j].x));
}
assert(squad(native.march.at(-1)).every(member => member.x > 100));
assert.equal(Number(native.fall.x), 106);
assert.equal(Number(native.registered.registered), 3);
assert(native.registered.portals.includes('166.000:100:False'));

const game = new Game('native-two-captains-one-order');
game.skipTutorial();
const s = game.state, U = 40;
const at = originalX => game.center + (Number(originalX) + 4) * U;
s.sites = [game.camp]; game.camp.level = 6;
s.people = []; s.enemies = []; s.animals = []; s.coins = []; s.shots = [];
s.elapsed = 100; s.time = Number(native.order.hour) / 24;
s.day = 17; s.raidDay = s.day; s.raidSchedule = [];
const wall = game.site('wall', at(11.5), 3, 1); wall.hp = wall.maxHp = 200;
const flag = game.site('standard', at(native.order.x), 1, 1);
const gate = game.site('portal', at(native.fall.x), 1, 1); gate.hp = 38; gate.maxHp = 100;
const far = game.site('portal', at(166), 1, 1); far.hp = far.maxHp = 100;
const leaders = squad(native.beforeRally).map(member => game.person('knight', at(member.x), 1));
const guards = Array.from({length:10}, (_, i) => game.person('archer', at(10 - .01 * i), 1));
for (let i=0; i<4; i++) guards.push(game.person('archer', at(-12.5-i*.1), -1));
game.plan();
s.player.x = flag.x; s.player.coins = purses[0];
assert.equal(game.rallyLeaders(flag).length, 2);
assert.equal(game.offer(flag).cost, 4);
const ticks = [], wallets = [s.player.coins];
let lastPurse = s.player.coins, confirmed = 0;
for (let tick = 1; tick <= 60; tick++) {
  game.step(1 / 15, {pay:true});
  if (s.player.coins !== lastPurse) {
    lastPurse = s.player.coins; wallets.push(lastPurse); ticks.push(tick);
    assert.equal(s.parties.length, 0);
  }
  if (s.parties.length) { confirmed = tick; break; }
}
assert.deepEqual(wallets, purses);
assert(confirmed);
const observedAfterFirst = [...ticks, confirmed].map(tick => Math.round((tick - ticks[0]) * 1000 / 15));
assert(observedAfterFirst.every((ms, i) => Math.abs(ms - originalAfterFirst[i]) <= 1));
assert.deepEqual(s.parties.map(party => party.portal), [gate.id, gate.id]);
for (const leader of leaders) assert.equal(guards.filter(person => person.party === leader.party).length, 4);
assert.equal(guards.filter(person => person.party == null).length, 6);
const loaded = Game.load(game.save());
const xBefore = leaders.map(person => person.x);
for (let frame = 0; frame < 60; frame++) { game.step(1/30); loaded.step(1/30); }
for (let i = 0; i < leaders.length; i++) {
  const leader = leaders[i], other = loaded.state.people.find(person => person.id === leader.id);
  assert(leader.x > xBefore[i]);
  assert.equal(other.x, leader.x); assert.equal(other.party, leader.party);
}
console.log('通过东旗连续扣四币、延后发令、两队各四名弓手共同推进与途中续档。');
