const assert=require('node:assert/strict');
const Game=require('../game.js');
const original=require('./original-rider-motion.json');
const dt=1/original.sampleRate;
let peakX=0,peakV=0;
for(const trace of original.cases){
  const g=new Game('mount-motion'),s=g.state,p=s.player;
  const frames=trace.frames;
  g.skipTutorial();p.steed=trace.mount;p.dir=1;const base=p.x;
  assert.equal(trace.horse,trace.mount==='fast'?'Horse Fast(Clone)':'Horse Regular(Clone)');
  const surface={Normal:'bare',Grass:'grass',Forest:'forest'};
  let terrain=surface[frames[0][7]];
  g.groundAt=()=>terrain;
  p.gait=frames[0][6].toLowerCase();p.wellFed=48;
  // The render samples begin at different points in the native 50 Hz clock.
  const phases=Array.from({length:6},(_,i)=>i/300);
  const phase=phases.find(v=>frames.slice(0,6).every((r,i)=>Math.floor((v+i*dt+1e-8)/.02)===r[2]));
  assert.notEqual(phase,undefined);
  p.rideMotion={velocity:0,target:0,phase};
  for(let i=1;i<frames.length;i++){
    const prev=frames[i-1],now=frames[i];
    terrain=surface[now[7]];
    g.step(dt,{move:prev[0],run:!!prev[1]});
    const dx=Math.abs((p.x-base)/40-now[3]/100000),dv=Math.abs(p.rideMotion.velocity-now[4]/100000);
    peakX=Math.max(peakX,dx);peakV=Math.max(peakV,dv);
    assert(dx<.00015,`${trace.horse} ${trace.terrain} frame ${i} position ${dx}`);
    assert(dv<.00002,`${trace.horse} ${trace.terrain} frame ${i} velocity ${dv}`);
    assert(Math.abs(p.rideMotion.target-now[5]/100000)<.00002,`frame ${i}, target`);
    if(i===167){
      const resumed=Game.load(g.save());resumed.groundAt=g.groundAt;
      resumed.step(dt,{move:now[0],run:!!now[1]});
      assert(Number.isFinite(resumed.state.player.rideMotion.velocity));
      g.step(dt,{move:now[0],run:!!now[1]});
      assert.deepEqual(resumed.state.player.rideMotion,p.rideMotion);
      assert.equal(resumed.state.player.x,p.x);
      i++;
    }
  }
}
console.log('通过原版普通马与快马，含草地、平地、林地及疾驰往返、反向、刹停与滑动读档。',{peakX,peakV});
