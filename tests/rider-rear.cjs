const assert=require('node:assert/strict');
const Game=require('../game.js');
const ref=require('./original-rider-rear.json');
const g=new Game('tired-on-grass');g.skipTutorial();
g.groundAt=()=>'grass';
const p=g.state.player,base=p.x;
p.wellFed=45;p.fatigue=10;p.rearLock=0;p.gait='walk';p.moving=true;p.dir=1;
p.rideMotion={velocity:ref.rows[0][2],target:2,phase:0};
g.ride(0,{move:1,run:true});
assert.equal(p.gait,'rear');
p.rideMotion.phase=ref.phaseAtFirstRear;
const first=ref.rows[0][1];
let peakPosition=0,peakSpeed=0;
for(const [frame,x,speed,target,action] of ref.rows){
  if(frame)g.step(1/ref.sampleRate,{move:1});
  peakPosition=Math.max(peakPosition,Math.abs((p.x-base)/40-(x-first)));
  peakSpeed=Math.max(peakSpeed,Math.abs(p.rideMotion.velocity-speed));
  if(frame>0 && frame<ref.standingAfterFrames-1)assert.equal(p.gait,action.toLowerCase());
  assert.equal(p.rideMotion.target,target);
}
assert.equal(p.gait,'stand');
assert(peakPosition<.0001 && peakSpeed<.00001);
console.log('通过原版疲劳扬蹄的滑行与刹停。',{frames:ref.rows.length,peakPosition,peakSpeed});
