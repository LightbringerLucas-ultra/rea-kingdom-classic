const assert=require('node:assert/strict');
const Game=require('../game.js'),world=require('../world.js'),art=require('../forest.js');
const reference=require('./original-forest.json');
for(const run of reference.samples){
  assert(run.allCloned && run.allRootX.length===run.allTrees);
  const separations=run.allRootX.slice(1).map((x,i)=>x-run.allRootX[i]);
  assert(Math.min(...separations)>=.18-1e-4 && Math.min(...separations)<.25);
  assert.equal(run.repeatPixelsChanged+run.restoredPixelsChanged,0);
  assert(run.withoutTreePixelsChanged>8000);
  for(const t of run.observedNearTrees){
    const stump=t.parts[0], q={x:t.xyz[0],level:1};
    const appearance={variant:+stump.sprite.slice(-2),direction:stump.flip?1:-1,z:t.xyz[2],back:t.xyz[2]>1};
    const parts=art.parts(q,appearance);
    const live=t.parts.filter(p=>p.enabled);
    assert.equal(parts.length,live.length);
    for(const [i,p] of parts.entries()){
      const n=live[i];assert.equal(p.sprite,n.sprite);
      assert(Math.abs(p.z-n.xyz[2])<1e-6);assert.equal(p.direction,t.scale[0]*(n.flip?-1:1));
      assert.deepEqual(n.color.slice(0,3).map(v=>Math.round(v*255)),p.back?[172,172,185]:[255,255,255]);
    }
    assert.equal(art.parts({...q,level:0},appearance).length,1);
    assert.equal(art.parts({...q,cleared:true},appearance).length,0);
    assert.equal(art.parts({...q,build:1},appearance).find(p=>p.sprite==='trees_mark_01').direction,-1);
  }
}
const source=reference.nativeGroves;
const nativeItems=source.items.map(([left,right,isTree])=>({left,right,tree:isTree?{x:(left+right)/2}:null}));
const groups=world.forestGroups(nativeItems).filter(g=>g.trees.length);
assert.equal(groups.length,6);
const g=new Game('original-forest-density'),s=g.state;
const originalSave=g.save();
const testTree=s.sites.find(t=>t.kind==='forest'),profile=art.profile(testTree,s.seed);
assert.deepEqual(profile,art.profile({...testTree},s.seed));
assert.equal(g.save(),originalSave);
assert.deepEqual(Game.load(originalSave).state.sites.filter(t=>t.kind==='forest'),s.sites.filter(t=>t.kind==='forest'));
const trees=s.sites.filter(q=>q.kind==='forest');
const steps=trees.slice(1).map((q,i)=>(q.x-trees[i].x)/40);
assert(Math.min(...steps)>=.18-1e-6 && steps.some(x=>x<1));
assert(s.groves.some(r=>(r.right-r.left)/40>40));
// Substitute measured ForestItems in their native six groups, then exercise
// the independent game's normal offer predicate for every observed tree.
g.skipTutorial();g.camp.level=1;
s.groves=groups.map((r,index)=>({key:index+1,left:(r.left+300)*40,right:(r.right+300)*40}));
for(const [x,left,right,distance,canPay] of source.checks){
  const index=groups.findIndex(r=>r.trees.some(t=>Math.abs(t.x-x)<.001));
  assert(index>=0);const r=groups[index];
  assert(Math.abs(r.left-left)+Math.abs(r.right-right)<.001);
  assert(Math.abs(Math.min(x-left,right-x)-6-distance)<.001);
  assert.equal(!!g.offer({kind:'forest',level:1,grove:index+1,x:(x+300)*40}),canPay);
}
assert.equal(source.checks.filter(p=>p[4]).length,32);
console.log('通过三局逐株图层、原机107棵树的六处林区及32棵可标树、稠密根距与旧档。');
