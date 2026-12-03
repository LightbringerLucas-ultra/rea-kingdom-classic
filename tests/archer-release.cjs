'use strict';
const assert=require('node:assert/strict');
const Game=require('../game.js'),evidence=require('./original-archer-release.json');
const U=40,dt=1/30;
let shots=0,left=0,right=0,crossed=0,checked=0;
for(const sample of evidence.native){
  for(const shot of sample.shots){
    shots++;
    assert(Math.abs(shot.arrowXY[0]-shot.shooterXY[0]-shot.drawDirection*.15)<.00001);
    assert(Math.abs(shot.arrowXY[1]-shot.shooterXY[1]-.4)<.00001);
    if(shot.drawDirection<0)left++;else right++;
    // Only the tracked archer has a paired position 13 frames earlier.
    if(!shot.before || (shot.before[1]>shot.before[0]?1:-1)!==shot.drawDirection)continue;
    const g=new Game('shot-origin');g.skipTutorial();
    const s=g.state,x=pos=>g.center+pos*U;
    s.sites=[g.camp];s.enemies=[];s.people=[];s.time=.2;
    const a=g.person('archer',x(shot.before[0]),-1);a.timer=0;
    const prey={id:g.id(),kind:shot.target.startsWith('Deer')?'deer':'rabbit',hp:2,x:x(shot.before[1])};
    if(Math.abs(prey.x-a.x)>5*U)continue;
    s.animals=[prey];a.wildlifeScan={last:s.elapsed,members:[prey.id]};g.soldierTick(a,0,dt);
    if(!a.aim)continue;
    assert.equal(a.aim.direction,shot.drawDirection);
    const saved=Game.load(g.save()),legacy=JSON.parse(g.save());
    // Older mid-draw saves keep the initial direction on the archer.
    delete legacy.people[0].aim.direction;legacy.people[0].aim.height=17;
    for(const copy of [g,saved,Game.load(legacy)]){
      const archer=copy.state.people[0],animal=copy.state.animals[0];
      archer.x=x(shot.shooterXY[0]);animal.x=x(shot.targetXY[0]);
      if(archer.aim.direction!=null)archer.dir=-shot.drawDirection;
      for(let n=0;!copy.state.shots.length;n++){
        assert(n<20);copy.soldierTick(archer,0,dt);
      }
      const b=copy.state.shots[0];
      assert.equal(b.target,animal.id);assert.equal(b.owner,archer.id);assert.equal(b.sourceX,archer.x);
      assert(Math.abs((b.x-copy.center)/U-shot.arrowXY[0])<.00001);
      assert(Math.abs(b.y/U+.875-shot.arrowXY[1])<.00001);
      assert.equal(archer.dir,b.vx>0?1:-1);
    }
    checked++;
    if(shot.drawDirection!==Math.sign(shot.velocity[0]))crossed++;
  }
}
assert(shots>=6 && left>0 && right>0 && crossed>=1 && checked>=3);
const old=evidence.learning,cur=evidence.candidate;
const deer=old.drops.find(d=>d.kind==='deer'),first=cur.pickups[0],rabbit=cur.drops.find(d=>d.kind==='rabbit');
const oldHits=old.contacts.filter(c=>c.body===deer.id),newHits=cur.contacts.filter(c=>c.body===deer.id);
assert.equal(oldHits.length,2);assert.equal(oldHits[0].before.hp,2);assert.equal(oldHits[0].after.hp,1);
assert.equal(oldHits[0].owner,oldHits[1].owner);assert.notEqual(oldHits[0].aim,deer.id);assert.equal(oldHits[1].aim,deer.id);
assert.equal(newHits[0].f,oldHits[0].f-1);assert.equal(newHits[1].f,oldHits[1].f);
assert.equal(first.coin,rabbit.coins[0][0]);assert.equal(old.pickups[0].coin,deer.coins[0][0]);
assert.equal(evidence.historical.individualArrows,null);
const oldCoin=deer.coins[0][0];
const firstTest=data=>data.coinContacts.find(t=>t.f===1653 && t.coin===oldCoin);
assert(firstTest(old).touches && Math.abs(firstTest(old).dx)<=.29);
assert(!firstTest(cur).touches && Math.abs(firstTest(cur).dx)>.29);
assert.equal(evidence.ablations['horizontal-only'][0].coin,first.coin);
assert.equal(evidence.ablations['vertical-only'][0].coin,oldCoin);
const originalCoin=evidence.historical.groundDrops[0];
assert.equal(originalCoin.frame,1533);assert.equal(originalCoin.pickup.frame,1653);
assert(originalCoin.animal.startsWith('Bunny') && originalCoin.pickup.actor.startsWith('Archer'));
const firstReceived=run=>run.groundDrops.filter(d=>d.pickup).sort((x,y)=>x.pickup.frame-y.pickup.frame)[0];
assert(evidence.native.some(n=>firstReceived(n).animal.startsWith('Deer')));
assert(evidence.native.some(n=>firstReceived(n).animal.startsWith('Bunny')));
assert(evidence.native.some(n=>n.samples.some(s=>s.prey.some(a=>a.state==='Wander' && a.hp===2 && a.vx!==0))));
const keys=require('./first-night/固定种子首夜原机.json').keys;
const edges=new Map(keys.map(([f,move,pay])=>[f,{move,pay:!!pay}]));
const natural=new Game(731615947),state=natural.state,contacts=[],picks=[];
let frame=0,input={};
const advance=natural.shotTick,receive=natural.collectFieldCoin;
natural.shotTick=function(dt){
  const arrows=state.shots.filter(s=>s.kind==='arrow'&&!s.spent);
  advance.call(this,dt);
  for(const a of arrows)for(const hit of a.hitIds||[])contacts.push([frame,a.id,a.owner,a.target,hit]);
};
natural.collectFieldCoin=function(c,person){
  if(c.hunt)picks.push([frame,c.id,person.id]);
  return receive.call(this,c,person);
};
for(let title=0;state.intro.stage!=='ride';title++)natural.step(dt,{move:title>=314?1:0});
const ordinary=require('./forest-grass-opening-hunt.json');
for(frame=1;frame<=ordinary.lastFrame;frame++){input=edges.get(frame-1)??input;natural.step(dt,input);}
if(require.main===module && process.argv[2]){
  const fs=require('node:fs'),crypto=require('node:crypto');
  const sourceSHA256=Object.fromEntries(['game.js','combat.js'].map(name=>[name,
    crypto.createHash('sha256').update(fs.readFileSync(require.resolve('../'+name))).digest('hex')]));
  fs.writeFileSync(process.argv[2],JSON.stringify({seed:ordinary.seed,titleFrames:ordinary.titleFrames,
    lastFrame:ordinary.lastFrame,sourceSHA256,contacts,pickups:picks},null,2)+'\n');
}else{
  const after=require('./patrol-window-opening-hunt.json');
  assert.equal(after.lastFrame,ordinary.lastFrame);
  assert.deepEqual(contacts,after.contacts);
  assert.deepEqual(picks,after.pickups);
}
console.log('原机'+shots+'次射箭，左右出弦、猎物换边、旧拉弓存档和首猎币归属通过；复验其中'+checked+'次出弦');
