const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),vm=require('node:vm');
const Game=require('../game.js'),reference=require('./original-stun-poses.json');
const root=path.resolve(__dirname,'..');
function renderer(){
  const sandbox=vm.createContext({Image:class{naturalWidth=512;set src(v){this.complete=!v.includes("actor-dyes");}}});
  vm.runInContext(fs.readFileSync(path.join(root,'assets/actor-frames.js'),'utf8'),sandbox);
  const data=sandbox.CLASSIC_ACTOR_FRAMES,clips=data.clips;
  let clip,frame,height;
  data.clips=new Proxy(clips,{get(obj,key){clip=key;return obj[key];}});
  vm.runInContext(fs.readFileSync(path.join(root,'sprites.js'),'utf8'),sandbox);
  const ids=new Map(data.frames.map((f,i)=>[f.slice(0,4).join(','),i]));
  const ctx={save(){},restore(){},scale(){},translate(x,y){height=-y;},
    drawImage(image,x,y,w,h){frame=ids.get([x,y,w,h].join(','));}};
  return {clips,draw(p,t){frame=undefined;height=0;clip='';
    assert(sandbox.localClassicActor(ctx,'citizen',0,0,p,t,false));
    return {clip:clip.slice(8),frame,height:height/40};}};
}
const metrics=[];
for(const run of reference.runs){
  const continuous=renderer(),original={},actual={};let maxY=0,maxPixelFrame=0;
  for(const [index,name,sprite,lift,remaining] of run.rows){
    const actor=Object.freeze({role:'citizen',stunned:true,stunDuration:run.duration,invulnerable:remaining});
    const t=index/reference.rate,observed=continuous.draw(actor,t);
    const source=sprite.startsWith('getup')?continuous.clips.peasant_getup.keys[Number(sprite.at(-1))][1]:
      sprite.startsWith('idle')?continuous.clips.peasant_idle.keys[0][1]:continuous.clips.peasant_stunned.keys[0][1];
    const expectedKey=name+'@'+source,shownKey=observed.clip+'@'+observed.frame;
    if(!Object.hasOwn(original,expectedKey))original[expectedKey]=index;
    if(!Object.hasOwn(actual,shownKey))actual[shownKey]=index;
    if(name==='idle' && index>0)original.wait??=index;
    if(observed.clip==='idle' && index>2)actual.wait??=index;
    maxY=Math.max(maxY,Math.abs(lift-observed.height)*32);
    if(index%13===0)assert.deepEqual(renderer().draw(JSON.parse(JSON.stringify(actor)),t+60),observed,'offscreen/render restart');
  }
  const errors={};
  for(const key of Object.keys(original)){
    assert(Object.hasOwn(actual,key),'missing '+key);errors[key]=actual[key]-original[key];
    maxPixelFrame=Math.max(maxPixelFrame,Math.abs(errors[key]));
  }
  assert(maxPixelFrame<=3,JSON.stringify(errors));assert(maxY<=3.6,'vertical delta '+maxY);
  assert.equal(errors['getup@410'],0);assert.equal(errors.wait,0);
  metrics.push({duration:run.duration,rows:run.rows.length,transitionFrames:errors,maxVerticalPixels:+maxY.toFixed(3)});
}
// Public 60 Hz frame input also exercises the game's fixed simulation clock.
for(const [trial,run] of reference.runs.entries()){
  const g=new Game('stun-frame-compare');g.skipTutorial();
  const state=g.state;state.people=[];state.enemies=[];state.coins=[];state.tools=[];state.animals=[];state.waves=[];state.sites=[g.camp];
  const actor=g.person('archer',g.center+800,1);actor.held=0;
  state.enemies=[{id:g.id(),kind:'greed',x:actor.x,y:0,home:state.width-100,side:1,dir:-1,hp:1,maxHp:1,cooldown:0}];
  // Only the measured protection draw is supplied here. The normal hit handler starts the animation.
  const random=g.random;let draws=0;
  g.random=()=>++draws===1?(run.duration-1.5)/1.5:random.call(g);
  // Reconstruct the original impulse from the first measured upward movement.
  const firstHeight=run.rows[0][3],nextHeight=run.rows.find(row=>row[3]>firstHeight)[3];
  const speed=(nextHeight-firstHeight)/.02*1.02+.3,impact=g.impactRandom;
  g.impactRandom=()=>speed*Math.SQRT2-4.5;
  g.enemyTick(1/30);g.random=random;g.impactRandom=impact;
  assert.equal(actor.stunDuration,run.duration);
  state.enemies=[];state.tools=[];
  const draw=renderer(),first={},native={};let yError=0,afterGetup=false;
  for(const [index,clip,sprite,y] of run.rows){
    if(index)g.step(1/reference.rate,{});
    const seen=draw.draw(actor,state.elapsed);
    if(clip==='idle' && index>0)native.wait??=index;
    if(seen.clip==='getup')afterGetup=true;
    if(afterGetup && seen.clip==='idle')first.wait??=index;
    if(Object.hasOwn(first,'wait'))assert.equal(seen.clip,'idle','getup played twice');
    first[seen.clip]??=index;native[clip]??=index;
    yError=Math.max(yError,Math.abs(y-seen.height)*32);
  }
  const errors=Object.fromEntries(['stunned','ground','getup','wait'].map(k=>[k,first[k]-native[k]]));
  assert(Math.abs(errors.ground)<=3,JSON.stringify(errors));
  for(const phase of ['stunned','getup','wait'])assert(Math.abs(errors[phase])<=1,JSON.stringify(errors));
  assert(yError<=5,yError);
  metrics[trial].gameClock={transitionFrames:errors,maxVerticalPixels:+yError.toFixed(3)};
}
// Normal damage changes the archer into a citizen. Loading midair must keep the pose clock.
const game=new Game('stun-visual-clock');game.skipTutorial();
const s=game.state;s.people=[];s.enemies=[];s.coins=[];s.tools=[];s.animals=[];s.waves=[];s.sites=[game.camp];
const victim=game.person('archer',game.center+800,1);victim.held=0;
s.enemies=[{id:game.id(),kind:'greed',x:victim.x,y:0,home:s.width-100,side:1,dir:-1,hp:1,maxHp:1,cooldown:0}];
game.enemyTick(1/30);s.enemies=[];s.tools=[];
assert(victim.stunned);assert.equal(victim.stunDuration,victim.invulnerable);
const snapshots=[];
for(let i=0;i<95 && victim.stunned;i++){
  if(i%5===0){
    const raw=game.save(),loaded=Game.load(raw),p=loaded.state.people.find(p=>p.id===victim.id);
    const fresh=renderer();const before=fresh.draw(victim,s.elapsed);
    assert.deepEqual(renderer().draw(p,loaded.state.elapsed),before);
    assert.equal(loaded.state.rng,s.rng);snapshots.push(before.clip);
  }
  game.step(1/30,{});
}
assert(!victim.stunned);for(const clip of ['stunned','ground','getup','idle'])assert(snapshots.includes(clip));
const older={role:'citizen',stunned:true,invulnerable:1.25};
assert.equal(renderer().draw(older,100).clip,'ground');
const expected=renderer().draw({...older,invulnerable:.1},100);assert.equal(expected.clip,'idle');
console.log('通过居民受击、落地、单次起身、等候解锁、离屏及真实读档。',JSON.stringify(metrics));
