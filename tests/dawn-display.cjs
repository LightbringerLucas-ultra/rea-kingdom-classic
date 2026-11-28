const assert=require('node:assert/strict');
const Game=require('../game.js');
const {opacity}=require('../dawn-display.js');
const g=new Game('original-route-8201'),s=g.state;
const frame=1/30;
function step(input={}){g.step(frame,input);assert.equal(s.status,'playing');}
assert.equal(opacity(s),0);
// Sample the transition itself. The original day-number object is triggered
// by dawn and has no dependency on the rider's wallet or the first night's battle.
g.skipTutorial();s.intro.clockStarted=true;s.kingdomSafe=true;
s.time=1-.5*frame/s.dayLength;
assert.equal(opacity(s),0);step();
assert.equal(s.day,2);
for(let i=0;i<5;i++)step();
assert(opacity(s)>.5 && opacity(s)<.75);
for(let i=0;i<12;i++)step();
assert.equal(opacity(s),1);
while(s.time*s.dayLength<10.45)step();
assert(Math.abs(opacity(s)-.54)<.05);
while(s.time*s.dayLength<11.05)step();
assert.equal(opacity(s),0);

const unsafe=new Game('contested-dawn');unsafe.skipTutorial();
unsafe.state.intro.clockStarted=true;unsafe.state.day=6;
unsafe.state.time=1-.5*frame/unsafe.state.dayLength;
unsafe.state.kingdomSafe=false;
unsafe.state.enemies.push({id:unsafe.id(),kind:'floater',x:unsafe.center+2400,home:unsafe.center+3200,side:1,
  dir:-1,y:80,hp:10,maxHp:10,cooldown:1,retaliation:true,action:'walk',loot:'',flee:false});
for(let i=0;i<14;i++)unsafe.step(frame);
assert.equal(unsafe.state.day,7);assert.equal(unsafe.state.kingdomSafe,false);assert.equal(opacity(unsafe.state),1);
for(let i=0;i<345;i++)unsafe.step(frame);
assert.equal(opacity(unsafe.state),0);
unsafe.state.enemies.length=0;unsafe.checkRaidOutcome(true);
assert.equal(unsafe.state.kingdomSafe,true);assert.equal(opacity(unsafe.state),0);
console.log('通过开场、首日天亮、普通次日、渐显渐隐、未解除夜袭与延迟安全后的天数显示。');
