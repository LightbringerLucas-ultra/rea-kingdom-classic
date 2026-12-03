'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
const Game=require('../game.js');
const ctx=vm.createContext({Image:class {naturalWidth=512;set src(v){this.complete=!v.includes('dyes');}}});
for(const file of ['assets/actor-frames.js','sprites.js'])
  vm.runInContext(fs.readFileSync(require.resolve('../'+file),'utf8'),ctx);
const data=ctx.CLASSIC_ACTOR_FRAMES;
let key,frame;
data.clips=new Proxy(data.clips,{get(obj,k){key=k;return obj[k];}});
const canvas={save(){},restore(){},scale(){},translate(){},drawImage(img,x,y){
  frame=data.frames.findIndex(r=>r[0]===x && r[1]===y);
}};
function render(p,t){
  assert(ctx.localClassicActor(canvas,p.role,0,0,p,t));
  return key;
}
for(const alive of [true,false]){
  const g=new Game(731615947);g.skipTutorial();const s=g.state;
  s.time=.25;s.people=[];s.animals=[];s.enemies=[];s.coins=[];s.shots=[];
  const p=g.person('archer',g.center-100,-1);
  p.timer=1.3;
  assert.equal(render(p,s.elapsed),'archer_idle');
  const prey={kind:'rabbit',id:g.id(),hp:1,x:p.x+60};
  if(alive)s.animals.push(prey);
  p.aim={target:prey.id,remaining:.4,direction:1,left:2};
  let draws=0;
  while(p.aim){
    assert.equal(render(p,s.elapsed),'archer_shoot_prep');
    s.elapsed+=1/30;g.soldierTick(p,0,1/30);
    assert(++draws<=13);
  }
  assert.equal(s.shots.length,alive?1:0);
  const restored=Game.load(g.save()).state.people[0];
  for(const archer of [p,restored]){
    const seen=new Set();
    for(let f=0;f<=40;f++){
      assert.equal(render(archer,s.elapsed+f/30),'archer_shoot');
      seen.add(frame);
    }
    assert.equal(seen.size,3);
    assert.notEqual(render(archer,s.elapsed+41/30),'archer_shoot');
  }
}
const knight={role:'knight',action:'block',blockUntil:1};
assert.equal(Array.from({length:31},(_,f)=>render(knight,f/30)).filter(k=>k==='knight_block').length,15);
const worker={role:'builder',action:'push'},push=[];
for(let f=0;f<=122;f++){render(worker,f/30);push.push(frame);}
assert.equal(push[0],push[61]);assert.equal(push[61],push[122]);assert.notEqual(push[60],push[61]);
const g=new Game(731615947),trader=g.person('merchant',g.center);
g.followMerchant(trader,0);
const seen=new Set();
for(let f=0;f<=400;f++){
  const last=trader.mule.x;
  trader.returning=f>=200;trader.x+=trader.returning?-.64:.64;
  g.followMerchant(trader,1/30);
  assert(Math.abs(last-trader.mule.x)<1);
  assert(ctx.localClassicActor(canvas,'mule',0,0,trader.mule,f/30));
  seen.add(key);
}
assert.equal(seen.size,3);
console.log('Resident release, block, push and mule poses passed');
