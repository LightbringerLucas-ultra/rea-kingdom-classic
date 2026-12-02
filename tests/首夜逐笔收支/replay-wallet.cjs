'use strict';
const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const assert = require('node:assert/strict');
const hash = x => crypto.createHash('sha256').update(x).digest('hex');

function capture(root, keys, sources, huntCoins) {
  for (const [name, expected] of Object.entries(sources)) {
    assert.equal(hash(fs.readFileSync(path.join(root, name))), expected, name);
  }
  const Game = require(path.join(root, 'game.js'));
  const game = new Game(731615947), state = game.state, king = state.player;
  const inputs = new Map(keys.map(([f, move, pay]) => [f, { move, pay: !!pay }]));
  const royal = [], pickups = [], taxDrops = [], offers = [], receipts = [];
  const raiderGains = new Map(), quarry = new Map(), fallen = new Set();
  const snapshot = c => ({ id:c.id, opening:!!c.opening, hunt:!!c.hunt, refund:!!c.friendlyClaimedByRider,
    payer:c.taxPayer ?? null, droppedByPlayer:!!c.droppedByPlayer });
  let f = 0, held = king.coins, context = null, lastRoyalPickup = null;
  function watch(method, observer) {
    const original = game[method];
    game[method] = function (...args) { return observer(original.bind(this), ...args); };
  }
  function inContext(info, run) {
    const previous = context;
    context = info;
    try { return run(); } finally { context = previous; }
  }
  Object.defineProperty(king, 'coins', {
    enumerable:true, configurable:true, get:() => held,
    set(value) {
      if (huntCoins && lastRoyalPickup?.kind === 'hunt') {
        Object.assign(huntCoins.get(lastRoyalPickup.coin), {before:held, after:value});
        if (value === held) lastRoyalPickup = null;
      }
      if (held !== value) {
        let cause = value > held ? lastRoyalPickup : context;
        if (!cause && value < held) {
          const calls = new Error().stack;
          if (/at spill \(/.test(calls) && /at hitPerson \(/.test(calls)) {
            cause = {kind:'hit', nearby:state.enemies.filter(e => Math.abs(e.x-king.x)<35).map(e=>[e.id,e.kind])};
          }
        }
        if (!cause) cause = { kind:'unclassified' };
        royal.push({ f, before:held, after:value, ...cause });
        if (value > held) lastRoyalPickup = null;
      }
      held = value;
    }
  });
  watch('updateTender', (run, dt, input) => {
    const tx = state.tender, offer = tx ? null : game.interaction();
    const info = { kind:'payment', target:tx?.kind ?? offer?.kind ?? null };
    const first = royal.length;
    const result = inContext(info, () => run(dt, input));
    for (const change of royal.slice(first)) if (change.kind === 'payment') {
      change.phase = state.tender?.phase ?? null;
    }
    return result;
  });
  watch('dropFromPurse', run => inContext({kind:'toss'}, () => run()));
  watch('recordEvent', (run, event, ...args) => {
    if (event === 'rabbitKilled' || event === 'deerKilled') {
      const target = state.animals.find(a => a.hp === 0 && !fallen.has(a.id));
      assert(target);
      fallen.add(target.id);
      for (const coin of state.coins.filter(c => c.hunt && !quarry.has(c.id) && c.age === 0 && c.x === target.x)) {
        quarry.set(coin.id, [f, target.kind, target.id]);
        huntCoins?.set(coin.id, {dropFrame:f, prey:target.kind, fate:'on-field'});
      }
    }
    return run(event, ...args);
  });
  watch('collectFieldCoin', (run, c, person) => {
    const coin = snapshot(c);
    const entry = { f, who:person === king ? 'king' : person.id, role:person === king ? 'king' : person.role, ...coin };
    pickups.push(entry);
    if (huntCoins && c.hunt) Object.assign(huntCoins.get(c.id), {pickupFrame:f, fate:entry.role});
    if (person === king) {
      lastRoyalPickup = { kind:coin.payer ? 'tax' : coin.opening ? 'opening' : coin.hunt ? 'hunt' : coin.refund ? 'refund' : 'other-pickup',
        coin:coin.id, payer:coin.payer };
      if (coin.hunt) { assert(quarry.has(coin.id)); lastRoyalPickup.prey=quarry.get(coin.id); }
    } else if ([32,33].includes(person.id)) receipts.push(entry);
    return run(c, person);
  });
  if (huntCoins) {
    watch('receiveResidentCoin', (run, coin, resident) => {
      const before = resident.held || 0;
      const result = run(coin, resident);
      if (coin.hunt) Object.assign(huntCoins.get(coin.id), {before, after:resident.held});
      return result;
    });
    watch('recycleCoinSlot', (run, coin, ...rest) => {
      const observed = coin?.hunt && huntCoins.get(coin.id);
      if (observed?.fate === 'on-field' && coin.taken && coin.age > 121 + (coin.initialLock ?? 0)) {
        Object.assign(observed, {fate:'expired', expiredFrame:f});
      }
      return run(coin, ...rest);
    });
  }
  watch('offerResidentTaxes', (run, p) => {
    const old = p.taxOffer, result = run(p);
    if (!old && p.taxOffer) offers.push({f, who:p.id, role:p.role, held:p.held});
    return result;
  });
  watch('advanceResidentTaxes', (run, ...args) => {
    const begin = state.coins.length;
    const result = run(...args);
    for (const c of state.coins.slice(begin)) {
      assert(c.taxPayer);
      const p = state.people.find(v => v.id === c.taxPayer);
      taxDrops.push({ f, coin:c.id, who:p.id, role:p.role, after:p.held });
      let taken = c.taken;
      Object.defineProperty(c,'taken',{enumerable:true,configurable:true,get:()=>taken,set(value){
        if (value && !taken && /at takeRaidLoot \(/.test(new Error().stack)) {
          const e=state.enemies.find(e=>e.id===c.enemyClaimer);
          assert(e);
          raiderGains.set(c.id,[f,e.id,e.kind]);
        }
        taken=value;
      }});
    }
    return result;
  });
  for (let title = 0; state.intro.stage !== 'ride'; title++) {
    assert(title < 800);
    game.step(1/30, {move:title >= 314 ? 1 : 0});
  }
  let input = {};
  for (f = 1; state.day < 2; f++) {
    assert(f < 8300);
    input = inputs.get(f-1) ?? input;
    game.step(1/30, input);
  }
  for (const event of royal) if (event.kind === 'unclassified') {
    throw Error('Unattributed wallet change at frame ' + event.f);
  }
  const taxFates = taxDrops.map(t => {
    const pickup = pickups.find(p => p.id === t.coin);
    const coin = state.coins.find(c => c.id === t.coin);
    return {...t, disposition:pickup ? [pickup.f, pickup.who, pickup.role] : raiderGains.get(t.coin) ??
      [null, coin ? 'on-field' : 'unobserved']};
  });
  if (huntCoins) {
    for (const [id, coin] of huntCoins) {
      if (coin.fate === 'on-field' && !state.coins.some(c => c.id === id && !c.taken)) coin.fate = 'unobserved';
    }
  }
  return {royal, offers, receipts, taxFates, dawn:[f-1,king.coins], saveSHA256:hash(game.save())};
}
module.exports = { capture, hash };
