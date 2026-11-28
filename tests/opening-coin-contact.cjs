const assert=require('node:assert/strict');
const native=require('./original-opening-coin-contact.json');
const field=require('../world-coins.js'),Game=require('../game.js');
const U=40,step=native.roadVelocity*native.fixedSeconds;
for(const rows of Object.values(native.runs)){
  assert.equal(rows.length,10);
  for(const [frame,coinX,caughtX,endX] of rows){
    const coin={x:coinX*U,y:.125*U};
    assert(field.reachesRider(coin,{x:caughtX*U,dir:1}),'原版拾取帧 '+frame);
    // The trace rounds each world coordinate to .001. When the preceding step
    // lies within .001 of contact, its rounded coordinates are inconclusive.
    if(coinX-caughtX+step>.466)
      assert(!field.reachesRider(coin,{x:(caughtX-step)*U,dir:1}));
    assert(endX-caughtX>=0 && endX-caughtX<step+.001);
  }
}
// Two physics steps in one frame. Native f1022 credits the first one and the
// rider is already one step farther east in the frame-end ledger.
const row=native.runs.field.find(r=>r[0]===1022);
const g=new Game('opening-coin-first-physical-step'),s=g.state,p=s.player;
g.skipTutorial();s.intro=null;s.coins=[];s.people=[];s.enemies=[];
const at=x=>g.center+x*U;
p.x=at(row[2]-step);p.dir=1;p.coins=0;p.moving=true;p.gait='walk';
p.rideMotion={target:2,velocity:native.roadVelocity,phase:.01};
const coin=g.coin(at(row[1]),0,0,false,.125*U,0);coin.opening=true;coin.fieldSettled=true;
const collect=g.collectFieldCoin;let caught=null;
g.collectFieldCoin=function(c,owner){caught=(owner.x-this.center)/U;collect.call(this,c,owner);};
g.step(1/30,{move:1});
assert.equal(p.coins,1);assert(Math.abs(caught-row[2])<.001);
assert(Math.abs((p.x-g.center)/U-row[3])<.001);
console.log('通过原机三局开场十枚金币的接触边界，以及第1022帧内的物理子步与帧末余额。');
