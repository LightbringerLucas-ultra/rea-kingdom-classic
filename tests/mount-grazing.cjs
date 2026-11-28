const assert = require('node:assert/strict');
const Game = require('../game.js');
const samples = require('./original-mount-grazing.json');
let frames = 0;
let maxStaminaError = 0;
for (const trial of samples.cases) {
  const game = new Game('mount-on-grass');
  game.skipTutorial();
  game.groundAt = () => 'grass';
  Object.assign(game.state.player, {
    steed: trial.horse.includes('Fast') ? 'fast' : 'regular',
    stamina: 20, gait: 'stand', dir: 1, wellFed: 0, fatigue: 2.5, idleGrass: 0
  });
  let resumed;
  for (let i = 0; i < trial.frames.length; i++) {
    const [move, gait, stamina, fed, tired, timer] = trial.frames[i];
    if (i) {
      game.step(1 / trial.rate, {move});
      if (resumed) resumed.step(1 / trial.rate, {move});
    }
    const rider = game.state.player;
    const label = [trial.horse, trial.rate, trial.action, i].join(' ');
    assert.equal(rider.gait, gait.toLowerCase(), label);
    const error = Math.abs(rider.stamina / 100 - stamina);
    maxStaminaError = Math.max(maxStaminaError, error);
    assert(error < .000003, label + ' stamina ' + error);
    assert(Math.abs(rider.wellFed - fed) < .00001, label + ' fed');
    assert(Math.abs(rider.fatigue - tired) < .00001, label + ' tired');
    assert(Math.abs(rider.idleGrass - timer) < .00001, label + ' graze timer');
    if (resumed) assert.deepEqual(resumed.state.player, rider, label + ' resume');
    if (i === Math.floor(.8 * trial.rate)) {
      resumed = Game.load(game.save());
      resumed.groundAt = game.groundAt;
    }
    frames++;
  }
}
console.log('普通马和快马吃草、途中起步、松键后再进食和途中续档与原版一致。', {frames, maxStaminaError});

for (const trial of require('./original-mount-fatigue.json').cases) {
  const game = new Game('rider-reserve');
  game.skipTutorial();
  game.groundAt = () => 'grass';
  const rider = game.state.player;
  Object.assign(rider, {steed: trial.horse.includes('Fast') ? 'fast' : 'regular',
    dir: 1, gait: 'run', running: true, moving: true, runPressed: true,
    stamina: .01, wellFed: 0, fatigue: 0});
  game.random = () => trial.gait === 'Run' ? .1 : .9;
  game.step(1 / trial.rate, {move: 1, run: true});
  assert.equal(rider.gait, trial.gait.toLowerCase());
  assert(Math.abs(rider.fatigue - trial.tired) < .00001);
  assert(Math.abs(rider.stamina / 100 - trial.stamina) < .000001);
}
