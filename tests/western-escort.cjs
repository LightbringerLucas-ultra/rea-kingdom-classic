const assert = require('node:assert/strict');
const crypto = require('node:crypto');
const path = require('node:path');
const Game = require(process.argv[2] ? path.resolve(process.argv[2]) : '../game.js');
const original = require('./original-western-escort.json');

function readRow(line) {
  return Object.fromEntries(line.split('|').filter(v => v.includes('=')).map(v => {
    const separator = v.indexOf('=');
    return [v.slice(0, separator), v.slice(separator + 1)];
  }));
}

function at(branch, hour, event) {
  const records = original.traces[branch].rows.map(([, line]) => readRow(line));
  const record = records.find(r => r.hour === hour && r.event === event);
  assert.ok(record, `${branch} ${hour} ${event}`);
  return record;
}

function decodeArchers(line) {
  return line.split(',').map(value => {
    const [x, state] = value.split(':');
    return {x: Number(x), state};
  });
}

for (const trace of Object.values(original.traces)) {
  const text = trace.rows.map(([n, line]) => `${n}\t${line}\n`).join('');
  assert.equal(crypto.createHash('sha256').update(text).digest('hex'), trace.selectionSha256);
}

for (const test of original.conditions) {
  const army = at(test.trace, test.hour, 'army-detail');
  const [x, , attached, side] = army.knights.split(':');
  assert.equal(side, 'Left');
  assert.equal(Number(attached), 0);
  const archers = decodeArchers(at(test.trace, test.hour, 'escort-detail').archers);
  const hunters = archers.filter(a => a.state === 'Hunt');
  assert.equal(hunters.length, test.eligible);
  assert.equal(archers.filter(a => a.state === 'GoToTower').length, 2);
  const survey = at(test.trace, test.hour, 'survey');
  assert.equal(Number(survey.archers), archers.length);
  assert.equal(survey.safe, 'True');

  const game = new Game('original-west-escort');
  game.skipTutorial();
  const s = game.state;
  s.people = []; s.enemies = []; s.coins = []; s.animals = []; s.waves = [];
  s.sites = [game.camp]; s.parties = [];
  s.day = Number(survey.day); s.time = (Number(survey.hour) - 5) / 24;
  s.kingdomSafe = true; s.aiClock = 0;
  const worldX = nativeX => game.center + (nativeX - original.nativeCampX) * original.modelUnitsPerNativeUnit;
  const knight = game.person('knight', worldX(Number(x)), -1);
  const actors = archers.map(a => {
    const pos = worldX(a.x), direction = a.x < original.nativeCampX ? -1 : 1;
    const person = game.person('archer', pos, direction);
    if (a.state === 'GoToTower') person.station = game.site('tower', pos, 1, direction).id;
    return {id: person.id, state: a.state, distance: Math.abs(a.x - Number(x))};
  });
  const closest = actors.filter(a => a.state === 'Hunt').sort((a, b) => a.distance - b.distance)[0];
  if (test.trace === 'captain') assert.ok(closest.distance > 0.135 && closest.distance < 0.137);
  if (test.trace === 'rally') assert.ok(closest.distance > 30);
  if (test.trace === 'garrison') {
    assert.ok(closest.distance > 9.10 && closest.distance < 9.11);
    assert.ok(actors.filter(a => a.state === 'Hunt').every(a => a.id === closest.id || a.distance > 26));
    assert.equal(at(test.trace, test.outcomeHour,'west-ordinary-party').party,'Assemble,1,-,100');
    const after = decodeArchers(at(test.trace,'14.78542','escort-detail').archers);
    assert.equal(after.filter(a => a.state === 'FollowKnight').length, 1);
    assert.equal(after.filter(a => a.state === 'Hunt').length, 1);
  }
  game.step(1 / 30);
  function verifyRoster(state) {
    const ids = state.people.filter(p => p.knightId === knight.id).map(p => p.id);
    assert.deepEqual(ids, test.want ? [closest.id] : [], test.trace);
    for (const tower of actors.filter(a => a.state === 'GoToTower')) assert.ok(!ids.includes(tower.id));
  }
  verifyRoster(game.state);
  verifyRoster(Game.load(game.save()).state);
}

const late = at('garrison','20.80556','western-front');
assert.equal(at('rally','23.89593','west-ordinary-party').party,'Stand,1,-,100');
assert.equal(decodeArchers(at('rally','1.045929','escort-detail').archers).filter(a => a.state === 'FollowKnight').length,1);
assert.ok(late.knights.includes('Assemble:1'));
assert.equal(late.wallet,'0');
assert.equal(at('garrison','20.80556','survey').workers,'1');
assert.ok(at('garrison','20.80556','survey').walls.includes('Wall3(Clone)@-12.500'));
for (const point of [late, at('garrison','2.805626','western-front')]) {
  const hp = point.gates.split(',').filter(g => g.endsWith(':False')).map(g => g.split(':').slice(0, 2).map(Number));
  assert.deepEqual(hp.sort((a,b) => a[0]-b[0]), [[-198,100],[-146,100]]);
}
console.log('西队招募通过。三组原版站位分别招入 0、0、1 名护卫，存读档保留编制。');
