// Test fixtures isolate a single interaction; the campaign replay uses only controls.
const assert=require('node:assert/strict');
const Game=require('../game.js');
function advance(g,seconds,input={}) {
  for(let tick=0;tick<Math.round(seconds*30);tick++) g.step(1/30,input);
}
function fixture(seed='royal-study') {
  const g=new Game(seed);g.skipTutorial();
  g.state.people=[];g.state.enemies=[];g.state.coins=[];
  g.state.player.coins=10;
  g.state.player.x=g.camp.x;
  return g;
}
{
  const g=new Game('opening');
  assert.equal(g.state.player.coins,0);
  assert.equal(g.state.time,-1/24);
  assert.equal(g.state.coins.filter(c=>c.opening).length,10);
  assert(g.state.coins.every(c=>c.x<g.camp.x));
}
{
  const g=fixture(), s=g.state;
  advance(g,.1,{pay:true});advance(g,1/30);
  assert.equal(g.camp.level,0);
  assert.equal(s.player.coins,9);
  assert.equal(s.coins.length,1);
  advance(g,.6,{pay:true});advance(g,1/30);
  assert.equal(g.camp.level,1);
  const shop=s.sites.find(b=>b.kind==='hammer');
  advance(g,5);s.player.x=shop.x;
  advance(g,.30,{pay:true});
  const paid=s.player.coins, old=s.coins.length;
  assert.equal(s.tender.reserved,1);
  advance(g,1/30);
  assert.equal(s.player.coins,paid);
  assert.equal(s.tender.phase,'cancelling');
  assert.equal(s.coins.length,old);
  advance(g,.30);
  assert.equal(s.coins.length,old+1);
  assert.equal(shop.stock,0);assert.equal(shop.paid,0);
  advance(g,1,{pay:true});
  assert(s.tender.complete);
  const fresh=Game.load(g.save());
  for(const game of [g,fresh]) {
    advance(game,.4,{move:1});
    assert.equal(game.state.sites.find(b=>b.kind==='hammer').stock,1);
    assert.equal(game.state.tender,null);
  }
}
{
  const g=fixture(),p=g.state.player;
  for(let x=g.center+160;x<g.state.width;x+=10) if(g.groundAt(x)==='grass'){p.x=x;break;}
  p.stamina=10;
  advance(g,2.1);
  assert.equal(p.stamina,100);assert(p.wellFed>47);
  advance(g,1,{move:1,run:true});
  assert(p.running);assert.equal(p.stamina,100);
  const again=Game.load(g.save());
  advance(g,2,{move:1});advance(again,2,{move:1});
  assert.deepEqual(g.state,again.state);
}
{
  const g=fixture(),s=g.state;
  s.player.coins=72;
  g.coin(s.player.x,0,0);
  g.coinTick(1/30);
  assert.equal(s.player.coins,73);
  assert.equal(s.purse.stack.length,1);
  for(let i=0;i<500;i++)g.updatePurse(1/30);
  assert(s.purse.stack.length>20 && s.purse.stack.length<73);
  assert.equal(s.purse.stack.length,s.player.coins);
  assert.equal(s.coins.length,73-s.player.coins);
  assert(s.coins.every(c=>c.droppedByPlayer && c.lock===5));
}
{
  const g=fixture(),p=g.state.player;
  g.groundAt=()=>'bare';
  p.stamina=0;g.random=()=>.99;
  for(let i=0;i<3;i++)g.ride(1/30,{move:1,run:true});
  const fatigueSample=require('./original-mount-fatigue.json').cases.find(v=>v.horse.includes('Regular') && v.rate===30 && v.gait==='Walk');
  assert.equal(p.gait,'walk');assert(Math.abs(p.fatigue-fatigueSample.tired)<.00001);
  g.ride(1/30,{move:1});g.ride(1/30,{move:1,run:true});
  const halted=p.x;assert.equal(p.gait,'rear');
  for(let i=0;i<23;i++)g.ride(1/30,{move:1,run:true});
  const rear=require('./original-rider-rear.json');
  const longestSlide=(rear.rows.at(-1)[1]-rear.rows[0][1])*40;
  assert(p.x>halted && p.x-halted<=longestSlide+.001);
  assert.equal(p.rideMotion.velocity,0);
  for(let i=0;i<620;i++)g.ride(1/30,{move:1,run:true});
  assert(!p.running && p.fatigue===0);
  g.ride(1/30,{move:1});g.ride(1/30,{move:1,run:true});
  assert(p.running);
  const before=p.x;g.ride(1/30,{move:-1,run:true});
  assert.equal(p.gait,'stand');assert(p.x>before);
  g.ride(1/30,{move:-1,run:true});assert.equal(p.gait,'walk');
  for(let i=0;i<14;i++)g.ride(1/30,{move:-1,run:true});
  assert(p.rideMotion.velocity<0 && p.x<before);
}
{
  const g=fixture(),p=g.state.player,steed=g.state.sites.find(b=>b.kind==='steed');
  p.x=steed.x+11;p.stamina=34;p.wellFed=29;p.fatigue=7;
  steed.paid=2;g.pay({entity:steed,kind:'steed',cost:3},true);
  assert.equal(p.steed,'fast');assert.equal(steed.steed,'regular');assert.equal(steed.x,p.x);
  assert.deepEqual([p.stamina,p.wellFed,p.fatigue],[34,29,7]);
  assert.equal(g.offer(steed).cost,3);
  steed.paid=2;g.pay({entity:steed,kind:'steed',cost:3},true);assert.equal(p.steed,'regular');
}
{
  const g=fixture(),p=g.state.player,x=p.x;
  g.groundAt=at=>at>x+19?'forest':'bare';
  g.ride(1/30,{move:1});assert.equal(p.x,x);
  assert.equal(p.rideMotion.target,2*.85);
  for(let i=0;i<30;i++)g.ride(1/30,{move:1});
  assert(Math.abs(p.rideMotion.velocity-1.5102634)<.00001);
  g.dropFromPurse();const c=g.state.coins.at(-1);
  assert(c.vx>=-20 && c.vx<=20);assert.equal(c.vy,100);assert.equal(c.lock,5);
  for(let i=0;i<140;i++)g.coinTick(1/30);
  assert(g.state.coins.includes(c));assert(c.hitGround);
  p.x=c.x;for(let i=0;i<15;i++)g.coinTick(1/30);assert(!g.state.coins.includes(c));
  g.coin(p.x+500,0,0);const lost=g.state.coins.at(-1);lost.age=121;g.coinTick(1/30);assert(!g.state.coins.includes(lost));
}
console.log('通过：开局十枚散币、轻抛、长按、退款、付清读档、吃草疾驰、溢币与确定性续玩。');
