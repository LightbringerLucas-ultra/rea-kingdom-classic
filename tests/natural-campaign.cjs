// Replay the observed native campaign's dated spawn batches through the local
// portal queues. The fixture also retains the original control method, frame
// cadence and safety/chest events. Each world generates its own terrain.
const assert=require('node:assert/strict');
const Game=require('../game.js');
const observed=require('./original-blood-campaign.json');
const nativeKinds={TrollWeak:'greed',ToughTroll:'tough',Squid:'floater',Ogre:'ogre',Boss:'breeder',KillerBoss:'killer'};
const modes={Regular:'regular',Boss:'blood',Recovery:'recovery'};
assert.equal(observed.initial.wallet,0);
assert.equal(observed.initial.castle,'-');
assert.equal(observed.originalSaveUnchanged,true);
assert(observed.tutorial.includes('WaitForWall'));
assert(observed.postTutorialInputEdges>0);
const edges=observed.postTutorialInputs.rows.split(';').map(row=>row.split(',').map(Number));
assert.equal(edges.length,observed.postTutorialInputEdges);
assert(edges.some(edge=>edge[2]===1) && edges.some(edge=>edge[1]===1) && edges.some(edge=>edge[1]===-1));
assert(edges.every((r,i)=>i===0 || r[0]>=edges[i-1][0]));
assert(observed.frameSamples.length);
for(const m of observed.frameSamples){
  assert.equal(m.fixedStep,.02);
  assert.equal(m.nominalCapture,30);
  assert(m.frames>0 && m.maxDt>=m.minDt && m.sumDt>0 && m.fixedSteps>0);
}
// The original generator logged the complete block order. Feed that ordering
// into the normal world constructor. The six-night scheduling check starts
// from the observed boss date and its calibrated independent random snapshot.
const layout=observed.layout;
const mapped=new Game(layout.learningSeed,layout.learningBlockRanks);
const ms=mapped.state,relative=x=>(x-mapped.center)/40;
assert.deepEqual([relative(ms.player.x),...ms.sites.filter(p=>p.kind==='portal'&&!p.outerSpawner).map(p=>relative(p.x)).sort((a,b)=>a-b)],layout.relativeToCamp);
mapped.skipTutorial();
ms.bossDay=observed.waveCalls.find(w=>w.wave==='Boss').targetDay+1;
ms.rng=1519546144; // Scheduling checkpoint after the prior independent map's tutorial.
for(const date of new Set(observed.waveCalls.map(e=>e.targetDay))){
  const records=observed.waveCalls.filter(w=>w.targetDay===date);
  ms.day=date+1;ms.time=0;ms.raidDay=undefined;ms.raidSchedule=[];
  for(const wall of ms.sites.filter(p=>p.kind==='wall'))wall.level=0;
  for(const record of records){
    // On these six nights all scheduled units travel at 2 Unity units/second.
    // The original scheduler logged the road time at planning, before later
    // construction or destruction could move a border during the day.
    const edge=Math.abs(record.portalX-layout.campWorldX)-record.nativeTravelHours*20;
    assert(edge===4 || edge===8.5);
    if(edge===8.5)ms.sites.find(w=>w.kind==='wall' && relative(w.x)===edge*record.side).level=1;
  }
  // Each isolated checkpoint supplies the newly registered walls at planning time.
  mapped.wallsChanged();
  mapped.advanceWallBorders(.11);
  mapped.waveTick(1/30);
  assert.equal(ms.raidSchedule.length,records.length);
  for(const row of records){
    const plan=ms.raidSchedule.find(w=>w.side===row.side);
    assert(plan && plan.name===modes[row.wave]);
    assert.equal(ms.arrivalHour,row.aimedAtHour);
    assert(Math.abs((5+plan.departure/10)-row.hour)<.015,'native dispatch timing differs');
  }
}
for(const sample of observed.waveCalls){
  if(!sample.roster)continue;
  const mode=modes[sample.wave];
  assert(mode,'Unrecognized native wave '+sample.wave);
  const game=new Game('native-'+sample.wave+'-'+sample.targetDay+'-'+sample.side);
  game.skipTutorial();const s=game.state;
  s.raidDay=s.day;s.raidSchedule=[];
  game.queueClassicWave(mode,sample.targetDay,sample.side);
  for(let i=0;i<12000 && s.waves.length;i++)game.waveTick(1/30);
  const expected={};
  for(const [type,count] of Object.entries(sample.roster))expected[nativeKinds[type]]=count;
  const actual={};
  for(const enemy of s.enemies){
    assert.equal(enemy.side,sample.side);
    actual[enemy.kind]=(actual[enemy.kind]||0)+1;
  }
  assert.deepEqual(actual,expected,sample.wave+' at '+sample.targetDay);
}
for(const row of observed.taxAndSafetyEvents){
  if(row.event!=='fill-chest' || !/^Castle\d+$/.test(row.castleAtLastSurvey))continue;
  const g=new Game('native-tax-'+row.day);
  g.camp.level=Number(row.castleAtLastSurvey.replace('Castle',''));
  g.state.day=row.day+1;
  g.becomeSafe();assert.equal(g.state.tax,row.amount);
}
if(observed.stopped.reason==='post-blood-dawn'){
  const boss=observed.waveCalls.filter(row=>row.wave==='Boss');
  assert.equal(boss.length,1);assert.equal(boss[0].bothSides,false);
  assert(observed.final.day>boss[0].targetDay && observed.final.safe);
}
console.log('通过原版自然游玩观测的逐晚波次、物理步长及晨税对照。');
require('./later-campaign.cjs');
require('./expedition-campaign.cjs');
