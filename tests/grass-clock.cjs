'use strict';
const assert=require('node:assert/strict');
const Game=require('../game.js');
const proof=require('./original-grass-clock.json');
const U=40;
for(const run of proof.rates){
  const game=new Game('native-grass-clock');
  game.skipTutorial();
  const s=game.state,dt=1/run.hz;
  const cadence=new Map(run.cadence);
  const last=Math.max(...run.patches.map(r=>r.growth.at(-1)[0]));
  const elapsed=[0],deltas=[];
  let interval=dt;
  for(let frame=run.stableFrame;frame<=last;frame++){
    if(cadence.has(frame))interval=1/cadence.get(frame);
    deltas.push(interval);elapsed.push(elapsed.at(-1)+interval);
  }
  s.time=.2;s.sites=[game.camp];s.forestFoliage=[];game.updateGroveBounds();
  s.people=[];s.animals=[];s.coins=[];
  s.accumulator=0;s.frameClock=run.stableTime-dt;s.elapsed=s.frameClock;
  s.fauna.grass=[];s.fauna.herds=[];
  delete game._grassIndex;delete game._rabbitClumps;
  const tracked=run.patches.map(ref=>{
    const firstFrame=ref.growth[0][0]-run.stableFrame;
    const target={x:game.center+(ref.x+44)*U,stage:1,tall:false,
      next:s.frameClock+elapsed[firstFrame]+deltas[firstFrame]/2};
    s.fauna.grass.push(target);
    return {target,lastWake:target.next,observed:[],expected:ref.growth.map(g=>g[0])};
  });
  let continued;
  for(let f=run.stableFrame;f<=last;f++){
    const frameSeconds=deltas[f-run.stableFrame];
    game.step(frameSeconds,{});
    if(continued)continued.step(frameSeconds,{});
    for(const row of tracked){
      if(row.lastWake!==row.target.next){
        row.observed.push(f);row.lastWake=row.target.next;
      }
    }
    if(f===run.stableFrame+run.hz*11)continued=Game.load(game.save());
  }
  let measured=0;
  for(const row of tracked){
    // The first native wake aligns the sample. All later wake frames are predictions.
    const actual=row.observed.filter(f=>f<=row.expected.at(-1));
    assert.deepEqual(actual,row.expected,'native wake at '+run.hz+' Hz, x='+row.target.x);
    measured+=actual.length-1;
  }
  assert.deepEqual(continued.state.fauna,game.state.fauna);
  assert(measured>=100);
  console.log(run.cadence.length>1?'45/30/60/50 Hz':run.hz+' Hz',measured,'native growth intervals and a mid-wait reload');
}
// The legacy format stored a fixed-step deadline independent of the fraction of a rendered frame.
const old=new Game('old-grass-time');old.skipTutorial();
delete old.state.fauna.renderedGrowth;
old.state.frameClock=4.02;old.state.elapsed=4;old.state.fauna.grass[0].next=9;
const migrated=Game.load(old.save());
assert.equal(migrated.state.fauna.grass[0].next,9.02);
