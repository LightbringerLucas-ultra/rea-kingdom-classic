const fs=require('node:fs'),path=require('node:path'),crypto=require('node:crypto'),assert=require('node:assert/strict');
const dir=path.resolve(process.argv[2]||path.join(__dirname,'..'));
const Game=require(path.join(dir,'game.js')),art=require(path.join(dir,'forest.js'));
const cases=require('./original-generated-tree-art.json');
let count=0;
for(const c of cases){
  const game=new Game(c.seed),save=game.save(),restored=Game.load(save);
  function inspect(g){
    const digest=crypto.createHash('sha256');
    const trees=g.state.sites.filter(s=>s.kind==='forest').sort((a,b)=>a.x-b.x);
    assert.equal(trees.length,c.trees);let moss=0;
    for(const tree of trees){
      const compact=tree.classicTreeAppearance,visual=art.profile(tree,g.state.seed);assert(compact);
      const legacy={...tree};delete legacy.classicTreeAppearance;
      assert.equal(visual.fallDirection,art.profile(legacy,g.state.seed).fallDirection);
      const layers=art.parts(tree,visual,g.state.elapsed).map(p=>[p.sprite,p.direction,p.back,p.z]);
      const nativeX=Math.fround(tree.x/40+c.origin);
      digest.update(JSON.stringify([nativeX,visual.variant,visual.direction,visual.z,visual.moss,layers])+'\n');
      moss+=Number(visual.moss);
    }
    assert.equal(moss,c.visibleMoss);
    assert.equal(digest.digest('hex'),c.digest,'seed '+c.seed);
  }
  inspect(game);inspect(restored);
  const old=JSON.parse(save);
  const sites=old.sites||old.state?.sites;
  for(const s of sites)delete s.classicTreeAppearance;
  const loadedOld=Game.load(JSON.stringify(old)),site=loadedOld.state.sites.find(s=>s.kind==='forest');
  assert.equal(site.classicTreeAppearance,undefined);
  assert([1,2,3,4].includes(art.profile(site,loadedOld.state.seed).variant));
  count+=c.trees;
}
console.log('Generated tree rendering matched '+count+' native trees across '+cases.length+' ordinary new games and restored saves.');
