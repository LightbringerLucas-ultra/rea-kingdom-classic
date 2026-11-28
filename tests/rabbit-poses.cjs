const assert=require('node:assert/strict');
const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm');
const Game=require('../game.js'),sample=require('./original-rabbit-poses.json');
const root=path.resolve(__dirname,'..');
const world=vm.createContext({Image:class{naturalWidth=1024;complete=true;}});
for(const file of ['assets/actor-frames.js','sprites.js'])
  vm.runInContext(fs.readFileSync(path.join(root,file),'utf8'),world);
const frames=world.CLASSIC_ACTOR_FRAMES;
const frameNumbers=new Map(frames.frames.map((frame,index)=>[frame.slice(0,4).join(','),index]));
function draw(actor,clock){
  let image;
  const g={save(){},restore(){},translate(){},scale(){},drawImage(bitmap,x,y,w,h){image=frameNumbers.get([x,y,w,h].join(','));}};
  assert(world.localClassicActor(g,actor.kind,0,0,actor,clock,false));
  return image;
}

const atlasIds = {bunny_stand_0: frames.clips.bunny_stand.keys[0][1]};
for (let i=0; i<10; i++) atlasIds['bunny_walk_'+i]=frames.clips.bunny_walk.keys[i][1];
function start(trial){
  const game=new Game('rabbit-sprites');game.skipTutorial();
  const s=game.state,home=game.center;
  s.sites=[game.camp];s.people=[];s.groves=[];s.fauna.grass=[];s.fauna.herds=[];s.fauna.nextScan=1e10;
  s.animals=[{kind:'rabbit',id:game.id(),mode:'idle',timer:0,hp:1,x:home,home,goal:home,dir:1}];
  return game;
}
function beforeGoal(goal,home){
  const draw=(goal-home+5)/10;
  return Math.imul((Math.round(draw*4294967296)-1013904223)>>>0,4276115653)>>>0;
}
function run(trial,withVelocity){
  const game=start(trial),runs=[game],goals=Object.values(trial.goals);
  let next=0,mismatches=0,maxFrameError=0,longestRun=0,streak=0;
  const expected=trial.frames.map(([,sprite])=>atlasIds[sprite]);
  game.state.fauna.rng=beforeGoal(goals[0],trial.home);
  for(const [f] of trial.frames){
    const before=game.state.fauna.rng;
    for(const run of runs){
      if(withVelocity)run.state.animals[0].hopVelocity=trial.previousVelocity[f];
      if(f)run.step(1/sample.rate);
    }
    if(game.state.fauna.rng!==before){
      next++;
      if(next<goals.length){
        const rng=beforeGoal(goals[next],trial.home);
        for(const run of runs)run.state.fauna.rng=rng;
      }
    }
    const rabbit=game.state.animals[0],actual=draw(rabbit,f/sample.rate);
    for(const resumed of runs.slice(1)){
      assert.deepEqual(resumed.state.animals[0],rabbit);
      assert.equal(draw(resumed.state.animals[0],f/sample.rate),actual);
    }
    if(actual!==expected[f]){
      mismatches++;streak++;longestRun=Math.max(longestRun,streak);
      const oneFrame=expected[f-1]===actual || expected[f+1]===actual;
      assert(oneFrame,'pose outside one frame of the native image at '+trial.home+' / '+f);
      maxFrameError=1;
    }else streak=0;
    if(!withVelocity && (f===95 || f===311))runs.push(Game.load(game.save()));
  }
  assert.equal(next,goals.length);
  for(const resumed of runs.slice(1))assert.deepEqual(JSON.parse(resumed.save()),JSON.parse(game.save()));
  return {mismatches,maxFrameError,longestRun};
}
const aligned=sample.cases.map(c=>run(c,true)),normal=sample.cases.map(c=>run(c,false));
assert(aligned.every(r=>r.mismatches===0));
const errors=normal.reduce((n,r)=>n+r.mismatches,0);
assert(errors<=146 && normal.every(r=>r.longestRun<=1));
console.log('通过三只兔子 1650 个速度对齐的原机动作帧及六次正常行走续档。',JSON.stringify({aligned,normal}));
