const assert=require('node:assert/strict');
const Game=require(process.env.STUDY_ENGINE || '../game.js');
const reference=require('./original-rabbit-clumps.json');
const baseline=!!process.env.STUDY_ENGINE;
const differences=[];
for(const native of reference.clumps){
  let game=new Game('rabbit-clump-clock');game.skipTutorial();
  for(let i=0;i<480;i++)game.step(1/30,{});
  const state=game.state;
  let clump=state.fauna.grass.find(c=>c.tall);assert(clump);
  const x=clump.x;
  Object.assign(clump,{colony:'measured',rabbitInterval:Math.fround(native.interval),rabbitAge:Math.fround(native.age),nextRabbit:state.fauna.populationTime+Math.fround(native.interval)-Math.fround(native.age)});
  const events=[];let activeBefore=0,prev=clump.nextRabbit;
  const end=native.checks.at(-1).frame;
  const stable=native.x===71.5 || native.x===-163.5;
  for(let frame=native.startFrame+1;frame<=end+45;frame++){
    if(frame===native.startFrame+390){game=Game.load(game.save());clump=game.grassAt(x);}
    game.step(1/30,{});
    if(clump.nextRabbit!==prev){
      const living=game.state.animals.filter(a=>a.source==='measured');
      if(living.length>activeBefore)assert.equal(living.at(-1).home,x);
      activeBefore=living.length;
      events.push({frame,living:living.length});prev=clump.nextRabbit;
    }
    if(events.length===native.checks.length)break;
  }
  assert.equal(events.length,native.checks.length);
  for(let i=0;i<events.length;i++){
    const delta=events[i].frame-native.checks[i].frame;differences.push(delta);
    if(!baseline)assert.equal(delta,0,`兔窝 ${native.x} 的第 ${i+1} 次补充检查`);
    if(stable)assert.equal(events[i].living,native.checks[i].living);
  }
}
assert.equal(differences.length,15);
if(!baseline){
  for(const frameSeconds of [1/60,1/50,.08]){
    let game=new Game('legacy-clump');game.skipTutorial();
    for(let i=0;i<480;i++)game.step(1/30,{});
    const cell=game.state.fauna.grass.find(c=>c.tall),x=cell.x;
    const interval=Math.fround(24.75),age=Math.fround(24.56);
    cell.rabbitInterval=interval;delete cell.rabbitAge;
    cell.nextRabbit=game.state.fauna.populationTime+interval-age;
    game=Game.load(game.save());
    let clock=age,checks=0;
    for(let frame=0;frame<Math.ceil(26/frameSeconds);frame++){
      if(frame===5)game=Game.load(game.save());
      clock=Math.fround(clock+Math.fround(frameSeconds));
      if(clock>=interval){clock=0;checks++;}
      game.step(frameSeconds,{});
      assert.equal(game.grassAt(x).rabbitAge,clock,`旧存档兔窝时钟，帧长 ${frameSeconds}，第 ${frame+1} 帧`);
    }
    assert.equal(checks,2);
  }
}
console.log(JSON.stringify({compared:differences.length,differences,largestFrameError:Math.max(...differences.map(Math.abs))}));
