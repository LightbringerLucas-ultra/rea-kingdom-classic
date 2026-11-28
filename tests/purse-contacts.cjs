const assert=require('node:assert/strict');
const Game=require('../game.js');
const reference=require('./original-purse-contacts.json');
const comparisons=[];
for(const sample of reference.cases){
  const g=new Game('single-native-contact'),s=g.state;
  // The original observer supplied only the initial horizontal position and
  // angle. Gravity, the collision and the rebound then ran in both games.
  const [entryX,,rotation]=sample.frames[0],degrees=(Math.round(rotation)+540)%360-180;
  const random=g.random;
  g.random=()=>(Math.round((entryX/.4+.5)*0x1000000)*256+Math.ceil((degrees+30)*256/60))/0x100000000;
  s.player.coins=1;g.updatePurse(0);g.random=random;
  let before=0,firstDistance,firstAngle,total=0;
  for(let f=0;f<sample.frames.length;f++){
    if(f)g.step(1/reference.rate,{});
    assert.equal(s.purse.stack.length,1);
    const chip=s.purse.stack[0],[x,y,angle]=sample.frames[f];
    const distance=Math.hypot(chip.x-x,chip.y-y);
    const delta=Math.abs(((chip.angle*180/Math.PI-angle+180)%360+360)%360-180);
    if(f<=sample.firstContact)before=Math.max(before,distance);
    if(f===sample.firstContact+1){firstDistance=distance;firstAngle=delta;}
    total+=distance**2;
  }
  const rms=Math.sqrt(total/sample.frames.length);
  assert(before<.000013);assert(firstDistance<.000015 && firstAngle<.005);
  assert(rms<.0045);
  comparisons.push({x:entryX,firstDistance,firstAngle,rms});
}
console.log('通过原机单枚袋币的斜壁和袋底双面接触与回弹轨迹，每例 85 帧。',JSON.stringify(comparisons));
