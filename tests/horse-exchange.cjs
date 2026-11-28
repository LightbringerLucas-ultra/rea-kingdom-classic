'use strict';

const assert = require('node:assert/strict');
const crypto = require('node:crypto');
const fs = require('node:fs');
const path = require('node:path');
const { gunzipSync } = require('node:zlib');
const data = require('./original-horse-exchange.json');

const root = path.resolve((require.main === module && process.argv[2]) || path.join(__dirname, '..'));
const sha256 = bytes => crypto.createHash('sha256').update(bytes).digest('hex');
const sourceHashes = new Map();
function moduleHash(name) {
  if (!sourceHashes.has(name)) sourceHashes.set(name,sha256(fs.readFileSync(path.join(root,name))));
  return sourceHashes.get(name);
}
const sample = Object.values(data.local).find(entry => Object.entries(entry.sources).every(([name, hash]) => moduleHash(name) === hash));
assert(sample, '需使用夹具记录的学习版源码');

const original = data.native.flatMap(entry => entry.exchanges);
for (const [, price] of data.evidence.prices) assert.equal(price, 3);
for (const receipt of original) {
  const { before, after, parkedAfter } = receipt;
  assert.equal(receipt.walletAtPress - before.coins, 3);
  assert.equal(receipt.offeredPrice, 3);
  assert(receipt.frame > receipt.press);
  assert.notEqual(before.steed, after.steed);
  assert.equal(receipt.buy, after.steed);
  for (const key of ['coins', 'stamina', 'fatigue', 'wellFed', 'gait', 'x']) {
    assert.equal(before[key], after[key], key);
  }
  assert.equal(parkedAfter.steed, before.steed);
  assert.equal(parkedAfter.x, after.x);
  // The first observer sampled the wallet at the two boundaries; later observers also logged each coin.
  if (receipt.walletEvents.length) {
    const debits = receipt.walletEvents.map(([, previous, next]) => Number(previous) - Number(next));
    assert.deepEqual(debits, [1, 1, 1]);
  }
}
assert(original.some(entry => entry.after.wellFed > 0));
assert(original.some(entry => entry.atPress.fatigue > 0 && entry.before.fatigue < 0));
assert(original.some(entry => entry.before.fatigue > 0 && entry.before.stamina > 0 && entry.before.stamina < 1));
assert.equal(original.length, 6);

const checkpoint = gunzipSync(Buffer.from(data.checkpoint.gzipBase64, 'base64'));
assert.equal(sha256(checkpoint), data.checkpoint.sha256);
const Game = require(path.join(root, 'game.js'));
const game = Game.load(checkpoint.toString('utf8'));
const { player } = game.state;
const horseSite = game.state.sites.find(site => site.kind === 'steed');
assert(horseSite);
const exchanges = [];
const reservations = [];
const pay = game.pay;
const updateTender = game.updateTender;
let frame = 0;

function rider() {
  const { steed, x, coins, stamina, fatigue, wellFed } = player;
  return { steed, x, coins, stamina, fatigue, wellFed };
}

game.pay = function (offer, ...extra) {
  if (offer?.entity !== horseSite) return pay.call(this, offer, ...extra);
  const before = rider();
  const remaining = game.offer(horseSite).cost;
  const result = pay.call(this, offer, ...extra);
  exchanges.push({ frame, remaining, before, after: rider() });
  return result;
};

game.updateTender = function (...args) {
  const prior = game.state.tender?.reserved ?? 0;
  const coins = player.coins;
  const result = updateTender.apply(this, args);
  const tender = game.state.tender;
  if (tender?.id === horseSite.id && tender.reserved > prior) {
    reservations.push([frame, tender.reserved, coins, player.coins]);
  }
  return result;
};

let keyIndex = 0;
let input = {};
for (frame = 1; frame <= sample.frames; frame++) {
  const change = sample.inputs[keyIndex];
  if (change && frame === change[0]) {
    const [, move, run, payHeld] = change;
    input = { move, run: Boolean(run), pay: Boolean(payHeld) };
    keyIndex++;
  }
  game.step(1 / 30, input);
}

assert.equal(keyIndex, sample.inputs.length);
assert.deepEqual(exchanges, sample.exchanges);
assert.deepEqual(reservations, sample.reservations);
assert.deepEqual(reservations.map(entry => entry[1]), [1, 2, 3, 1, 2, 3]);
assert(reservations.every(([, , before, after]) => before - after === 1));
assert.deepEqual(exchanges.map(receipt => receipt.after.steed), ['fast', 'regular']);
assert(exchanges[0].before.fatigue > 0);
assert(exchanges[1].before.wellFed > 0);
for (const { before, after } of exchanges) {
  for (const key of ['stamina', 'fatigue', 'wellFed']) assert.equal(before[key], after[key], key);
}
console.log(`原机实际换马 ${original.length} 次。学习版复验两次三币付款、疲劳与饱食继承，成交帧为 ${exchanges.map(r => r.frame).join('、')}。`);
