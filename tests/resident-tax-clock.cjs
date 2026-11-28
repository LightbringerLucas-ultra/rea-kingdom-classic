const assert=require('node:assert/strict');
const Game=require('../game.js');
const samples=require('./original-resident-tax-clock.json');
function replay(rate,restore){
  let g=new Game('residents-give-tax-to-the-king');
  let s=g.state;
  const resident=g.person('citizen',s.player.x);
  resident.held=9;
  const actorId=resident.id;
  let frame=0,start=-1;
  const births=[],seen=new Set();
  for(;frame<rate*3;frame++){
    g.step(1/rate);
    const payer=s.people.find(p=>p.id===actorId);
    if(start<0 && payer.taxOffer)start=frame;
    for(const c of s.coins)if(c.taxPayer===actorId && !seen.has(c.id)){
      seen.add(c.id);births.push(frame-start);
    }
    if(restore && births.length===3 && !restore.done){
      g=Game.load(g.save());s=g.state;restore.done=true;
    }
    if(births.length===8)break;
  }
  assert.notEqual(start,-1);
  return births;
}
for(const sample of samples.runs){
  assert.deepEqual(replay(sample.fps),sample.debits);
  assert.deepEqual(replay(sample.fps,{}),sample.debits);
}
console.log('居民交税在每秒30、50、60帧时均与原机逐币扣款一致，读档后继续核对通过。');
