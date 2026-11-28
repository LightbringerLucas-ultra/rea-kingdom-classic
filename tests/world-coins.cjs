const assert=require('node:assert/strict');
const Game=require('../game.js');
const field=require('../world-coins.js');
const native=require('./original-world-coin.json');
const U=40;
function setup(){
  const g=new Game('field-wallet-control');g.skipTutorial();
  const s=g.state;s.coins=[];s.people=[];s.enemies=[];s.player.x=g.center+1200;s.player.dir=1;s.player.coins=1;
  s.sites=s.sites.filter(b=>b.kind==='camp');s.intro=null;
  return g;
}
const g=setup(),s=g.state,p=s.player;
// Couple only the sampled random horizontal impulse. The launch point, vertical
// impulse, gravity, contact shape and solver settings come from the game itself.
g.random=()=>native.velocity[0]+.5;
g.dropFromPurse();
const c=s.coins.at(-1),project=()=>[native.rider[0]+(c.x-p.x)/U,native.rider[1]+c.y/U,c.vx/U,c.vy/U];
assert.equal(p.coins,0);assert.equal(c.lock,5);
let maxPositionError=0,maxVelocityError=0;
const bounces=[];
let n=0;
for(const [step,x,y,vx,vy] of native.samples){
  while(n<step){
    const prev=c.vy;field.advance(c,native.dt);n++;
    if(prev<0 && c.vy>0)bounces.push(n);
  }
  const actual=project();
  maxPositionError=Math.max(maxPositionError,Math.abs(actual[0]-x),Math.abs(actual[1]-y));
  maxVelocityError=Math.max(maxVelocityError,Math.abs(actual[2]-vx),Math.abs(actual[3]-vy));
}
assert(maxPositionError<.001,'Maximum trajectory error '+maxPositionError);
assert(maxVelocityError<.001,'Maximum velocity error '+maxVelocityError);
assert.deepEqual(bounces,[27,47,58]);

// Ordinary game input, including the 30 Hz simulation, the 50 Hz field-coin
// accumulator and the wallet pickup. Save during the first rebound, then resume.
const live=setup();live.random=()=>native.velocity[0]+.5;
const liveState=live.state;
live.step(1/30,{pay:true});live.step(1/30);
const tossed=liveState.coins.find(coin=>coin.droppedByPlayer);
assert(tossed);assert.equal(liveState.player.coins,0);
while(tossed.age<.61)live.step(1/30);
const restored=Game.load(live.save());
for(let i=0;i<106;i++){
  live.step(1/30);restored.step(1/30);
  const twin=restored.state.coins.find(coin=>coin.id===tossed.id);
  assert(twin && Math.abs(twin.x-tossed.x)<.001 && Math.abs(twin.y-tossed.y)<.011);
}
assert(tossed.hitGround);assert.equal(liveState.player.coins,0);
for(let i=0;i<100 && !liveState.player.coins;i++)live.step(1/30);
assert.equal(liveState.player.coins,1);assert(!liveState.coins.includes(tossed));
assert(Math.abs(tossed.age-native.walletCredited)<=2/30);
const visual=liveState.coinPickups.find(f=>f.id===tossed.id);
assert(visual.duration>0 && visual.duration<.2);
for(let i=0;i<10;i++)live.step(1/30);
assert(!liveState.coinPickups.some(f=>f.id===tossed.id));
console.log('通过原机野外投币 81 个定步样本、三次回弹、地面停稳、返捡与空中续档。',
  {maxPositionError,maxVelocityError,nativePickup:native.walletCredited,studyPickup:tossed.age});
require('./field-coin-groups.cjs');
require('./opening-coin-contact.cjs');
