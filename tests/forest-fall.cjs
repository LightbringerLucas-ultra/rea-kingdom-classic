const assert=require('node:assert/strict');
const art=require('../forest.js');
const source=require('./original-forest-fall.json');
assert.equal(source.treeCount,12);
assert(source.clipCounts.left>0 && source.clipCounts.right>0);
assert.equal(source.removedAt.length,source.treeCount);
assert(source.removedAt.every(t=>t>=4 && t<4.05));
for(const s of source.samples){
  const pose=art.fallPose(s.clip,s.playhead);
  assert(Math.abs(pose.angle*180/Math.PI-s.degrees)<.05);
  assert(Math.hypot(pose.dx-s.trunk[0],pose.dy-s.trunk[1])<.001);
  assert(Math.hypot(pose.leafX-s.leaf[0],pose.leafY-s.leaf[1])<.003);
  const live=art.fallPose(s.clip,s.age);
  assert(Math.abs(live.alpha-s.alpha)<.006);
  assert.equal(live.mark,s.mark);
}
const site={kind:'forest',x:300,id:'fall',level:0,fellAt:18};
const seed='forest-fall-save';
const original=art.profile(site,seed);
assert.deepEqual(art.profile({...site},seed),original);
const visualDirs=new Set();
for(let i=0;i<40;i++)visualDirs.add(art.profile({...site,id:i},seed).fallDirection);
assert.equal(visualDirs.size,2);
const sample=elapsed=>art.visible({elapsed,seed,sites:[site]},510,500);
// A trunk near the edge may drop into view even when its base is offscreen.
const first=sample(14);
assert.equal(first.length,7);
const middle=sample(15.2);
assert.deepEqual(middle,art.visible({elapsed:15.2,seed,sites:[JSON.parse(JSON.stringify(site))]},510,500));
assert(middle.find(p=>p.sprite.includes('trunk')).angle);
assert.equal(middle.find(p=>p.sprite.includes('stump')).angle,undefined);
assert.equal(sample(16.999).filter(p=>!p.leafFrame).length,7);
const fading=sample(17.5);
const body=fading.filter(p=>!p.leafFrame);
assert.equal(body.length,6);
assert(body.every(p=>p.alpha===.5));
assert.equal(sample(18).length,0);
assert.equal(art.parts({...site,fellAt:undefined},original,15).length,1);
for(const [side,observation] of Object.entries(source.leaves)){
  const visual={...original,fallDirection:side};
  const counts=observation.nativeCounts;
  assert.equal(counts[27],26);
  assert(counts[29]>=176 && counts[29]<=179);
  assert.equal(counts[120],0);
  for(const [f,sample] of Object.entries(observation.cameraChecks)){
    const p=art.parts(site,visual,14+(+f)/30).find(p=>p.leafFrame);
    assert(p && p.z===visual.z-1.7 && p.leafFrame[2]*p.leafFrame[3]>=sample.visiblePixels);
    assert.equal(p.alpha,undefined);
  }
}
console.log('通过经典版12棵实机倒树的两套动作、树冠滑移、标记、渐隐、独立落叶与读档表现。');
