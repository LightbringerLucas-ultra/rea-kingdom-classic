const assert=require('node:assert/strict');
const Game=require('../game.js');
const original=require('./original-archer-sides.json');
const U=40;
function clean(){
  const g=new Game('hunting-directions');
  g.skipTutorial();
  const s=g.state;
  s.people=[];s.enemies=[];s.animals=[];s.coins=[];s.waves=[];s.sites=[g.camp];s.kingdomSafe=true;
  return g;
}
for(const [delta,left,right,changed] of original.guesses){
  assert.equal(changed,0);
  for(const roll of [.25,.75]){
    const g=clean(),p=g.person('citizen',g.center+delta*U,1);
    g.equipCitizen(p,{kind:'bow',stock:1,side:1,x:p.x});
    assert.equal(p.side,0,'new archer has no side on the equip frame');
    const resumed=Game.load(g.save()),copy=resumed.state.people.find(n=>n.id===p.id);
    assert.equal(copy.side,0,'an unassigned side survives saving');
    g.random=resumed.random=()=>roll;
    g.step(1/30,{});resumed.step(1/30,{});
    const expected=left && right?(roll<.5?-1:1):left?-1:1;
    assert.equal(p.side,expected);
    assert.equal(copy.side,expected);
    g.random=()=>1-roll;g.plan();g.plan();assert.equal(p.side,expected);
    assert.equal(Game.load(g.save()).state.people.find(n=>n.id===p.id).side,expected);
  }
}
{
  const g=clean(),p=g.person('citizen',g.center,1);
  g.equipCitizen(p,{kind:'bow',stock:1,side:-1,x:p.x});
  g.nightfall();
  g.random=()=>0;
  g.step(1/30,{});
  assert.equal(p.side,1,'a wall assignment takes precedence over guessing a hunting side');
}
{
  const g=clean(),s=g.state;
  const guards=original.assignment.map(([x,side])=>[g.person('archer',g.center+x*U,-side),side]);
  const post=g.site('tower',g.center+20*U,0,1);post.level=1;
  const tower=g.person('archer',post.x,-1);tower.station=post.id;
  const captive=g.person('archer',g.center+21*U,-1);captive.captured=true;
  const follower=g.person('archer',g.center+22*U,-1);follower.knightId=882;
  g.nightfall();assert(!s.kingdomSafe);
  for(const [p,side] of guards)assert.equal(p.side,side);
  for(const p of [tower,captive,follower])assert.equal(p.side,-1);
}
{
  const g=clean(),s=g.state,p=g.person('archer',g.center+2*U,1);
  const rabbitCoin=g.coin(p.x+2*U,0,0,false,0,0);rabbitCoin.hunt=true;
  p.coinScan.last=s.elapsed-1;
  p.fieldOrder={guarding:false,arrived:true,restUntil:s.elapsed};
  s.phase='dusk';g.marchPerson(p,1/30);
  assert.equal(p.coinId,rabbitCoin.id,'傍晚王国仍安全时继续追踪狩猎掉币');
  g.nightfall();g.marchPerson(p,1/30);
  assert.equal(p.coinId,rabbitCoin.id,'入夜时已经执行的追币命令可持续到移动目标消失');
  rabbitCoin.taken=true;g.marchPerson(p,1/30);
  assert(!p.coinId);
  assert.equal(p.side,1,'唯一空闲弓手守右边');
}
{
  const g=clean(),s=g.state,p=g.person('archer',g.center,1);
  s.kingdomSafe=false;p.timer=0;g.random=()=>.5;
  const rabbit={id:g.id(),kind:'rabbit',x:p.x+40,y:0,hp:1};
  s.animals=[rabbit];s.time=17/24;s.phase='night';
  p.wildlifeScan={last:s.elapsed,members:[rabbit.id]};
  g.soldierTick(p,0,1/30);assert(!p.aim);
  s.time=3/24;s.phase='day';g.soldierTick(p,0,1/30);
  assert.equal(p.aim?.target,rabbit.id,'白天剩余敌人尚未清空，也能向附近猎物射箭');
}
console.log('通过营地两侧±10单位的选边、原版7名弓手的夜间排序、黄昏安全时继续追币及存档。');
