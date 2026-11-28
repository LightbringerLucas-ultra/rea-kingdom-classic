// Focused fixtures for Classic's 05:00/21:30 safety events and retreat outcome.
const assert=require('node:assert/strict');
const Game=require('../game.js');
const frame=1/30;
function clockFixture(seed) {
  const game=new Game(seed);
  game.skipTutorial?.();
  if(game.state.intro)game.state.intro.clockStarted=true;
  game.camp.level=2;
  return game;
}
function invader(g,kind,side=1) {
  const x=g.center+side*2400;
  const e={id:g.id(),kind,x,home:x+side*450,side,dir:-side,y:kind==='floater'?80:0,
    hp:10,maxHp:10,cooldown:1,retaliation:true,action:'walk',loot:'',flee:false};
  g.state.enemies.push(e);
  return e;
}
function beforeMorning(g){
  const s=g.state;
  s.day=s.bossDay;s.time=1-frame/(s.dayLength*2);s.phase='night';s.kingdomSafe=false;
}
const blood=clockFixture('blood-dawn');
beforeMorning(blood);
const expectedDay=blood.state.day+1;
const monsters=['greed','tough','masked','floater','ogre','breeder','killer'].map(k=>invader(blood,k));
blood.step(frame);
assert.equal(blood.state.day,expectedDay);
assert(blood.state.time>=0 && blood.state.time<.001);
assert.deepEqual(monsters.map(e=>e.flee),[true,true,true,false,false,false,false]);
assert(!blood.state.kingdomSafe);
assert.equal(blood.state.tax,0);
// The first cleared dawn is eligible while the ground raider is still on screen.
const dawn=clockFixture('dawn-tax');
beforeMorning(dawn);
const runner=invader(dawn,'greed');
dawn.step(frame);
assert.equal(dawn.state.tax,6);
assert(dawn.state.kingdomSafe && runner.flee && dawn.state.enemies.includes(runner));
const late=clockFixture('late-safe');
late.state.day=8;late.state.time=.3;late.state.kingdomSafe=false;
late.checkRaidOutcome(true);
assert(late.state.kingdomSafe);assert.equal(late.state.tax,6);
late.state.tax=2;late.checkRaidOutcome(false);assert.equal(late.state.tax,2);
late.nightfall();late.state.time=.8;late.checkRaidOutcome(true);
assert(!late.state.kingdomSafe);assert.equal(late.state.tax,2);
const charge=clockFixture('charge-before-dawn');
beforeMorning(charge);
const raider=invader(charge,'tough');
raider.charging=true;raider.chargeLeft=.2;
charge.step(frame);
assert(raider.retreatAtDawn && raider.charging && !raider.flee);
charge.step(.24);
assert(raider.flee && charge.state.kingdomSafe);
const final=clockFixture('final-retreat');
beforeMorning(final);final.state.finalBattle=true;
const tail=invader(final,'tough');
final.state.player.crowned=false;
final.step(frame);
assert(tail.flee && final.state.enemies.includes(tail));
assert.equal(final.state.status,'won');
const queued=clockFixture('queued-final');
queued.state.finalBattle=true;
queued.queueClassicWave('final',12,1);queued.checkRaidOutcome(false);
assert.equal(queued.state.status,'playing');
const intro=clockFixture('intro-clock');
intro.state.intro={...intro.state.intro,clockStarted:false};intro.state.time=-1/24;
// Wave dispatch is also dormant while the opening sequence owns the clock.
const lastPlanned=intro.state.raidDay;
intro.waveTick(frame);assert.equal(intro.state.raidDay,lastPlanned);

// Native journal, date 6, right port at x=106, right border at x=4.5.
// The 01:00 arrival uses the empty roster's 5 units/s. Its distance is
// 101.5 world units, so the departure callback is due at hour 22.97.
function recoveryFixture(){
  const g=clockFixture('dated-empty-portal'),s=g.state;
  s.day=7;s.bossDay=6;s.time=0;s.raidDay=undefined;s.people=[];s.enemies=[];s.waves=[];
  const east=s.sites.filter(b=>b.kind==='portal'&&b.side===1),west=s.sites.filter(b=>b.kind==='portal'&&b.side===-1);
  east[0].x=g.center+110*40;east[1].x=g.center+180*40;
  for(const gate of [...east,...west])gate.open=false;
  const wall=s.sites.find(b=>b.kind==='wall'&&b.side===1);wall.level=1;wall.x=g.center+8.5*40;
  g.random=()=>.75;g.waveTick(frame);
  return {g,s,near:east[0],far:east[1],west};
}
const recovery=recoveryFixture(),rs=recovery.s,appointment=rs.raidSchedule[0];
assert.equal(rs.raidSchedule.length,1);assert.equal(appointment.side,1);
assert.equal(appointment.name,'recovery');assert.equal(appointment.index,6);
const absoluteHour=seconds=>5+24*seconds/rs.dayLength;
assert(Math.abs(absoluteHour(appointment.departure)-22.971)<.002);
assert(Math.abs(absoluteHour(appointment.warning)-16.971)<.002);
rs.time=(appointment.warning-.01)/rs.dayLength;recovery.g.waveTick(frame);
assert(!recovery.near.open);rs.time=(appointment.warning+.01)/rs.dayLength;recovery.g.waveTick(frame);
assert(recovery.near.open && !recovery.far.open && recovery.west.every(b=>!b.open));
const recoveryResume=Game.load(recovery.g.save());
for(const game of [recovery.g,recoveryResume]){
  const state=game.state,gate=state.sites.find(b=>b.id===recovery.near.id);
  state.time=(appointment.departure+.01)/state.dayLength;game.waveTick(frame);
  assert.equal(state.raidSchedule.length,0);assert.equal(state.waves.length,0);
  assert.equal(state.enemies.length,0);assert(gate.open);
  game.waveTick(frame);assert.equal(state.raidSchedule.length,0);
  // Only an approaching citizen or monarch provokes the portal's own guards.
  state.player.x=gate.x;
  for(let i=0;i<350 && !state.enemies.length;i++)game.waveTick(frame);
  assert.equal(state.enemies.length,1);assert(gate.open);
  state.player.x=game.center;game.sunriseRaid();assert(gate.open);
}
// Director's road lookup may use the opposite side; OpenPortal explicitly
// forbids that fallback. The empty dispatch cannot open either remaining gate.
const noEast=recoveryFixture(),noEastEvent=noEast.s.raidSchedule[0];
noEast.near.level=0;noEast.far.level=0;
noEast.s.time=(noEastEvent.departure+.01)/noEast.s.dayLength;noEast.g.waveTick(frame);
assert(noEast.west.every(b=>!b.open));assert.equal(noEast.s.waves.length,0);
// A previously released v1 save may contain the legacy empty recovery schedule.
const legacyRecovery=recoveryFixture();delete legacyRecovery.s.recoveryScheduledDay;
legacyRecovery.s.raidSchedule=[];const migrated=Game.load(legacyRecovery.g.save());
migrated.waveTick(frame);assert.equal(migrated.state.raidSchedule.length,1);
console.log('PASS uninterrupted blood-night clock, dawn species, charge completion, delayed safety/tax, retreat victory and pending final queue.');
