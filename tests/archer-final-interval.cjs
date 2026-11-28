const assert=require('node:assert/strict');
const Game=require('../game.js');
const native=require('./original-archer-final-interval.json');
const dt=1/native.rate,U=40;
const sample=frame=>native.samples.find(r=>r[0]===frame);
const first=sample(native.start),last=sample(native.released),moving=sample(native.firstMove);
assert.equal(last[7],0);assert.equal(last[2],0);assert.equal(last[6],.3);
assert.equal(moving[4],moving[5]);assert(moving[2]<-1.45);

// Controlled playback isolates the recorded mover and the shoot coroutine.
// The original game's free-play sample supplies the start and release frames.
const g=new Game('volley-last-interval'),s=g.state;
g.skipTutorial();g.camp.level=1;
s.people=[];s.coins=[];s.enemies=[];s.animals=[];s.sites=[g.camp];
s.kingdomSafe=true;s.time=.3;s.phase='day';
const world=x=>g.center+x*U;
const a=g.person('archer',world(first[1]),-1),c=g.coin(world(first[5]),0,0,false,0,0);
a.timer=0;a.vx=first[2]*U;a.goal=world(first[4]);
a.coinId=c.id;a.coinFollow=c.poolSlot;
const prey={kind:'rabbit',id:g.id(),x:world(2.096),hp:1};
s.animals=[prey];a.wildlifeScan={last:s.elapsed,members:[prey.id]};
g.soldierTick(a,0,dt);assert.equal(a.aim.target,prey.id);
const copies=[g],shots=[];
for(let f=native.start+1;f<=native.firstMove;f++){
  for(const game of copies){
    const state=game.state,p=state.people[0],coin=state.coins.find(coin=>coin.id===c.id);
    if(f===4002)coin.x=world(-8.349);
    if(f===4015)coin.x=world(-9.4);
    state.elapsed+=dt;p.timer-=dt;
    const before=state.shots.length,dist=game.marchPerson(p,dt);
    game.soldierTick(p,dist,dt);
    if(game===g && state.shots.length>before)shots.push(f);
    if(f>4015 && f<native.released){
      assert(p.aim||p.volley,`第${f}帧仍应保持射击暂停`);
      assert.equal(p.vx,0);assert.equal(p.goal,world(first[4]));
    }
    if(f===native.released){
      assert(!p.aim&&!p.volley);assert.equal(p.timer,last[6]);assert.equal(p.vx,0);
    }
    if(f===native.firstMove){
      assert.equal(p.goal,world(moving[4]));assert(Math.abs(p.vx/U-moving[2])<.001);
    }
  }
  if(f===4075){
    assert.equal(a.volley?.left,0);assert(a.timer>.3);
    copies.push(Game.load(g.save()));
  }
}
assert.equal(shots.length,2);
assert.equal(native.released-shots[1],39,'最后一箭至恢复移动经过39帧，即1.3秒');
console.log('通过原机普通局弓手第4093帧解开射后停留、第4094帧继续追币，以及最后一箭后的中途读档。');
