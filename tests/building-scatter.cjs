const assert=require('node:assert/strict');
const Game=require('../game.js'),world=require('../world.js'),fixture=require('./original-building-scatter.json');
const kinds={Wall0:'wall',Farmhouse0:'farm',Tower0:'tower'};
for(const t of fixture.placementTrials){
  const [first,second]=t.pair.split(',').map(v=>kinds[v]);
  assert.deepEqual([true,world.structureAllowed(second,500*40,[{kind:first,x:500*40,level:0}],0)],t.placements);
}
for(const [side,offset,allowed] of fixture.relativeToTower){
  const at=1600*side*40;
  assert.equal(world.structureAllowed('wall',at+offset*side*40,[{kind:'tower',x:at,level:0}],0),allowed);
}
assert(!fixture.failedCandidate.success);assert.equal(fixture.failedCandidate.expectedNext,fixture.failedCandidate.observedNext);
const native=fixture.originalMapBuildings,c=fixture.campX;
const g=new Game('building-scatter-stations'),s=g.state;
for(const [tag,kind,anchors] of [['Tower','tower',[-15.5,-7,7,14]],['WallFoundation','wall',[-17,-8.5,8.5,15.5]],['Farmhouse','farm',[26]]]){
  for(const offset of anchors){
    assert(native.some(p=>p[1]===tag && p[2]-c===offset));
    assert(s.sites.some(q=>q.kind===kind && q.x===g.center+offset*40));
  }
}
for(const [name,tag,x,left,right] of native){
  const expected=tag==='WallFoundation'?(x>c?[-.75,1.95]:[-1.95,.75]):tag==='Tower'?[-.75,.75]:[-2,2];
  assert(Math.abs(left-x-expected[0])+Math.abs(right-x-expected[1])<1e-4,name);
}
console.log('通过原图四座塔、四段墙和农舍，九种同位交叉，东西两侧14个边界及越界随机取样。');
