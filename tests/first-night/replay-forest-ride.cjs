const fs=require('node:fs'),path=require('node:path'),zlib=require('node:zlib'),assert=require('node:assert/strict');
const ref=require('./原机林间骑行.json');
const base=path.resolve(process.argv[2]||path.join(__dirname,'../..'));
const Game=require(path.join(base,'game.js'));
const learningSeed='full-opening-3807';
function unpack(name,scale){const b=zlib.inflateSync(Buffer.from(ref[name],'base64'));return Array.from({length:ref.frames},(_,i)=>b.readInt32LE(i*4)/scale);}
const root=unpack('xMicros',1e6),velocity=unpack('vxMicros',1e6),ticks=unpack('fixedTick',1);
function ranks(blocks){
  const plural={BeggarCamp:'villages',TrollSpawn:'portals',Chest:'chests',Clearing:'clearings'};
  const single={PlayerSpawn:'player','Merchant Spawner':'merchant','Mason Shrine':'mason','Statue Archer':'archer','Statue Worker':'builder',Meadow:'meadow'};
  const result={},center=blocks.indexOf('StartingArea');
  blocks.forEach((name,n)=>{if(plural[name])(result[plural[name]]??=[]).push(n-center);if(single[name])result[single[name]]=n-center;});return result;
}
const groundName=name=>({Forest:'forest',Grass:'grass',Normal:'bare',Bare:'bare'})[name];
function valueAt(changes,value){let result=changes[0][1];for(const [from,v] of changes){if(from>value)break;result=v;}return result;}
function simulate(mode){
  const g=new Game(learningSeed,ranks(ref.blockOrder)),s=g.state,p=s.player,U=40;
  const toX=x=>(x-g.center)/U+ref.camp;
  const coins=s.coins.filter(c=>c.opening).sort((a,b)=>a.x-b.x);
  const locations=ref.openingCoins.slice().sort((a,b)=>a-b);
  coins.forEach((c,i)=>c.x=g.center+(locations[i]-ref.camp)*U);
  const count=ref.frames,measure=[],paid=[],terrain=[];
  for(let prelude=0;s.intro.stage!=='ride';prelude++){assert(prelude<600);g.step(1/30,{move:1});}
  assert.equal(toX(p.x),ref.initialX);assert.equal(p.rideMotion.velocity,ref.initialVelocity);
  const originalPhase=p.rideMotion.phase;
  let frame=0,parts=0,riding=false,currentGround=null;
  const collect=g.collectFieldCoin.bind(g);g.collectFieldCoin=(coin,who)=>{
    if(coin.opening&&who===p)paid.push([frame,toX(coin.x),toX(who.x)]);
    return collect(coin,who);
  };
  const ground=g.groundAt.bind(g),ride=g.ride.bind(g);
  g.ride=(dt,input)=>{
    const phase=p.rideMotion.phase;riding=true;
    try{return ride(dt,input);}
    finally{riding=false;parts+=Math.round((phase+dt-p.rideMotion.phase)/ref.fixedDelta);}
  };
  g.groundAt=(x,...args)=>{
    if(!riding)return ground(x,...args);
    if(mode==='recorded-edges')currentGround=groundName(valueAt(ref.surfaceBoundaries,toX(x)));
    else if(mode==='recorded-frames')currentGround=groundName(valueAt(ref.playerGroundChanges,frame));
    else currentGround=ground(x,...args);
    return currentGround;
  };
  for(frame=0;frame<count+12;frame++){
    if(frame)g.step(1/30,{move:1});
    if(frame<count){
      const x=toX(p.x),vx=p.rideMotion.velocity;
      measure.push([frame,x,vx,x-root[frame],vx-velocity[frame],parts-ticks[frame]]);
      if(currentGround && terrain.at(-1)?.[1]!==currentGround)terrain.push([frame,currentGround]);
    }
    if(frame>=count-1 && paid.length===10)break;
  }
  assert.equal(paid.length,10);
  const round=v=>Number(v.toFixed(6))||0;
  return {mode,originalPhase,
    frames:measure.length,terrain,firstNativeMismatch:measure.find(r=>Math.abs(r[3])>.001)?.[0]??null,
    maximumXError:round(Math.max(...measure.map(r=>Math.abs(r[3])))),meanAbsoluteXError:round(measure.reduce((n,r)=>n+Math.abs(r[3]),0)/measure.length),
    maxSpeedError:round(Math.max(...measure.map(r=>Math.abs(r[4])))),differingFixedStepCounts:measure.filter(r=>r[5]!==0).length,lastXDifference:round(measure.at(-1)[3]),
    sampleAt:[0,1,2,600,737,754,900,960,963,1007,1144].map(i=>measure[i].map(round)),
    coins:ref.collected.map(([nf,cx,nx])=>{const [sf,,sx]=paid.find(([,x])=>Math.abs(x-cx)<1e-5);return [nf,sf,sf-nf,round(sx-nx)];})};
}
const modes=['independent','recorded-edges','recorded-frames'].map(simulate);
assert.deepEqual(ref.inputs,[[0,1,0]]);
for(const v of modes){
  assert.equal(v.differingFixedStepCounts,0,'引擎正常开局的物理时钟应与原机逐帧相同');
  if(v.mode==='independent')continue;
  assert(v.maximumXError<.001,'同地表逐帧横坐标');assert(v.maxSpeedError<.00001,'同地表逐帧速度');
  assert(v.coins.every(c=>c[2]===0 && Math.abs(c[3])<.001),'逐枚触发帧与根位置');
}
const out={notes:'同一游戏模型、正常物理时钟、普通向右输入及十枚初始币位置。independent 保留独立生成的林区。recorded-edges 使用原机空间边界。recorded-frames 使用逐帧真实地表。',seed:learningSeed,
  sampleAtColumns:['frame','studyX','studyVx','xDifference','velocityDifference','cumulativeFixedStepDifference'],coinColumns:['nativeFrame','studyFrame','frameDifference','contactXDifference'],modes};
if(process.argv[3])fs.writeFileSync(path.resolve(process.argv[3]),JSON.stringify(out,null,2)+'\n');
else assert.deepEqual(out,require('./林区对照结果.json'),'当前完整结果与交付记录不同');
for(const v of modes)console.log(v.mode,'逐帧最大位置差',v.maximumXError,'末帧位置差',v.lastXDifference,'十枚币相差帧数',v.coins.map(t=>t[2]).join(','));
