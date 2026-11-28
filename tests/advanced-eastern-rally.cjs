const assert = require('node:assert/strict');
const crypto = require('node:crypto');
const fs = require('node:fs');
const path = require('node:path');
const record = require('./advanced-eastern-rally.json');
const campaign = require('./reverse-east-siege.json');

const source = campaign.links.find(link => link.after === 'easttip75');
assert.equal(record.source.sha256, source.sha256);
assert.equal(record.copiedSource.sha256, source.sha256);
assert.deepEqual(record.source.regular, [[106, 75], [166, 100]]);
assert.deepEqual(record.checkpoint.regular, [[106, 17], [166, 100]]);
const r = record.rows;
assert.match(r.approach[1], /target=118\.575\|wallet=1$/);
assert.match(r.spend[1], /x=119\.247\|wallet=0\|/);
assert.match(r.purchase[1], /object=Wall0\(Clone\)\|x=118\.575\|purse=0$/);
assert.match(r.receipt[1], /event=PurchaseCompleted\|item=Wall0\(Clone\).*x=118\.575$/);
assert.match(r.beforeOpen[1], /119\.325:False/);
assert.match(r.open[1], /119\.325:True.*117\.020:Assemble:1:Right/);
assert.match(r.escort[1], /114\.089:FollowKnight/);
assert.match(r.laterOpen[1], /119\.325:True.*119\.842:Assemble:1:Right/);
assert.match(r.lastHitAtCheckpoint[1], /x=106\.000\|hp=17$/);
assert.match(r.checkpointWritten[1], /166\.000:100:False.*106\.000:17:False/);
assert.ok(r.approach[0] < r.purchase[0] && r.purchase[0] < r.beforeOpen[0]);
assert.ok(r.beforeOpen[0] < r.open[0] && r.lastHitAtCheckpoint[0] < r.open[0]);
assert.ok(r.open[0] < r.checkpointWritten[0] && r.checkpointWritten[0] < r.laterOpen[0]);

// A released excerpt can also be checked against the full local recording and saves.
if (process.argv[2]) {
  const workspace = process.argv[2];
  const digest = bytes => crypto.createHash('sha256').update(bytes).digest('hex');
  const lines = fs.readFileSync(path.join(workspace, record.log), 'utf8').split(/\r?\n/);
  const n = record.logPrefix.lineCount;
  assert.equal(digest(lines.slice(0, n).join('\n') + '\n'), record.logPrefix.sha256LfUtf8);
  for (const [line, raw] of Object.values(r)) assert.equal(lines[line - 1], raw);
  for (const saved of [record.source, record.copiedSource, record.checkpoint]) {
    assert.equal(digest(fs.readFileSync(path.join(workspace, saved.path))), saved.sha256);
  }
}
console.log('原版东前哨花费1币，+119.325军旗开放，实到1骑士1弓手。此时东内门17、东外门100。');
