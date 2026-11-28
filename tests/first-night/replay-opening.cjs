const fs=require('node:fs');
const path=require('node:path');
const assert=require('node:assert/strict');
const route=require('./original-input.json');
const defaultEngine='../..';
const engine=require.main===module && process.argv[2]?path.resolve(process.argv[2]):path.join(__dirname,defaultEngine);
const Game=require(path.join(engine,'game.js'));
const frameSeconds=1/route.hz;
const round=x=>Number(x.toFixed(4));
const stageNames=['点火','招两人','买弓','等弓手','买锤','等工匠','买墙','等工事','疾驰','教学尾声','已完成'];
const phases={holding:'Holding',paying:'Transaction',complete:'Completed',cancelling:'Cancelling'};
function replay(mode,reference=route){
  const route=reference;
  const inputEdges=new Map(route.keys.map(([f,move,pay])=>[f,{move,pay:Boolean(pay)}]));
  const originalLedger=new Map(route.ledger.map(v=>[v[0],v]));
  const originalActors=new Map(route.actors.map(v=>[v[0],v]));
  const finalFrame=route.dawn[0];
  const g=new Game(route.seed,['recorded-blocks','recorded-start'].includes(mode)?route.nativeRanks:null);
  const s=g.state,p=s.player;
  const x=coordinate=>round((coordinate-g.center)/40+route.camp);
  const xs=items=>items.map(a=>x(a.x)).sort((a,b)=>a-b);
  const walletEvents=[],roleEvents=[],raidEvents=[],comparisons=[],actorComparisons=[];
  const seen=new Set();
  const nativeInitial=route.actors[0][5].map(c=>c[1]).sort((a,b)=>a-b);
  const initial={openingCoins:xs(s.coins.filter(c=>c.opening)),beggars:xs(s.people.filter(p=>p.role==='vagrant'))};
  // A recorded-start control also matches the order of the original map blocks.
  if(mode==='recorded-coins' || mode==='recorded-start'){
    const coins=s.coins.filter(c=>c.opening).sort((a,b)=>a.x-b.x);
    assert.equal(coins.length,nativeInitial.length);
    for(let i=0;i<coins.length;i++)coins[i].x=g.center+(nativeInitial[i]-route.camp)*40;
  }
  const spawn=p.x, startTutorial=s.tutorial.step;
  let prelude=0;
  if(mode!=='before-intro'){
    // Native frame 0 is the first Game-state frame. Ordinary direction input
    // dismisses the study title and pan. No player position or clock is assigned.
    while(s.intro.stage!=='ride' && prelude<600){g.step(frameSeconds,{move:1});prelude++;}
    assert.equal(s.intro.stage,'ride');assert.equal(p.x,spawn);assert.equal(s.tutorial.step,startTutorial);
    assert.equal(s.intro.clockStarted,false);assert.equal(p.coins,0);
  }
  const roles=role=>s.people.filter(v=>v.role===role && !v.captured);
  let input={move:0,pay:false},wallet=-1,lastRole='',firstClock=null,firstOverflow=null,nativeDawnState,firstStudyDawn=null;
  const state=()=>({x:x(p.x),hour:round((5+24*s.time+24)%24),wallet:p.coins,day:s.day,
    camp:g.camp.level,status:s.status,crowned:p.crowned,stage:stageNames[s.tutorial.step],
    citizens:roles('citizen').length,archers:roles('archer').length,workers:roles('builder').length,
    raiders:s.enemies.length,coinsOnGround:s.coins.filter(c=>!c.taken).length});
  for(let f=0;f<=finalFrame+600;f++){
    if(s.intro.clockStarted && firstClock===null)firstClock=f;
    if(s.history?.flags?.overflow && firstOverflow===null)firstOverflow=f;
    if(p.coins!==wallet){wallet=p.coins;walletEvents.push([f,wallet]);}
    const current=state();
    const role=[current.camp,current.stage,current.citizens,current.archers,current.workers].join('/');
    if(role!==lastRole){roleEvents.push([f,role]);lastRole=role;}
    for(const e of s.enemies)if(!seen.has(e.id)){
      seen.add(e.id);raidEvents.push([f,e.kind,e.side,x(e.home),x(e.x)]);
    }
    if(originalLedger.has(f)){
      const [,hour,originalX,originalWallet,phase,action]=originalLedger.get(f);
      comparisons.push({f,originalX,x:current.x,dx:round(current.x-originalX),nativeHour:hour,hour:current.hour,
        originalWallet,wallet,phase,studyPhase:phases[s.tender?.phase]||'None',action,stage:current.stage});
    }
    if(originalActors.has(f)){
      const [,hour,archers,workers,trolls,coins]=originalActors.get(f);
      actorComparisons.push({f,hour,native:[archers.length,workers.length,trolls.length,coins.length],
        study:[current.archers,current.workers,current.raiders,current.coinsOnGround],
        positions:{archers:xs(roles('archer')),workers:xs(roles('builder')),raiders:xs(s.enemies),coins:xs(s.coins.filter(c=>!c.taken))}});
    }
    if(f===finalFrame)nativeDawnState=current;
    if(s.day>=2 && firstStudyDawn===null)firstStudyDawn={f,...current};
    if(f>=finalFrame && (firstStudyDawn || s.status!=='playing'))break;
    if(f<finalFrame)input=inputEdges.get(f)||input;else input={};
    g.step(frameSeconds,input);
  }
  return {mode,initial,prelude,firstClock,firstOverflow,roles:roleEvents,spawns:raidEvents,wallet:walletEvents,
    nativeDawnState,firstStudyDawn,comparisons,actorComparisons};
}
module.exports=replay;
if(require.main===module){
  const results=['natural','recorded-coins','recorded-blocks','recorded-start','before-intro'].map(mode=>replay(mode));
  if(process.argv[3])fs.writeFileSync(path.resolve(process.argv[3]),JSON.stringify(results,null,2)+'\n');
  else for(const r of results)console.log(r.mode,JSON.stringify(r.nativeDawnState),r.firstStudyDawn?.f);
}
