const assert=require('node:assert/strict');
const Game=require('../game.js');
const native=require('./original-defeat-retreat.json');
const campaign=require('./original-later-campaign.json');
const g=new Game('original-loss-retreat');
g.skipTutorial();
const s=g.state, frame=1/30;
s.people=[];s.tools=[];s.coins=[];
s.player.coins=0;s.player.crowned=false;
const initialX=g.center-10;
s.crown={x:initialX,y:0,landed:true};
function creature(kind,x,side) {
  const e={id:g.id(),kind,side,x,home:g.center+side*3000,y:kind==='floater'?60:0,
    dir:-side,hp:4,maxHp:4,cooldown:0,action:'walk',flee:false,loot:''};
  s.enemies.push(e);return e;
}
// The crown carrier crossed from the opposite wing. It returns to a gate on
// the side where it actually picked up the crown, as the native AI does.
const carrier=creature('greed',initialX,1);
const westFlyer=creature('floater',g.center-300,-1);
const charging=creature('tough',g.center+300,1);
charging.charging=true;charging.chargeLeft=.4;
g.queueClassicWave('regular',0,1);
const frozen={time:s.time,day:s.day,playerX:s.player.x};
g.enemyTick(frame);
assert.equal(s.status,'lost');
assert(s.defeatRetreatOrdered);
assert(s.enemies.every(e=>e.shouldRetreat));
assert(s.enemies.every(e=>!e.flee));
assert.equal(native.frames[0].flagged,native.frames[0].live);
assert.equal(native.frames[0].attacking,native.frames[0].live);
assert(native.hours.every(hour=>hour===native.hours[0]));
assert(native.states.every(state=>state==='GameOver'));
assert.equal(campaign.stop.reason,'game-over');
assert.equal(campaign.end.crowned,false);
assert(campaign.end.retreatFlag>0);

let simulated=0;
for (const observed of native.frames.slice(1)) {
  while(simulated+frame/2<observed.seconds){
    g.step(frame,{move:1,run:true,pay:true});
    simulated+=frame;
    if(simulated<.38)assert(!charging.flee);
  }
  assert(carrier.flee && carrier.dir===-1);
  const localUnits=(carrier.x-initialX)/40;
  const nativeUnits=observed.carrierX-native.frames[0].carrierX;
  assert(Math.abs(localUnits-nativeUnits)<.17,'crown-carrier displacement at '+observed.seconds);
}
assert(westFlyer.x<g.center-300 && charging.x>g.center+300);
assert.deepEqual({time:s.time,day:s.day,playerX:s.player.x},frozen);
assert(s.enemies.some(e=>!e.shouldRetreat),'previously queued attackers still emerge');
assert(native.frames.at(-1).live>native.frames.at(-1).flagged);
// Older ended saves did not store a retreat command.
const loaded=Game.load(g.save());
delete loaded.state.defeatRetreatOrdered;
for(const e of loaded.state.enemies)delete e.shouldRetreat;
loaded.step(frame);
assert(loaded.state.defeatRetreatOrdered && loaded.state.enemies.every(e=>e.shouldRetreat));
console.log('通过原版失冠后全军撤退、地面行进轨迹与后续出门敌人的对照。');
