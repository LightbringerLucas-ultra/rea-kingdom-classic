const assert=require('node:assert/strict');
const Game=require('../game.js'),r=require('./original-archer-travel.json'),U=40;
function lane(){
  const g=new Game('archer-travel-reference'),s=g.state;
  const at=x=>g.center+(x-r.camp)*U;
  s.people=[];s.coins=[];s.enemies=[];s.animals=[];s.sites=[g.camp];s.waves=[];
  s.kingdomSafe=true;s.phase='day';s.time=.25;s.player.x=at(-45);
  s.groves=[{left:at(-81),right:at(r.west)},{left:at(r.east),right:at(82)}];
  s.westLimit=at(-81);s.eastLimit=at(82);
  g.site('wall',at(r.left),1,-1);g.site('wall',at(r.right),1,1);
  return {g,s,at};
}
for(const [mode,rows] of Object.entries(r.walks)){
  const {g,s,at}=lane(),first=rows[0],p=g.person('archer',at(first[1]),1);
  const target={id:g.id(),kind:'rabbit',x:at(first[3]),hp:1};
  if(mode==='chase'){p.huntTarget=target.id;s.animals.push(target);}
  else g.random=()=>(first[3]-r.right)/(r.east-r.right);
  let frame=0;g.planFieldArcher(p);
  for(const [step,x,v,goal,speed,preyX] of rows){
    while(frame<step){s.elapsed+=.02;g.marchPerson(p,.02);frame++;}
    target.x=at(preyX);
    assert(Math.abs(p.goal-at(goal))<.003*U,'原版每次命令保留当时取样的目标位置');
    assert.equal(p.fieldOrder.speed,speed);
    assert(Math.abs(p.x-at(x))<.001*U,'地面位置 '+mode+' '+step);
    assert(Math.abs((p.vx??0)/U-v)<.0002,'地面速度 '+mode+' '+step);
  }
}
for(const side of [-1,1]){
  const {g,s,at}=lane(),test=r.returnRuns[side];
  const p=g.person('archer',at(test.start),1);
  s.kingdomSafe=false;s.phase='night';s.time=.78;s.player.x=at(r.wallKingX);s.player.coins=0;p.held=8;
  const edge=g.front(1);g.random=()=>(edge-at(test.goal))/U-1;
  g.planFieldArcher(p);
  assert(Math.abs(p.goal-at(test.goal))<.0005*U);
  for(let i=0;i<850;i++){
    s.elapsed+=.02;g.marchPerson(p,.02);g.offerResidentTaxes(p);g.advanceResidentTaxes(s.elapsed);g.coinTick(.02);
    if(p.fieldOrder?.restUntil!==undefined && i>700)break;
  }
  assert.equal(p.held,test.resultingBalance);
  assert.equal(s.player.coins+s.coins.filter(c=>c.taxPayer===p.id).length,test.kingIncomes);
  assert.equal(s.player.coins>0,test.kingIncomes>0);
}
{
  const {g,s,at}=lane(),p=g.person('archer',at(1),1);
  g.random=()=>.75;g.planFieldArcher(p);
  const original=p.goal;
  const persisted=Game.load(g.save());
  const twin=persisted.state.people.find(x=>x.id===p.id);
  persisted.marchPerson(twin,.02);assert.equal(twin.goal,original);
  s.kingdomSafe=false;s.elapsed=1;
  g.planFieldArcher(p);assert.equal(p.goal,original,'当前狩猎命令可延续到黄昏后');
  s.elapsed=152/30;g.planFieldArcher(p);assert(p.fieldOrder.guarding);
  assert(p.goal>=at(r.right)-2*U && p.goal<=at(r.right)-U);
  for(const [x,speed] of r.rangeCases){
    const prey={id:g.id(),x:at(x),hp:1};s.animals=[prey];s.kingdomSafe=true;p.fieldOrder=null;p.huntTarget=prey.id;
    // Unity samples the limits as 32-bit floats. Normalize the recorded boundary
    // case when the text log rounds it within a few millionths of a world unit.
    if(Math.abs(x-r.west+12)<.00001)prey.x=at(r.west)-12*U;
    if(Math.abs(x-r.east-12)<.00001)prey.x=at(r.east)+12*U;
    g.planFieldArcher(p);assert.equal(p.fieldOrder.speed,speed);
  }
}
console.log('通过原机弓手巡逻与追兔的定步位置和速度、两侧林缘、回墙路径交税及续档。');
