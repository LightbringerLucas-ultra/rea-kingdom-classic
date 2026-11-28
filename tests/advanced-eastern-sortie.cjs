const assert = require('node:assert/strict');
const crypto = require('node:crypto');
const fs = require('node:fs');
const path = require('node:path');
const record = require('./advanced-eastern-sortie.json');
const forward = require('./advanced-eastern-rally.json');
const r = record.rows;
const menu = record.menuBranch;
const m = menu.rows;

assert.equal(record.source.sha256, forward.checkpoint.sha256);
assert.equal(record.restoredSHA256, record.source.sha256);
assert.deepEqual(record.morning.gates, [[106, 17], [166, 100]]);
assert.match(r.morning[1], /wallet=7\|.*crowned=True/);
assert.match(r.company[1], /119\.325:True.*119\.114:Assemble:1:Right/);
assert.deepEqual(r.wallet.map(([,s]) => Number(s.match(/wallet=(\d+)/)[1])), [6,5,4,3]);
assert.match(r.receipt[1], /object=Border\(Clone\)\|x=119\.325\|purse=3/);
assert.match(r.order[1], /hour=15\.00939.*event=AttackOrder.*x=119\.325/);
assert.ok(r.wallet.at(-1)[0] < r.receipt[0] && r.receipt[0] < r.order[0] && r.order[0] < r.hits[0][0]);
assert.match(r.charge[1], /109\.584:Charge:1:Right/);
assert.equal(r.arrowDamage.length, 17);
assert.equal(r.hits.length, 17);
for (let i = 0; i < 17; i++) {
  const [damageLine, damage] = r.arrowDamage[i];
  const [hitLine, hit] = r.hits[i];
  assert.ok(damage.endsWith(`gate=106.000|before=${17-i}|amount=1|source=Archer(Clone)|category=Arrow`));
  assert.ok(hit.endsWith(`x=106.000|hp=${16-i}`));
  assert.equal(hitLine, damageLine + 1);
}
assert.match(r.fell[1], /hour=21\.30954.*GateFell.*hp=0/);
assert.match(r.return[1], /116\.943:GoToWall:0:Right/);
assert.match(r.unregistered[1], /registered=1\|/);
assert.deepEqual(record.aftermath.gates, [[166,100]]);
assert.ok(record.aftermath.rifts.includes(106));
assert.equal(menu.copiedSHA256, menu.sourceAtOne.sha256);
assert.deepEqual(menu.sourceAtOne.gates, [[106,1],[166,100]]);
assert.match(m.return[1], /x=108\.806\|escorts=1$/);
assert.match(m.pause[1], /frame=317$/);
assert.match(m.submit[1], /^submit\|347\|Save and Quit\|save=True/);
assert.match(m.nativeSave[1], /native-save\|347\|AUTO\|.*Menu\.OnButtonSaveAndQuit\(\)/);
assert.deepEqual(menu.savedByGameMenu.gates,[[166,100]]);

if (process.argv[2]) {
  const read = name => fs.readFileSync(path.join(process.argv[2], name));
  const hash = bytes => crypto.createHash('sha256').update(bytes).digest('hex');
  const lines = read(record.log).toString().split(/\r?\n/);
  assert.equal(hash(lines.slice(0,record.lines).join('\n')+'\n'),record.sha256LfUtf8);
  for (const rows of Object.values(r)) {
    for (const [n,s] of Array.isArray(rows[0]) ? rows : [rows]) assert.equal(lines[n-1],s);
  }
  const menuLines=read(menu.log).toString().split(/\r?\n/);
  for (const [n,s] of Object.values(m)) assert.equal(menuLines[n-1],s);
  for (const file of [record.source, record.morning, record.aftermath, menu.sourceAtOne, menu.savedByGameMenu]) assert.equal(hash(read(file.path)),file.sha256);
}
console.log('原版东前旗4币发兵，1名弓手17箭拆东内门。军士返程时正常暂停退出的存档只剩东外门100。');
