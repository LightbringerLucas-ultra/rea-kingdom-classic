const assert=require('node:assert/strict');
const Game=require('../game.js'),native=require('./original-dropped-bows.json');
const U=40,dt=native.fixedStep;
function hit(c,start) {
  const g=new Game('dropped-bow-stun');g.skipTutorial();
  const s=g.state,x=g.center+800;
  s.people=[];s.coins=[];s.tools=[];s.enemies=[];s.animals=[];s.waves=[];s.sites=[g.camp];s.player.x=g.center;
  const p=g.person('archer',x,1);p.dir=c.face;p.held=0;
  s.enemies=[{id:g.id(),kind:'greed',x,y:0,side:1,home:s.width-100,hp:1,maxHp:1,dir:c.direction,cooldown:0}];
  // The reference supplied the timeout and both independent launch impulses.
  const random=g.random,impact=g.impactRandom;
  const draws=[(Math.abs(start[3])*Math.SQRT2-2)/2,Math.abs(c.impulseX)*Math.SQRT2-4.5];
  g.impactRandom=()=>draws.shift();
  g.random=()=>(c.timeout-1.5)/1.5;
  g.enemyTick(1/30);
  g.random=random;g.impactRandom=impact;s.enemies=[];
  const b=s.tools[0];
  assert.equal(p.role,'citizen');assert.equal(b.kind,'bow');assert.equal(draws.length,0);
  assert(Math.abs((b.x-x)/U-start[1])<1e-5);
  assert(Math.abs(b.flight.vx-start[3])<1e-6 && Math.abs(b.flight.vy-Math.abs(start[3]))<1e-6);
  // The freshly spawned native victims stand slightly below the resting height.
  assert(Math.abs(b.y/U+.875-start[2])<.009);
  b.y=b.flight.y=(start[2]-.875)*U;
  return {g,s,x,p,b};
}
const errors={x:0,y:0,angle:0},intervals=[];
function compareFrames(c,start) {
  const {g,p}=hit(c,start);
  let wake,receipt;
  for(let i=1;i<330;i++){
    g.step(1/native.rate,{});
    if(wake==null && !p.stunned)wake=i;
    if(p.role==='archer'){receipt=i;break;}
  }
  assert(receipt && wake);
  const observed=c.receipt-c.wake,study=receipt-wake;
  assert(Math.abs(observed-study)<=1,JSON.stringify([observed,study]));
  intervals.push([observed,study]);
}
for(const c of native.cases){
  const {g,x,b}=hit(c,c.tools[0]);
  let n=0;
  for(const [tick,dx,y,vx,vy,angle] of c.tools){
    while(n<tick){g.advanceLooseBows(dt);n++;}
    errors.x=Math.max(errors.x,Math.abs((b.x-x)/U-dx));
    errors.y=Math.max(errors.y,Math.abs(b.y/U+.875-y));
    errors.angle=Math.max(errors.angle,Math.abs(b.angle*180/Math.PI-angle));
  }
  compareFrames(c,c.tools[0]);
}
assert(errors.x<.00004 && errors.y<.0004 && errors.angle<.01,JSON.stringify(errors));
let oldX=0;
for(const c of native.earlier){
  // These three earlier traces only logged the bow's x. The speed was derived
  // from the first physical step. All later observations are out of sample.
  const start=[0,c.bowX[0][1],c.y+.3,c.inferredVX,Math.abs(c.inferredVX),0,0];
  const {g,x,b}=hit(c,start);
  let n=0;
  for(const [tick,dx] of c.bowX){
    while(n<tick){g.advanceLooseBows(dt);n++;}
    if(tick>1)oldX=Math.max(oldX,Math.abs((b.x-x)/U-dx));
  }
  compareFrames(c,start);
}
assert(oldX<.00008);
const example=native.cases[2];
for(const pause of [1,12,32,59,110,150]){
  const {g}=hit(example,example.tools[0]);
  for(let i=0;i<pause;i++)g.step(1/60,{});
  const resumed=Game.load(g.save());
  for(let i=0;i<95;i++){g.step(1/60,{});resumed.step(1/60,{});}
  assert.deepEqual(JSON.parse(g.save()),JSON.parse(resumed.save()));
}
console.log('通过六次弓的飞行、转角、九次自然接触拾取及六段空中和落地续档。',JSON.stringify({errors,oldX,intervals}));
