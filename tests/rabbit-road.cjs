const assert=require('node:assert/strict');
const Game=require('../game.js');
const ref=require('./original-rabbit-road.json');
const unit=40;
let peakX=0, peakSpeed=0;
function beforeDraw(value) {
  const target=Math.round(value*4294967296)>>>0;
  return Math.imul((target-1013904223)>>>0,4276115653)>>>0;
}
for(const track of ref.runs) {
  const g=new Game('rabbit-ground-contact');g.skipTutorial();
  const s=g.state,start=g.center;
  s.sites=[g.camp];s.people=[];s.groves=[];s.fauna.grass=[];s.fauna.herds=[];s.fauna.nextScan=1e10;
  const rabbit={id:g.id(),kind:'rabbit',mode:'idle',timer:0,hp:1,x:start,home:start,goal:start,dir:1};
  s.animals=[rabbit];
  let loaded;
  for(let i=1;i<track.length;i++) {
    const [x,v,active,goal]=track[i];
    if(goal!==track[i-1][3]) {
      const draw=(goal-track[0][0]+5)/10;
      s.fauna.rng=beforeDraw(draw);
      if(loaded)loaded.state.fauna.rng=s.fauna.rng;
    }
    g.step(ref.dt);
    if(loaded) {
      loaded.step(ref.dt);
      assert.deepEqual(loaded.state.animals[0],rabbit);
    }
    const dx=Math.abs((rabbit.x-start)/unit+track[0][0]-x),dv=Math.abs(rabbit.hopVelocity-v);
    peakX=Math.max(peakX,dx);peakSpeed=Math.max(peakSpeed,dv);
    assert.equal(rabbit.mode==='hop',active,'步 '+(i+1));
    assert(dx<.001 && dv<.0007,'步 '+(i+1)+' x '+dx+' v '+dv);
    if(i===50 || i===230)loaded=Game.load(g.save());
  }
}
console.log('通过原版三只野兔的方向、速度、减速、歇脚与再次起步，含六次续档。',{peakX,peakSpeed});
