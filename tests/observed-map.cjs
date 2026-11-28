const assert=require('node:assert/strict');
const Game=require('../game.js');
// Signed layout weights from the installed game's "Generated Level" journal.
// They rank the blocks. Concatenating each block's measured width recovers world positions.
const observed={
  player:-1,merchant:-51,villages:[-78,-49,-21,17,30,85],
  portals:[-72,-48,62,84],chests:[-73,58],clearings:[-41,57],
  mason:41,archer:61,builder:-39,meadow:93
};
const game=new Game('classic-build-1062187-observed',observed);
const s=game.state, relative=x=>(x-game.center)/40,initialTime=s.time;
assert.equal(s.width/40,436);
assert.deepEqual(s.sites.filter(b=>b.kind==='village' && !b.starting).map(b=>relative(b.x)),[-190,-142,-78,46,66,166]);
assert.deepEqual(s.sites.filter(b=>b.kind==='portal').map(b=>relative(b.x)),[-162,-126,138,150]);
assert(Math.abs(relative(s.sites.find(b=>b.kind==='steed').x)-184.453)<.001);
assert.equal(relative(s.merchantSpawn),-154);
assert.equal(relative(s.player.x),-64);
// Ride naturally along the opening coin trail, then observe both first-night attacks from the keep.
const sides={};
while(s.elapsed<275 && s.status==='playing'){
  game.step(1/30,{move:s.player.x<game.center?1:0});
  for(const e of s.enemies){
    const road=Math.abs(e.home-game.front(e.side));
    const r=sides[e.side]??={gateUnits:relative(e.home),roadUnits:road/40,startMultiplier:e.march.multiplier,
      firstSpawnAt:+(s.elapsed-s.intro.clockAt).toFixed(2)};
    if(!r.arrivedAt && Math.abs(e.x-game.center)<=Math.abs(game.front(e.side)-game.center)+2)
      r.arrivedAt=+(s.elapsed-s.intro.clockAt).toFixed(2);
  }
  if(sides[-1]?.arrivedAt && sides[1]?.arrivedAt)break;
}
assert.equal(sides[-1].gateUnits,-126);assert.equal(sides[1].gateUnits,138);
assert.equal(sides[-1].roadUnits,122);assert.equal(sides[1].roadUnits,134);
for(const r of Object.values(sides)){
  assert(r.arrivedAt);
  const firstTwoSeconds=2*(2*r.startMultiplier-.12);
  const travelTime=.04+2+(r.roadUnits-firstTwoSeconds)/1.88;
  assert(Math.abs(r.arrivedAt-r.firstSpawnAt-travelTime)<.15);
  assert(r.arrivedAt>210-initialTime*240);
}
for (const [side,loggedHour] of [[-1,19+53/60],[1,19+17/60]]) {
  const r=sides[side],departure=5+21-r.roadUnits/2/10;
  assert(Math.abs(loggedHour-departure)<1.01/60); // the original journal truncates minutes
  assert(Math.abs((departure-5-initialTime*24)*10-r.firstSpawnAt)<.35);
}
console.log(JSON.stringify(sides,null,2));
