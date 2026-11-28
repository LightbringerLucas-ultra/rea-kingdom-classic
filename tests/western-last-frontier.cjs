const assert = require('node:assert/strict');
const data = require('./western-last-frontier.json');

const remaining = [[-198, 100]];
assert.equal(data.build, 1062187);
assert.deepEqual(data.source.regular, [...remaining, [166, 1]]);
assert.equal(data.source.sha256, '732a71b48d600f9545c7359628d442cb39401bac79f5d434b9a8b5c10ee576c6');
assert.equal(data.menuSave.sha256, 'b3e826ee47ad6aabb4ce354621ac20f2411b7d68ac4ca34361aee3640b96f334');
assert.equal(data.knightCheckpoint.sha256, '0918334be3f039f51879225f0fe81671e9ece58d9358f65313aa809ae00a80f4');
assert.equal(data.day19Checkpoint.sha256, '0fc652ebc80529528ce9ff4850074989f72d9b36e4ed3127f8afc3f910ac0e4f');
for (const save of [data.menuSave, data.knightCheckpoint, data.day19Checkpoint]) assert.deepEqual(save.regular, remaining);
for (const save of [data.source, data.menuSave]) assert.equal(save.sha256, save.loadedHash);
const king = (save) => save.kingAndKnights.find(actor => actor.name === 'Player(Clone)');
assert.ok(Math.abs(king(data.menuSave).x - 163.489) < .01);
assert.equal(king(data.menuSave).gold, 2);
assert.ok(data.day19Checkpoint.kingAndKnights.some(actor => actor.name === 'Knight(Clone)' && Math.abs(actor.x + 12.471) < .01));

function verifyOrder(trace, names) {
  let previous = 0;
  for (const name of names) {
    const [line, text] = trace.rows[name];
    assert.ok(line > previous && line <= trace.lineCount && text);
    previous = line;
  }
}
verifyOrder(data.menu, ['lastHit', 'fall', 'request', 'pause', 'opened', 'submit', 'nativeSave']);
const menu = data.menu.rows;
assert.match(menu.lastHit[1], /event=GateHit.*x=166\.000\|hp=0$/u);
assert.match(menu.request[1], /delta=0\.271$/u);
const openFrame = Number(menu.opened[1].split('|')[1]);
assert.equal(Number(menu.submit[1].split('|')[1]) - openFrame, 30);
assert.match(menu.nativeSave[1], /Menu\.OnButtonSaveAndQuit\(\)/u);

verifyOrder(data.west, ['loaded', 'start', 'shield', 'four', 'price', 'repair', 'flag', 'lastFront', 'lastSurvey', 'end']);
const rows = data.west.rows;
assert.match(rows.start[1], /-5\.906:6:True/u);
assert.match(rows.shield[1], /event=ShieldPurchased.*x=-5\.906/u);
assert.match(rows.four[1], /day=18\|hour=22\.88948.*Left:-10\.930:GoToWall:4/u);
assert.match(rows.price[1], /Wall1 Wreck\(Clone\)@-99\.995:1:True/u);
assert.match(rows.repair[1], /day=19\|hour=9\.999578.*two-front-receipt\|object=Wall1 Wreck\(Clone\)\|x=-99\.995/u);
assert.match(rows.flag[1], /playerX=-100\.591.*flags=-100\.745:4:False/u);
assert.match(rows.lastFront[1], /-198\.000:100:False/u);
assert.match(rows.lastSurvey[1], /regularGates=1.*enemies=50.*crowned=False/u);
assert.match(rows.end[1], /reason=game-over\|won=False/u);
assert.deepEqual(data.west.westernFrontChecks, {count:60,first:15,last:760,ticketStates:['','-100.745:4:False'],gateStates:['-198.000:100:False'],samplesWithFlag:14});
assert.deepEqual(data.west.orders, []);
assert.deepEqual(data.west.gateHits, []);
console.log('原版三门后的菜单档、西骑士四弓和西前哨修复付款已核对。旗出现的14次采样均不可投币，西外门保有100点耐久。');
