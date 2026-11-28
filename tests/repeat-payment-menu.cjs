'use strict';
const assert=require('node:assert/strict');
// A second menu load rebuilds grass, while the same payment and world state must survive.
module.exports=function checkPaymentReload(previous,next){
  function persistent(game){
    const s=JSON.parse(game.save());
    delete s.fauna.grass;delete s.fauna.pendingClearGrass;delete s.fauna.clearAfterFrame;
    s.fauna.herds=s.fauna.herds.map(h=>[h.key,h.colony]);
    delete s.fauna.rng;
    s.animals=s.animals.filter(a=>a.kind!=='rabbit' && a.kind!=='deer');
    return s;
  }
  assert.deepEqual(persistent(next),persistent(previous));
  assert(next.state.animals.every(a=>a.kind!=='rabbit' && a.kind!=='deer'));
  const saved=new Set(previous.state.fauna.grass.map(p=>p.x));
  const rebuilt=next.state.fauna.grass,pending=new Set(next.state.fauna.pendingClearGrass||[]);
  assert.equal(rebuilt.length,new Set(rebuilt.map(p=>p.x)).size);
  assert([...saved].every(x=>rebuilt.some(p=>p.x===x)));
  assert(rebuilt.every(p=>saved.has(p.x) || pending.has(p.x)));
  assert(rebuilt.every(p=>!p.tall && (pending.has(p.x)?p.next===null:Number.isFinite(p.next))));
};
