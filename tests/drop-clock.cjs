const assert=require('node:assert/strict');
const Game=require('../game.js'),native=require('./original-drop-clock.json');
const results=[];
for(const sample of native.cases){
  const g=new Game('roadside-wallet-clock');g.skipTutorial();const s=g.state,p=s.player;
  s.people=[];s.coins=[];s.enemies=[];s.animals=[];s.sites=[g.camp];s.intro=null;
  p.x=g.center+1200;p.dir=1;p.coins=sample.wallet;
  s.frameClock=sample.startTime;
  p.rideMotion={phase:sample.startTime-sample.startFixedTime,velocity:0,target:0};
  const dt=1/sample.rate;
  let drop,unlocked,picked,resumed;
  for(let frame=1;frame<=sample.credited+2;frame++){
    const hold=frame>=sample.birth && frame<sample.birth+4;
    g.step(dt,{pay:hold});
    if(resumed)resumed.step(dt,{pay:hold});
    if(frame<sample.birth){assert.equal(p.coins,sample.wallet);continue;}
    if(!drop){
      drop=s.coins.find(c=>c.droppedByPlayer);
      assert(drop && p.coins===sample.wallet-1);
      assert(Math.abs(drop.dropperUnlockAt-(sample.birthTime+sample.seconds))<.00001);
    }
    if(frame===sample.rate*2){p.x=drop.x;resumed=Game.load(g.save());}
    if(s.frameClock>=drop.dropperUnlockAt)unlocked??=frame;
    if(p.coins===sample.wallet)picked??=frame;
    if(resumed){assert.equal(resumed.state.player.coins,p.coins);}
  }
  assert.equal(unlocked,sample.unlock);assert.equal(picked,sample.credited);
  assert.deepEqual(g.state,resumed.state);
  results.push([sample.rate,unlocked-sample.birth,picked-sample.birth]);
}
// Legacy saves contain only the old relative timer. A noncontacting rider can
// approach later, and rendering without a physics step must not pay out early.
{
  const g=new Game('legacy-purse-drop');g.skipTutorial();
  const s=g.state,p=s.player;s.coins=[];s.people=[];s.enemies=[];s.sites=[g.camp];s.intro=null;
  p.x=g.center+1800;p.coins=1;
  const c=g.tossWalletCoin();p.coins--;c.x=p.x+80;c.lock=.08;c.age=4.92;c.y=0;c.fieldSettled=true;
  const saved=JSON.parse(g.save());delete saved.frameClock;delete saved.coins[0].dropperUnlockAt;
  const old=Game.load(saved);
  for(let i=0;i<20;i++)old.step(1/120);
  assert.equal(old.state.player.coins,0);
  old.state.player.x=old.state.coins[0].x;old.state.player.rideMotion.phase=0;
  old.step(1/120);old.step(1/120);assert.equal(old.state.player.coins,0);
  old.step(1/120);assert.equal(old.state.player.coins,1);
}
console.log('通过原版 30、50、60 Hz 投币等待、接触返捡与旧档续计。',results);
