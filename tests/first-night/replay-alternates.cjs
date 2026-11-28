const fs=require('node:fs');
const path=require('node:path');
const assert=require('node:assert/strict');
const crypto=require('node:crypto');
const replay=require('./replay-opening.cjs');
const historical=require('./original-input.json');
const scenes=require('./三局开场布置.json');
const alternatives=require('./另外的原版开局.json');

function ranks(blocks){
  const multiple={BeggarCamp:'villages',TrollSpawn:'portals',Chest:'chests',Clearing:'clearings'};
  const single={PlayerSpawn:'player','Merchant Spawner':'merchant','Mason Shrine':'mason',
    'Statue Archer':'archer','Statue Worker':'builder',Meadow:'meadow'};
  const result={},center=blocks.indexOf('StartingArea');
  assert(center>=0);
  blocks.forEach((name,i)=>{
    if(multiple[name])(result[multiple[name]]??=[]).push(i-center);
    if(single[name])result[single[name]]=i-center;
  });
  return result;
}
const runs=alternatives.runs.map(run=>{
  const scene=scenes[run.run];
  assert.equal(crypto.createHash('sha256').update(JSON.stringify(run.inputs)).digest('hex'),run.keysSha256);
  const route={camp:scene.camp,seed:historical.seed,nativeRanks:ranks(run.blockOrder),
    keys:run.inputs,actors:[[0,4,[],[],[],scene.coins]],ledger:scene.ledger,dawn:[run.dawn.frame]};
  const study=replay('recorded-start',route);
  assert(study.firstStudyDawn && study.firstStudyDawn.f>8000);
  const different=study.comparisons.find(row=>row.originalWallet!==row.wallet);
  return {run:run.run,edges:run.keyEdges,nativeDawn:run.dawn,studyDawn:study.firstStudyDawn,
    firstSampledWalletDifference:different?{frame:different.f,native:different.originalWallet,study:different.wallet}:null,
    daysStartOnSameFrame:study.firstStudyDawn.f===run.dawn.frame};
});
const result={setup:'逐局使用原机记录的地图地块顺序、十枚开场金币的横坐标和全部按键。学习版三局共用固定随机种子，林木、居民、猎物和钱袋随后独立模拟。',
  seed:historical.seed,runs};
const json=JSON.stringify(result,null,2)+'\n';
if(process.argv[2])fs.writeFileSync(path.resolve(process.argv[2]),json);
else process.stdout.write(json);
