// Replays the original samples through ordinary rider controls at 30 Hz.
const assert=require('node:assert/strict');
const Game=require('../game.js');
const reference=require('./original-runtime-samples.json');
const cases=reference.routes.map(r=>({seed:r.studySeed,offsets:r.landmarkOffsets}));
const result=cases.map(({seed,offsets},index)=>{
  const g=new Game(seed,reference.routes[index].recordedBlockOrder),s=g.state,p=s.player;
  const events=[],raids=[],seen=new Set(),queuedAt=new Map();
  const walletChecks=[],budgets=index===0?require('./original-bow-wallet.json').checkpoints:[];
  const hour=()=>+(5+24*(s.day-1+s.time)).toFixed(5);
  const local=x=>+((x-g.center)/40).toFixed(3);
  assert.deepEqual([local(p.x),...s.sites.filter(b=>b.kind==='portal').map(b=>local(b.x)).sort((a,b)=>a-b)],offsets);
  const sample=type=>events.push({type,hour:hour(),wallet:p.coins,x:local(p.x),
    peasants:s.people.filter(n=>n.role==='citizen').length,archers:s.people.filter(n=>n.role==='archer').length,
    workers:s.people.filter(n=>n.role==='builder').length});
  function tick(input={}){
    const clock=s.intro.clockStarted,step=s.tutorial.step,day=s.day;
    g.step(1/30,input);
    if(walletChecks.length<budgets.length && hour()>=Math.min(29,budgets[walletChecks.length].hour)){
      const point=budgets[walletChecks.length];
      walletChecks.push({label:point.label,hour:hour(),wallet:p.coins,groundCoins:s.coins.length,
        carried:s.people.reduce((total,actor)=>total+(actor.held||0),0)});
    }
    for(const wave of s.waves)if(!queuedAt.has(wave.x))queuedAt.set(wave.x,s.elapsed);
    if(!clock && s.intro.clockStarted)sample('开钟');
    if(step!==s.tutorial.step)sample('教程'+s.tutorial.step);
    if(day!==s.day)sample('次日黎明');
    for(const e of s.enemies)if(!seen.has(e.id)){
      seen.add(e.id);
      const latency=s.elapsed-queuedAt.get(e.home);
      assert(latency>=.15 && latency<.15+1/30,'first spawn follows the full wait at 30 Hz');
      raids.push({hour:hour(),kind:e.kind,origin:local(e.home),side:e.side});
    }
  }
  const advance=(n,inp)=>{for(let i=0;i<Math.round(n*30)&&s.status==='playing';i++)tick(inp);};
  const until=(predicate,n)=>{for(let i=0;i<n*30 && !predicate()&&s.status==='playing';i++)tick();if(!predicate())throw Error('State timeout '+s.tutorial.step);};
  function ride(x){
    for(let i=0;i<9000;i++){
      const velocity=p.rideMotion?.velocity||0,remaining=x-p.x;
      if(Math.abs(remaining)<2 && !velocity)return;
      let speed=Math.abs(velocity),coast=0;
      while(speed>.18973666){speed-=.18973666;coast+=speed*.02*40;}
      const aim=remaining-Math.sign(velocity)*coast;
      tick({move:Math.abs(aim)>1.6?Math.sign(aim):0});
    }
    throw Error('Rider did not stop at '+x);
  }
  const buy=b=>{ride(b.x);const o=g.interaction();if(o?.entity!==b)throw Error('Offer error '+b.kind);sample('购买'+b.kind+'前');advance(.6+o.cost*.3,{pay:true});advance(.15);};
  const site=kind=>s.sites.find(b=>b.kind===kind);
  sample('开场');advance(8,{move:1});ride(g.center);sample('拾币后');buy(g.camp);
  for(let i=0;i<2;i++){
    const v=s.people.filter(n=>n.role==='vagrant').sort((a,b)=>Math.abs(a.x-g.center)-Math.abs(b.x-g.center))[0];
    ride(v.x);advance(.07,{pay:true});advance(.6);sample('流民领币'+(i+1));
  }
  if(index===1){
    buy(site('bow'));until(()=>s.tutorial.step===4,40);buy(site('hammer'));until(()=>s.tutorial.step===6,55);
    const wall=s.sites.find(b=>b.kind==='wall'&&local(b.x)===8.5);buy(wall);until(()=>s.tutorial.step===8,100);
    advance(.2,{move:1,run:true});advance(1,{move:1});ride(g.center);
  }else{
    // The original observer repeatedly overshot the bow stall and dropped
    // coins. Standing motionless here produces a different first night.
    const approach=require('./original-bow-approach.json'),edges=approach.input;
    let i=0;
    const start=g.center+edges[0][1]*40/100;
    ride(start);
    until(()=>hour()>=edges[0][0]/100000,30);
    while(i<edges.length && s.status==='playing'){
      const edge=edges[i++],end=i<edges.length?edges[i][0]/100000:29;
      while(hour()<end && s.status==='playing')tick({move:edge[2],pay:edge[2]===0});
    }
  }
  until(()=>s.day===2,325);
  const referenceRoute=reference.routes[index];
  assert.equal(events.find(e=>e.type==='拾币后').wallet,10);
  assert.equal(events.find(e=>e.type==='教程1').wallet,9);
  assert.equal(events.find(e=>e.type==='教程2').peasants,2);
  if(!index){
    assert.equal(events.at(-1).workers,0);
    assert(g.inPaymentRange(site('bow'),p.x),'最后一段原版输入让骑手停在弓摊付款范围');
  }
  if(index===1){
    assert.equal(events.find(e=>e.type==='教程6').workers,1);
    assert.equal(events.find(e=>e.type==='教程8').workers,1);
  }
  assert(Math.abs(events.at(-1).hour-29)<=1/300+.00001);
  assert.equal(raids.length,referenceRoute.officialFirstNight.length);
  for(const observed of referenceRoute.officialFirstNight){
    const emitted=raids.find(r=>r.side===observed.side);
    assert(emitted && emitted.kind==='greed' && emitted.origin===observed.campOffset);
    // The official log observes a live object at intervals; 0.1 game hours = 1 second.
    assert(Math.abs(observed.firstSeenHour-emitted.hour)<.1);
  }
  if(!index)assert.equal(walletChecks.length,budgets.length);
  const dawn=events.at(-1),source=require('./original-bow-approach.json');
  const firstNightDifference=index?null:{
    archers:{original:0,study:dawn.archers},
    wallet:{original:source.nativeDawnWallet,study:dawn.wallet},
    riderX:{original:source.restingX,study:dawn.x}
  };
  if(!index && process.argv.includes('--strict-parity')){
    assert.equal(dawn.archers,0,'弓摊原版次晨弓手数');
    assert.equal(dawn.wallet,source.nativeDawnWallet,'弓摊原版次晨钱包');
    assert(Math.abs(dawn.x-source.restingX)<.015,'弓摊原版次晨位置');
  }
  return {seed,measuredCampOffsets:offsets,events,raids,walletChecks,firstNightDifference};
});
module.exports=result;
if(require.main===module)console.log('两张实测布局已回放至次晨。弓摊路线的原版与学习版观测值',result[0].firstNightDifference);
