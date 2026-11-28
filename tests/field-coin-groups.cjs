const assert=require('node:assert/strict');
const field=require('../world-coins.js');
const ref=require('./original-field-coin-groups.json');
const U=40;
const coins=ref.trackIds.map((track,i)=>{
  const [,y,vx,vy]=ref.tracks[track][0];
  return {x:ref.relativeX[i]*U,y:y*U,vx:vx*U,vy:vy*U};
});
assert(ref.selfCollisionIgnored.pickupTriggerLayer12 && ref.selfCollisionIgnored.solidLayer17);
let maxPosition=0,maxVelocity=0;
let step=0;
for(const [frame,through] of ref.steps.entries()){
  while(step<through){for(const coin of coins)field.advance(coin,ref.fixedSeconds);step++;}
  for(const [i,c] of coins.entries()){
    const [dx,y,vx,vy]=ref.tracks[ref.trackIds[i]][frame];
    maxPosition=Math.max(maxPosition,Math.abs(c.x/U-ref.relativeX[i]-dx),Math.abs(c.y/U-y));
    maxVelocity=Math.max(maxVelocity,Math.abs(c.vx/U-vx),Math.abs(c.vy/U-vy));
  }
}
assert.equal(step,600);
assert(coins.every(c=>c.fieldSettled));
assert(maxPosition<.001,'field-coin position error '+maxPosition);
assert(maxVelocity<.001,'field-coin velocity error '+maxVelocity);
console.log('通过：同位、垂直落币和相向交叉，原版11枚金币共600个物理步。',{maxPosition,maxVelocity});
