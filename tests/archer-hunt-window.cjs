const assert=require('node:assert/strict');
const Game=require('../game.js');
const original=require('./original-archer-hunt-window.json');
const dt=1/30, unit=40;

function lane(){
  const g=new Game('patrol-window');
  g.skipTutorial();
  const s=g.state;
  s.people=[];s.coins=[];s.animals=[];s.enemies=[];s.sites=[g.camp];
  s.kingdomSafe=true;s.time=.18;
  const world=x=>g.center+(x+4)*unit;
  s.player.x=world(50);
  return {g,s,world};
}

// Mirrored flat edges and upper corners of the native coin trigger.
{
  const {g,s,world}=lane(),p=g.person('archer',world(0),1);
  assert.equal(original.contacts.length,38);
  for(const [dx,dy,gain] of original.contacts){
    s.coins=[];p.held=0;
    const coin=g.coin(p.x+dx*unit,0,0,false,dy*unit,0);
    coin.hunt=true;
    g.collectForPerson(p);
    assert.equal(p.held,gain,'contact at '+[dx,dy]);
  }
}

// The native rider is elsewhere. The loose coin has already landed.
// Start with the measured position just before the archer's decision.
{
  const {g,s,world}=lane();
  const p=g.person('archer',world(-.084),-1);
  p.vx=-.520*unit;p.held=1;p.fieldStep=2/150;
  p.goal=world(-16.22506);
  p.fieldOrder={speed:.65,until:1612*dt};
  const coin=g.coin(world(2.155241),0,0,false,.18*unit,0);coin.hunt=true;
  const slot=coin.poolSlot;
  for(const [frame,x,v] of original.samples.slice(1)){
    s.elapsed=frame*dt;g.peopleTick(dt);
    assert.equal(p.coinFollow,slot);
    assert(Math.abs(p.x-world(x))<.001*unit,'position at '+frame);
    assert(Math.abs(p.vx-v*unit)<.001*unit,'velocity at '+frame);
    assert.equal(p.held,frame<1653?1:2,'wallet at '+frame);
  }
}

// The 2422 order expires at 2574. Shooting pauses the mover but leaves
// the patrol clock running. The wildlife coin appeared on frame 2470.
{
  const {g,s,world}=lane();
  const p=g.person('archer',world(-10.751),-1);
  s.elapsed=2422*dt;g.planFieldArcher(p);p.goal=world(-14.60598);
  const scan=p.coinScan.last;
  p.aim={remaining:10,target:-1};
  let coin,copy;
  for(let frame=2423;frame<=2574;frame++){
    if(frame===2470){
      coin=g.coin(world(-15.796),0,0,false,.18*unit,0);coin.hunt=true;
    }
    if(frame===2520)copy=Game.load(g.save());
    for(const game of copy?[g,copy]:[g]){
      const archer=game.state.people[0];
      game.state.elapsed=frame*dt;
      game.peopleTick(dt);
      assert.equal(archer.x,world(-10.751));
      if(frame<2574){
        assert.equal(archer.coinScan.last,scan);
        assert.equal(archer.coinFollow,undefined);
      }else assert.equal(archer.coinFollow,coin.poolSlot);
    }
  }
}
console.log('原机首枚猎币转向、42帧位移、入账，以及射箭期间巡猎结束转追币通过。');
