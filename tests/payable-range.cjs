const assert=require('node:assert/strict');
const Game=require('../game.js');
const g=new Game('colliders');
g.skipTutorial();
// Endpoints measured from the local BoxCollider2D width/offset at 40 px per world unit.
const bounds=[
  [{kind:'camp'},-40,40], [{kind:'bow'},-52.4,52.4],
  [{kind:'hammer'},-52.8,52.8], [{kind:'scythe'},-52.8,52.8],
  [{kind:'shield'},-20,20], [{kind:'forest'},-19.4,19.4],
  [{kind:'wall',level:0},-30,30], [{kind:'wall',level:1},-6.4,17.6],
  [{kind:'wall',level:2},-14,14], [{kind:'wall',level:0,wreckLevel:1},-8.4,22.8],
  [{kind:'tower',level:1},-30,30], [{kind:'tower',level:2},-17.2,17.2],
  [{kind:'farm'},-60,60], [{kind:'stoneShrine'},-40,40],
  [{kind:'teleporter',level:1},-48,48], [{kind:'standard'},-20,40],
  [{kind:'archerStatue'},-44.4,44.4], [{role:'merchant'},-20,20]
];
for(const [shape,left,right] of bounds){
  shape.x=100;
  for(const delta of [left,right])assert(g.inPaymentRange(shape,shape.x+delta));
  for(const delta of [left-.01,right+.01])assert(!g.inPaymentRange(shape,shape.x+delta));
}
const shops=g.state.sites.filter(b=>b.kind==='catapult');
assert.equal(shops.length,2);
for(const shop of shops)assert.equal(shop.x,g.center+(-11.5+shop.side*1.2)*40);
console.log('通过：18组设施付款边界、左右投石车在同一座工坊购买。');
