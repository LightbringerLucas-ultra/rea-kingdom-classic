const assert = require('node:assert/strict');
const Game = require('../game.js');
const original = require('./original-deer-opening.json');
const dt = 1/original.rate, unit = 40, input = {move:1};
const deer = g => g.state.animals.filter(a => a.kind==='deer');
const local = (g,x) => (x-g.state.campX)/unit-4;
const near = (got,want,tolerance) => assert(Math.abs(got-want)<=tolerance, got+' / '+want);
const g = new Game(original.seed);
const starters = deer(g);
assert.equal(starters.length,2);
starters.map(a=>local(g,a.x)).sort((a,b)=>a-b).forEach((x,i)=>near(x,original.openingPositions[i],.00001));
g.step(dt,input);
assert(starters.every(a=>a.mode==='wander' && a.timer>=3 && a.timer<=6));
for(let i=0;g.state.intro.stage!=='ride';i++){
  assert(i<300);
  assert(g.state.fauna.herds.every(h=>h.age===0));
  g.step(dt,input);
}
const groups = [...g.state.groves].sort((a,b)=>a.left-b.left);
assert.equal(groups.length,original.forests.length);
const herdFor = key => g.state.fauna.herds.find(h=>h.key===key);
groups.forEach((r,i)=>{
  const [left,right,interval]=original.forests[i];
  near(local(g,r.left),left,.00002);near(local(g,r.right),right,.00002);
  near(herdFor(r.key).interval,interval,.000002);
});
const seen = new Set(starters.map(a=>a.id)), arrivals = [];
let resumed;
for(let frame=0;frame<=1110;frame++){
  if(frame){g.step(dt,input);if(resumed)resumed.step(dt,input);}
  for(const a of deer(g)){
    if(seen.has(a.id))continue;
    seen.add(a.id);
    const i=groups.findIndex(r=>herdFor(r.key).colony===a.source);
    assert(i>=0 && a.home>=groups[i].left && a.home<=groups[i].right);
    assert.equal(a.dir,1);assert.equal(a.x,a.home);assert.equal(a.mode,'idle');
    arrivals.push([frame,'d'+(i+1)]);
  }
  if(frame===450)resumed=Game.load(g.save());
  if(resumed && frame%30===0){
    assert.deepEqual(deer(resumed),deer(g));
    assert.deepEqual(resumed.state.fauna.herds,g.state.fauna.herds);
  }
}
arrivals.sort((a,b)=>a[0]-b[0] || a[1].localeCompare(b[1]));
assert.deepEqual(arrivals,original.births);
assert.equal(deer(g).length,15);

// A stable, unobstructed one-second segment from each native movement mode.
let maxError=0;
for(const track of original.motion){
  const game=new Game('deer-flat-road');game.skipTutorial();
  const walk=track.mode==='WalkAway',home=game.state.campX,actor={
    id:game.id(),kind:'deer',hp:2,home,x:home,dir:1,mode:walk?'walk':'run',
    motionVelocity:walk?original.walk:original.run,timer:5,scanIn:5
  };
  game.state.animals=[actor];
  for(let i=1;i<track.x.length;i++){
    for(let j=0;j<3;j++)game.animalTick(dt);
    const error=Math.abs((actor.x-home)/unit-(track.x[i]-track.x[0]));
    maxError=Math.max(maxError,error);assert(error<.0001);
  }
}

// An old save has a population deadline but no accumulated per-herd time.
const legacy=JSON.parse(g.save());
const h0=legacy.fauna.herds[0];
delete h0.age;
h0.next=legacy.fauna.populationTime+.08;
legacy.animals=legacy.animals.filter(a=>a.source!==h0.colony);
const migrated=Game.load(legacy);
for(let i=0;i<2;i++)migrated.step(dt,input);
assert(!deer(migrated).some(a=>a.source===h0.colony));
migrated.step(dt,input);
assert.equal(deer(migrated).filter(a=>a.source===h0.colony).length,1);
const recovered=Game.load(migrated.save());
for(let i=0;i<30;i++){migrated.step(dt,input);recovered.step(dt,input);}
assert.deepEqual(deer(recovered),deer(migrated));
assert.deepEqual(recovered.state.fauna.herds,migrated.state.fauna.herds);
console.log('通过原机两只开场鹿、六处林地和13只补充鹿的归属与出现帧，含两种速度、正常续档和旧倒计时迁移。',{maxError});
