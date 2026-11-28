'use strict';
const assert=require('node:assert/strict'),path=require('node:path');
const evidence=require('./original-tower-recruit.json');
const Game=require(require.main===module&&process.argv[2]?path.resolve(process.argv[2],'game.js'):'../game.js');
const posts=require('../tower-posts.js');
const U=40;
function scenario(name,level=0) {
  const g=new Game(name);g.skipTutorial();
  const s=g.state;
  s.people=[];s.kingdomSafe=true;
  const tower=g.site('tower',g.center+evidence.towerX*U,4,-1);
  tower.level=level;tower.maxLevel=4;s.sites=[g.camp,tower];
  return {g,s,tower};
}
assert.equal(evidence.kingdom.minFreeArchers,1);
assert.equal(evidence.askedFrame,evidence.assignedFrame);
assert.equal(evidence.arrivedFrame-evidence.assignedFrame,60);
assert.equal(evidence.availableBefore-evidence.availableAfter,1);
{
  const {g,s,tower}=scenario('native-west-day-five');
  const group=evidence.candidates.map(a=>g.person('archer',g.center+a.x*U,1));
  g.complete(tower);
  const expected=group[evidence.candidates.findIndex(a=>a.actor===evidence.actor)];
  assert.equal(expected.station,tower.id,'塔落成应立即选中实测距离最近的弓手');
  g.plan();assert.equal(group.filter(p=>p.station).length,1);
  assert.equal(posts.assigned(s,expected).x,g.center+evidence.slotX*U);
  assert.equal(posts.position(s,expected),null);
}
{
  const {g,s,tower}=scenario('last-free-archer',1);
  const first=g.person('archer',tower.x,1);
  g.plan();assert.equal(first.station,null);
  const later=g.person('archer',tower.x+100,-1);
  g.plan();assert.equal(first.station,null);assert.equal(later.station,null);
  g.nightfall();assert.equal(first.station,tower.id);assert.equal(later.station,null);
  const replacement=g.person('archer',tower.x+2,1);
  first.captured=true;g.plan();
  assert.equal(replacement.station,tower.id);assert.equal(first.station,null);
  assert.equal(later.station,null);
}
{
  const {g,s,tower}=scenario('individual-slots',3);
  const first=g.person('archer',tower.x-.1875*U,-1),second=g.person('archer',tower.x+.25*U,-1);
  const free=g.person('archer',tower.x+200,1),other=g.person('archer',tower.x+500,1);
  g.plan();assert.deepEqual(tower.guardPosts,[first.id,second.id]);
  first.role='citizen';s.people.reverse();g.plan();
  assert.deepEqual(tower.guardPosts,[free.id,second.id]);assert.equal(other.station,null);
  const loaded=Game.load(g.save());loaded.plan();
  const restored=loaded.state.sites.find(b=>b.id===tower.id);
  assert.deepEqual(restored.guardPosts,tower.guardPosts);
  const defender=loaded.state.people.find(p=>p.id===second.id);
  assert.equal(posts.assigned(loaded.state,defender).x,tower.x+.25*U);
}
console.log('新塔按实际站位距离征召、保留最后一名自由弓手、仅遇调度时补空岗、两岗各自读档通过。');
