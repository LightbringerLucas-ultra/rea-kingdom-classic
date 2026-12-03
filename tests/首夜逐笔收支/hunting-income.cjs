'use strict';
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const zlib = require('node:zlib');
const { capture, hash } = require('./replay-wallet.cjs');
const sources = require('./sources.json');
const nativeLedger = require('./native-ledgers.json');
const input = require('../首夜税收/ordinary-proof.json');
const pairedStudy = require('./追币前后逐枚回放.json');

function readNative(label) {
  const bytes = zlib.gunzipSync(fs.readFileSync(path.join(__dirname, 'classic-' + label + '.txt.gz')));
  assert.equal(hash(bytes), sources.original[label].excerptSHA256);
  const records = bytes.toString().trimEnd().split(/\r?\n/).map(line => line.split('|'));
  const keys = records.filter(row => row[0] === 'keys').map(row => row.slice(1).map(Number));
  assert.deepEqual(keys, input.keys);
  const dawn = records.find(row => row[0] === 'dawn');
  assert(dawn, 'missing first-dawn event');
  assert.deepEqual([Number(dawn[1]), Number(dawn[4])], nativeLedger[label].dawn.slice(0,2));
  const rows = records.filter(row => row[0] === 'cash' && Number(row[1]) <= Number(dawn[1]));
  const balances = new Map(), active = new Map(), coins = [];
  for (const [i, row] of rows.entries()) {
    const [, stamp, op, handle, owner, source] = row;
    const frame = Number(stamp);
    if (op === 'wallet') {
      if (balances.has(handle)) assert.equal(balances.get(handle), Number(owner));
      balances.set(handle, Number(source));
    } else if (op === 'drop') {
      active.delete(handle);
      const prey = /^(Bunny|Deer)\(/.exec(owner);
      if (prey) {
        const coin = {dropFrame:frame, prey:prey[1] === 'Bunny' ? 'rabbit' : 'deer', fate:'unobserved'};
        active.set(handle, {coin, owner});
        coins.push(coin);
      }
    } else if (op === 'fake' && active.has(handle)) {
      // A pooled handle may be reused for a shop payment or an unrelated coin.
      // Only the wild drop's initial transition belongs to the tracked lifetime.
      if (owner !== 'False' || active.get(handle).coin.dropFrame !== frame) active.delete(handle);
    } else if (op === 'pickup') {
      const drop = active.get(handle);
      active.delete(handle);
      if (!drop) {
        assert(!/^(Bunny|Deer)\(/.test(source), 'labelled pickup without its preceding drop');
        continue;
      }
      assert(source === '-' || source === drop.owner);
      const before = balances.get(owner);
      assert(Number.isFinite(before), 'missing balance before pickup');
      let after = before;
      // Wallet callbacks for this pickup precede the next pickup, even when
      // several coins are taken on the same frame. A full wallet emits none.
      for (let j = i + 1; j < rows.length && rows[j][1] === stamp && rows[j][2] !== 'pickup'; j++) {
        const [, , event, actor, from, to] = rows[j];
        if (event === 'wallet' && actor === owner && Number(to) > Number(from)) {
          assert.equal(Number(from), before);
          assert.equal(after, before);
          after = Number(to);
        }
      }
      const role = owner.startsWith('Player(') ? 'king' : owner.split('(')[0].toLowerCase();
      Object.assign(drop.coin, {pickupFrame:frame, fate:role, before, after, labelled:source !== '-'});
    }
  }
  return {coins, dawn:Number(dawn[4])};
}

function summarize(coins, dawn) {
  const picked = coins.filter(c => c.fate === 'archer');
  const gained = c => {
    const delta = c.after - c.before;
    assert(delta === 0 || delta === 1);
    return delta;
  };
  const first = picked.reduce((a,b) => a.pickupFrame <= b.pickupFrame ? a : b);
  return {
    dropped:coins.length, rabbitCoins:coins.filter(c => c.prey === 'rabbit').length,
    archerPickups:picked.length, archerIncome:picked.reduce((n,c) => n + gained(c), 0),
    saturated:picked.filter(c => gained(c) === 0).map(c => c.before),
    kingDirect:coins.filter(c => c.fate === 'king').reduce((n,c) => n + gained(c), 0),
    expired:coins.filter(c => c.fate === 'expired').map(c => c.prey),
    unresolved:coins.filter(c => c.fate === 'unobserved' || c.fate === 'on-field').length,
    tracedAcrossMissingLabel:picked.filter(c => c.labelled === false).length,
    firstDrop:first.dropFrame, firstPickup:first.pickupFrame, dawn
  };
}

const root = path.resolve(__dirname, '../..');
const coins = new Map();
const live = capture(root, input.keys, {}, coins);
const runs = {};
for (const label of ['a','b','c']) {
  const run = readNative(label);
  runs[label] = summarize(run.coins, run.dawn);
}
runs.study = summarize([...coins.values()], live.dawn[1]);
assert.equal(hash(JSON.stringify(input.keys)), sources.keysSHA256);
for (const value of Object.values(runs)) {
  assert.equal(value.archerPickups, value.archerIncome + value.saturated.length);
  assert.equal(value.unresolved, 0);
}
assert.deepEqual([runs.a.archerIncome, runs.b.archerIncome, runs.c.archerIncome], [8,9,6]);
assert.deepEqual(runs.c.saturated, [12,12]);
const prior=summarize(pairedStudy.prior.coins,pairedStudy.prior.dawn[1]);
assert.equal(pairedStudy.prior.keySHA256, sources.keysSHA256);
assert.deepEqual([prior.saturated,prior.archerIncome,prior.expired],[[12,12],6,['deer','deer']]);
assert.equal(pairedStudy.current.keySHA256, sources.keysSHA256);
const patrolStudy=require('./巡猎结束后追币.json');
assert.equal(patrolStudy.keySHA256,sources.keysSHA256);
assert.deepEqual([...coins.values()],patrolStudy.coins);
assert.deepEqual(live.dawn,patrolStudy.dawn);
for(const c of coins.values()){
  if(c.fate==='archer')assert.equal(c.after,Math.min(12,c.before+1),'archer balance at '+c.pickupFrame);
}
const unobserved = capture(root, input.keys, {});
assert.equal(live.saveSHA256, unobserved.saveSHA256, 'hunt accounting must preserve the replay');
if (require.main === module) console.log(JSON.stringify({runs, saveSHA256:live.saveSHA256}, null, 2));
