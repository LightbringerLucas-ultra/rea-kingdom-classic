const assert=require('node:assert/strict');
const Game=require('../game.js');
const evidence=require('./original-archer-lost-quarry.json'),dt=1/evidence.rate;
for(const sample of evidence.samples){
  for(const neighbour of [false,true]){
    const g=new Game('lost-quarry'),s=g.state;
    g.skipTutorial();g.camp.level=1;
    s.time=.25;s.people=[];s.enemies=[];s.animals=[];s.coins=[];
    const x=n=>s.campX+(n+4)*40;
    const p=g.person('archer',x(sample.hunterX),-1);
    const target={kind:'rabbit',id:g.id(),x:x(sample.preyX),hp:1};
    s.animals.push(target);
    // The sample begins when the first arrow is already in flight.
    p.volley={target:target.id,left:1};p.timer=1.3;
    if(neighbour)s.animals.push({kind:'rabbit',id:g.id(),x:p.x+60,hp:1});
    let games=[g];
    for(let f=sample.shot+1;f<=sample.end+10;f++){
      for(const game of games){
        const state=game.state,archer=state.people[0];
        if(f===sample.impact)state.animals=state.animals.filter(a=>a.id!==target.id);
        state.elapsed+=dt;archer.timer-=dt;
        game.soldierTick(archer,0,dt);
        if(f<sample.end){assert(archer.volley);assert(!archer.aim);}
        if(f>=sample.end){
          const [,nativeClock]=sample.cooldown.find(q=>q[0]===f);
          assert.equal(archer.volley,null);
          assert(Math.abs(archer.timer-nativeClock)<.00001);
          assert.equal(!!archer.aim,neighbour && f===sample.end+10);
        }
      }
      if(f===sample.impact+3)games.push(Game.load(g.save()));
    }
    assert.deepEqual(games[0].state,games[1].state);
  }
}
console.log('通过两次原机第一箭打死目标后39帧才结束连射、后续0.3秒冷却、存档恢复和另有目标时的重新瞄准。');
