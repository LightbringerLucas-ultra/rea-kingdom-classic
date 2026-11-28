const assert=require('node:assert/strict');
const Game=require('../game.js'),original=require('./original-arrow-surfaces.json');
const U=40,dt=original.fixedStep,rad=Math.PI/180;
const close=(a,b,limit,label)=>assert.ok(Math.abs(a-b)<=limit,`${label} expected ${b}, got ${a}`);

function setup(lane) {
  const game=new Game('native-arrow-road'),s=game.state,x=game.center;
  game.skipTutorial();s.sites=[game.camp];s.people=[];s.animals=[];s.enemies=[];s.shots=[];
  const [ ,y,vx,vy]=lane.start;
  let target;
  if(lane.structure){
    const [kind,dx,dy]=lane.structure;
    target={id:game.id(),kind,x:x+dx*U,y:(y+dy)*U,side:1,level:kind==='wall'?4:1,hp:lane.targetHp,maxHp:10,initialHitPoints:10};
    s.sites.push(target);
  }else if(lane.bunny){
    const [dx,dy]=lane.bunny;
    target={id:game.id(),kind:'rabbit',x:x+dx*U,y:(original.roadTop+dy-original.standingY)*U,hp:lane.targetHp};
    s.animals.push(target);
  }
  game.launch(x,(y-original.standingY)*U,{id:-2,x:x+2*U},'arrow',1,-1,true);
  const shot=s.shots[0];
  Object.assign(shot,{vx:vx*U,vy:vy*U,gravityScale:lane.gravityScale});
  let rolls=0;
  game.random=()=>{
    rolls++;
    if(target?.kind==='portal'){
      // Recover the independent Unity draw from the observed angular impulse.
      // Unity uses m*Range(-.05,.05); I/m=(width²+height²)/12.
      const inertiaRatio=(.15**2+.0625**2)/12;
      const draw=.5+lane.samples[0][6]*rad*inertiaRatio/.1;
      assert.ok(draw>=0 && draw<1);return draw;
    }
    return lane.first?.frozen ? .75 : .25;
  };
  return {game,s,x,shot,target,rolls:()=>rolls};
}
for(const [name,lane] of Object.entries(original.cases)){
  const {game,s,x,shot,target,rolls}=setup(lane);
  let first=null,inactive=null,witness=null;
  for(let n=1;n<=135;n++){
    if(first!==null && n===first+5){
      witness={id:game.id(),kind:'greed',x:shot.x,y:shot.y-.3*U,hp:10};
      s.enemies.push(witness);
    }
    game.shotTick(dt);
    if(first===null && shot.spent){
      assert.ok(lane.first,name+' unexpected impact');
      first=n;
      const firstId=lane.first.tag==='Ground'?[]:[target.id];
      assert.deepEqual(shot.hitIds,firstId,name+' first collision');
      assert.equal(!shot.hardFlight,lane.first.frozen,name+' active physics at impact');
    }
    if(inactive===null && !s.shots.includes(shot))inactive=n;
    const sample=lane.samples.find(a=>a[0]===n);
    if(sample){
      const measured=[(shot.x-x)/U,shot.y/U+original.standingY,shot.vx/U,shot.vy/U];
      measured.forEach((v,i)=>close(v,sample[i+1],.00045,name+' step '+n+' component '+i));
      close(Math.sin(shot.impactAngle),Math.sin(sample[5]*rad),.0005,name+' orientation at step '+n);
      close(shot.spin||0,sample[6]*rad,.0004,name+' spin at step '+n);
    }
  }
  assert.equal(first,lane.first?.step??null,name+' first step');
  assert.equal(inactive,lane.inactiveStep,name+' inactive step');
  assert.equal(target?.hp??null,lane.finalHp,name+' original target HP');
  assert.equal(witness?.hp??10,lane.witnessHp,name+' second target HP');
  assert.equal(rolls(),lane.structure && (lane.targetHp===10)?1:0,name+' independent collision draws');
}
const bouncing=setup(original.cases.stone1);
for(let n=0;n<14;n++)bouncing.game.shotTick(dt);
assert.ok(bouncing.shot.hardFlight);
const resumed=Game.load(bouncing.game.save());
for(let n=0;n<40;n++){
  bouncing.game.shotTick(dt);resumed.shotTick(dt);
  const shot=resumed.state.shots[0];
  for(const key of ['x','y','vx','vy','spin','linger'])close(shot[key],bouncing.shot[key],.0001,'resumed '+key);
}
// Shooting a partially repaired, blessed wall uses the ordinary level-four
// threshold of 120 HP (300 * .4), independently of the 540 HP blessing cap.
const blessed=setup(original.cases.stone1);
delete blessed.target.initialHitPoints;
Object.assign(blessed.target,{hp:120,maxHp:540});
for(let n=0;n<6;n++)blessed.game.shotTick(dt);
assert.equal(blessed.rolls(),1);
assert.ok(blessed.shot.hardFlight);
console.log('通过二十二条原版道路、贴地兔、石墙与传送门箭路的接触顺序、速度、转角、血量和回池时刻，以及弹回途中读档。');
