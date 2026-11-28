'use strict';
const assert=require('node:assert/strict');
const path=require('node:path');
const root=path.resolve(require.main===module && process.argv[2] || path.join(__dirname,'..'));
const input=require(path.join(root,'tests/original-grass-clock.json'));
const Game=require(path.join(root,'game.js'));
const {frameSeconds}=require(path.join(root,'ui.js'));
const results=[];
const fresh=require('./original-browser-grass-long.json');
for(const hz of [24,30,45,50,60,90,120,144,240]){
  for(const n of [1,1701,3150,13487,3112704]){
    const before=(n-1)*1000/hz,now=n*1000/hz;
    assert.equal(frameSeconds(now,before),1/hz);
    for(const jitter of [-.012,-.0001,.0001,.012]){
      const measured=now+jitter;
      assert.equal(frameSeconds(measured,before),(measured-before)/1000);
    }
  }
}
for(const hz of [23.976,29.97,59.94,74.8,119.88]){
  for(const n of [103,1470,9107]){
    const a=(n-1)*1000/hz,b=n*1000/hz;
    assert.equal(frameSeconds(b,a),(b-a)/1000);
  }
}
assert.equal(frameSeconds(100,100),0);assert.equal(frameSeconds(90,100),0);
assert.equal(frameSeconds(1400,1000),.08);
for(const run of [...input.rates,fresh]){
  for(const mode of ['uniform','page','roundedFloat','recovered']){
    const game=new Game('native-grass-clock');game.skipTutorial();
    const s=game.state,dt=1/run.hz;
    const changes=new Map(run.cadence),last=Math.max(...run.patches.map(r=>r.growth.at(-1)[0]));
    let priorHz=run.hz,segment=0,steps=run.stableFrame;
    const elapsed=[0],deltas=[],nominal=[];
    for(let frame=run.stableFrame;frame<=last;frame++){
      if(changes.has(frame)&&changes.get(frame)!==priorHz){
        segment+=steps*1000/priorHz;steps=0;priorHz=changes.get(frame);
      }
      const before=segment+steps*1000/priorHz;
      const now=segment+(++steps)*1000/priorHz;
      const hz=priorHz,nom=1/hz;
      let actual=(now-before)/1000;
      if(mode==='uniform')actual=nom;
      if(mode==='roundedFloat')actual=Math.fround(actual);
      if(mode==='recovered')actual=frameSeconds(now,before);
      elapsed.push(elapsed.at(-1)+nom);deltas.push(actual);nominal.push(nom);
    }
    s.time=.2;s.sites=[game.camp];s.forestFoliage=[];game.updateGroveBounds();
    s.people=[];s.animals=[];s.coins=[];s.accumulator=0;s.frameClock=run.stableTime-dt;s.elapsed=s.frameClock;
    s.fauna.grass=[];s.fauna.herds=[];delete game._grassIndex;delete game._rabbitClumps;
    const tracked=run.patches.map(ref=>{
      const i=ref.growth[0][0]-run.stableFrame;
      const patch={x:game.center+(ref.x+44)*40,stage:1,tall:false,next:s.frameClock+elapsed[i]+nominal[i]/2};
      s.fauna.grass.push(patch);
      return {x:ref.x,patch,last:patch.next,actual:[],expected:ref.growth.map(r=>r[0])};
    });
    for(let f=run.stableFrame;f<=last;f++){
      game.step(deltas[f-run.stableFrame],{});
      for(const t of tracked)if(t.last!==t.patch.next){t.actual.push(f);t.last=t.patch.next;}
    }
    let matches=0,total=0,first=null;
    for(const t of tracked){
      assert.equal(t.actual[0],t.expected[0]);
      for(let i=1;i<t.expected.length;i++){
        total++;
        if(t.actual[i]===t.expected[i])matches++;
        else if(!first)first={x:t.x,index:i,expected:t.expected[i],actual:t.actual[i]??null};
      }
    }
    results.push({source:run===fresh?'new-122s':'prior',rate:run.hz,mode,matches,total,first});
    if(mode==='recovered')assert.equal(matches,total);
  }
}
const good=results.filter(r=>r.mode==='recovered');
assert.deepEqual(good.map(r=>r.total),[110,112,112,110,318]);
const previous=results.filter(r=>r.mode==='page');
assert(previous.some(r=>r.matches!==r.total));
console.log('页面时钟复验通过：原机4组444个生长间隔，独立长局318个间隔，小抖动、非整数刷新率和慢帧保持原值。');
