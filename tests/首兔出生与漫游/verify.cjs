'use strict';
const assert = require('node:assert/strict');
const { createHash } = require('node:crypto');
const fs = require('node:fs');
const path = require('node:path');
const { gunzipSync } = require('node:zlib');

const sha = data => createHash('sha256').update(data).digest('hex');
const same = (a, b, tolerance = 0.000001) => assert.ok(Math.abs(a-b) <= tolerance, `${a} ≠ ${b}`);
const summary = require('./summary.json');
const compressed = fs.readFileSync(path.join(__dirname, 'observations.json.gz'));
assert.equal(sha(compressed), summary.compressedSHA256);
const data = JSON.parse(gunzipSync(compressed));
assert.equal(summary.basis, '4e5e0ae06d68');
assert.equal(data.inputs.length, 338);
assert.equal(sha(JSON.stringify(data.inputs)), summary.keysSHA256);
const expectedInput = data.inputs.filter(([frame]) => frame <= summary.endsAt);
assert.equal(expectedInput.length, 23);
const cases = Object.keys(data.rounds);
assert.deepEqual(cases, ['a', 'b', 'c', 'd']);
const directions = [];

for (const name of cases) {
  const lines = data.rounds[name];
  const expected = summary.native[name];
  assert.equal(sha(JSON.stringify(lines)), expected.excerptSHA256);
  const events = lines.map(line => line.split('|'));
  const byType = type => events.filter(row => row[0] === type);
  assert.deepEqual(byType('seed').map(row => Number(row.at(-2))), [731615947, 8283861]);
  assert.deepEqual(byType('keys').map(row => row.slice(1).map(Number)), expectedInput);
  assert.deepEqual(byType('finished-origin'), [['finished-origin','1661']]);
  const births = byType('birth');
  assert.equal(births.length, 5);
  assert.equal(expected.births, births.length);
  const clumps = [...new Set(births.map(row => Number(row[5])))].sort((a,b) => a-b);
  assert.deepEqual(clumps, [-12.5,1,9]);
  assert.deepEqual(clumps, expected.clumps);

  const animals = new Map();
  for (const birth of births) {
    const [id, nest, x, frame] = [birth[3], Number(birth[5]), Number(birth[6]), Number(birth[1])];
    assert.ok(!animals.has(id));
    assert.equal(birth[8], 'False');
    assert.equal(nest, x);
    const goals = byType('hop-goal').filter(row => row[2] === id);
    const motion = byType('rabbit').find(row => row[2] === id && Math.abs(Number(row[4])) > 0.01);
    for (const row of goals) {
      same(Number(row[6]), nest - 5);
      same(Number(row[7]), nest + 5);
      assert.ok(Number(row[4]) >= nest-5 && Number(row[4]) <= nest+5);
    }
    assert.equal(Number(goals[0][1]), frame+1);
    assert.equal(Number(motion[1]), frame+2);
    animals.set(id, {nest, frame, goals, motion});
  }

  const first = byType('hunt').find(row => row[9].startsWith('Bunny('));
  if (!first) {
    assert.equal(expected.firstPrey, null);
    directions.push(null);
    continue;
  }
  const separator = first[9].lastIndexOf('@');
  const id = first[9].slice(0, separator);
  const preyX = Number(first[9].slice(separator+1));
  const archerX = Number(first[2]);
  const {nest, frame, goals, motion} = animals.get(id);
  assert.equal(frame, Math.min(...[...animals.values()].filter(a=>a.nest===nest).map(a=>a.frame)));
  assert.equal(nest, 1);
  assert.deepEqual([Number(first[1]),archerX,preyX,id,nest,frame,Number(goals[0][1]),Number(goals[0][4]),Number(motion[1])], expected.firstPrey);
  directions.push(Math.sign(preyX-archerX));
}
assert.deepEqual(directions, [-1, 1, -1, null]);

assert.deepEqual(data.learning.map(run => run.wait), [-180, 134, 238]);
for (const run of data.learning) {
  const [, id] = run.selected[0];
  const prey = run.rabbits.find(a => a.id === id);
  assert.deepEqual(run.colonies.map(c=>c.x).sort((a,b)=>a-b), [-11,4]);
  assert.equal(prey.home, 4);
  assert.equal(prey.xAtBirthSample, 4);
  assert.equal(prey.born, 1459);
  assert.equal(prey.goals[0][0], 1459);
  assert.equal(prey.moves.find(row => row[3] !== 0)[0], 1460);
  assert.deepEqual(run.rabbits.filter(a => a.source === prey.source && a.born < prey.born).map(a=>a.born), [711]);
}
assert.deepEqual(data.learning.map(run => run.rabbits.find(a=>a.id===run.selected[0][1]).goals[0][3]),
  [5.96026983,-0.43615299,2.84905199]);
assert.equal(data.historic.length, 64);
assert.equal(data.learningTracked.length, 64);
const differences = data.historic.map((line, i) => {
  const fields = line.split('|');
  const [frame, target] = data.learningTracked[i];
  assert.equal(frame, 1470+i);
  assert.equal(Number(fields[1]), frame);
  assert.equal(fields[9].split('@').slice(0,2).join('@'), 'Bunny(Clone)@-59800');
  assert.deepEqual(target.slice(0,2), [246,'rabbit']);
  return target[2] - Number(fields[9].split('@').at(-1));
});
same(Math.min(...differences), 0.665385, 0.0000001);
same(Math.max(...differences), 0.675538, 0.0000001);
console.log('四局原版、20次原位出生、完整输入前缀、三条旧学习版首猎及64帧位置差已复核。');
