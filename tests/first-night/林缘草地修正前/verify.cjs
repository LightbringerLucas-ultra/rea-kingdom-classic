// Usage: node verify.cjs PATH_TO_GAME_ROOT
const fs=require('node:fs'),path=require('node:path'),crypto=require('node:crypto'),assert=require('node:assert/strict');
const proof=require('./ordinary-proof.json');
const root=path.resolve(process.argv[2]||path.join(__dirname,'../..'));
const sha=value=>crypto.createHash('sha256').update(value).digest('hex');
for(const [file,hash] of Object.entries(proof.sources))assert.equal(sha(fs.readFileSync(path.join(root,file))),hash,file);
assert.equal(sha(JSON.stringify(proof.keys)),proof.keysSHA256);
const Game=require(path.join(root,'game.js')),dt=1/proof.rate;
for(const sample of proof.cases){
  const g=new Game(proof.seed),s=g.state;
  for(let i=0;s.intro.stage!=='ride';i++){assert(i<1000);g.step(dt,{move:i>=180+sample.extraTitleFrames?1:0});}
  let i=0,input={},archer=null,side=[],f;
  for(f=0;f<8300;f++){
    if(f){
      if(i<proof.keys.length&&proof.keys[i][0]===f-1){
        const [,move,pay]=proof.keys[i++];input={move,pay:!!pay};
      }
      g.step(dt,input);
    }
    if(!archer){
      archer=s.people.find(p=>p.role==='archer');
      if(archer)assert.equal(f,sample.firstArcher[0]);
    }
    if(archer&&(!side.length||side.at(-1)[1]!==archer.side))side.push([f,archer.side]);
    if(s.day===2)break;
  }
  assert.equal(i,338);
  assert.deepEqual(side,sample.sideChanges.map(([f,direction])=>[f,direction]));
  assert.deepEqual([f,s.player.coins,archer.held],sample.dawn);
  assert.equal(sha(g.save()),sample.finalSaveSHA256);
  console.log(sample.extraTitleFrames,'开场附加等待帧，次晨',s.player.coins,'币');
}

const browser=require('./browser-134.json');
const image=fs.readFileSync(path.join(__dirname,'browser-134.png'));
assert.equal(sha(image),browser.screenshotSHA256,'browser screenshot');
assert.deepEqual(browser.sources,proof.sources,'browser gameplay files');
assert.equal(browser.keysSHA256,proof.keysSHA256,'browser controls');
assert.deepEqual(browser.dawn,proof.browserDailyBalance.webPage);assert.deepEqual(proof.cases[1].dawn,proof.browserDailyBalance.fixedStep);
assert.equal(Number(browser.walletHUD),browser.dawn[1],'page purse counter');
const payments=browser.events.filter(row=>row[1]===browser.first[1]);
const walkedPage=replayBrowser(Game,proof.keys,browser);
assert.deepEqual(walkedPage.events,browser.events,'every browser pickup at the measured page cadence');
assert.deepEqual(walkedPage.first,browser.first);
assert.deepEqual(walkedPage.dawn,browser.dawn);
assert.equal(walkedPage.stepCount,browser.stepCount);
const matchedSave=JSON.parse(walkedPage.save);
function matchPurse(a,b,key){
  if(typeof a==='number'){
    if(key==='angle')assert(Math.abs(a-b)<=5e-4,'coin angle');
    else if(key==='x')assert(Math.abs(a-b)<=.00011,'horizontal coin position');
    else if(key==='y')assert(Math.abs(a-b)<=.00001,'vertical coin position');
    else assert.equal(a,b,key);
    return;
  }
  if(a && typeof a==='object'){assert.deepEqual(Object.keys(a),Object.keys(b));for(const k of Object.keys(a))matchPurse(a[k],b[k],k);return;}
  assert.equal(a,b);
}
matchPurse(matchedSave.purse,browser.capturedPurse);
matchedSave.purse=browser.capturedPurse;
assert.equal(sha(JSON.stringify(matchedSave)),browser.saveSHA256,'saved gameplay and exact captured purse');
assert.equal(payments.length,proof.browserDailyBalance.webPageFirstArcherTax);assert.equal(proof.cases[1].taxReceiptFrames.length,proof.browserDailyBalance.fixedStepFirstArcherTax);
if(fs.existsSync(path.join(root,'index.html'))){
  for(const [file,hash] of Object.entries(browser.pageSources))assert.equal(sha(fs.readFileSync(path.join(root,file))),hash,file);
}
console.log('浏览器实拍、首弓缴税和页面钱包计数核对通过',browser.walletHUD);

const trace=require('./首猎位置差.json');
const route=proof.cases[1];
assert.equal(trace.learningVersion,'7b80ee9f0eca');
assert.deepEqual(trace.sourceFiles,proof.sources);
assert.equal(trace.keysSHA256,proof.keysSHA256);
assert.equal(trace.nativeSHA256,proof.original.captureSHA256);
assert.equal(trace.firstNativeRabbitDrop[3],trace.firstNativeHunterReceipt[3]);
assert.deepEqual(trace.firstCommonSample.learning.hunt.slice(0,2),[trace.firstLearningKill.id,'rabbit']);
assert.equal(trace.firstLearningHunterReceiptOrigin.id,route.firstHuntedCoin.animalID);
assert.equal(trace.firstLearningHunterReceiptOrigin.kind,'rabbit');
assert.equal(trace.firstLearningHunterReceiptOrigin.f,route.firstHuntedCoin.deathFrame);
assert.equal(trace.firstLearningHunterReceipt.coin,route.firstHuntedCoin.coinID);
assert.deepEqual(trace.firstLearningKill,trace.firstLearningHunterReceiptOrigin);
assert.deepEqual(trace.firstLearningKillReceipt,trace.firstLearningHunterReceipt);
assert.equal(trace.firstLearningHunterReceipt.f,route.firstHuntedCoin.pickupFrame);
assert.deepEqual(trace.learningFirstTax,route.taxStarts[0]);
assert.equal(trace.nativeFirstTax,proof.original.allTaxStarts[0][0]);
assert.deepEqual(trace.firstTaxReceipt,[proof.original.allFirstArcherTaxReceipts[0],route.royalFirstTaxCoin[0]]);
assert.deepEqual(trace.firstTargetOffset.frames,[1470,trace.firstLearningKill.f-1]);
assert.equal(trace.firstTargetOffset.n,trace.firstLearningKill.f-1470);
console.log('首猎位置记录、掉落与第一次缴税均对应这版开局');

// Replay the exact deltas passed by the page's millisecond animation timestamps.
function replayBrowser(Game,keys,record){
  const game=new Game(Number(record.source)),s=game.state;
  let n=0,f=-1,hunter=null,first=null,i=0,input={};
  function step(input){
    const previous=n*1000/30;
    const current=++n*1000/30;
    game.step(require(path.join(root,'ui.js')).frameSeconds(current,previous),input);
    game.interaction();
  }
  let firstHunterCoin=null;
  const events=[],collect=game.collectFieldCoin;
  game.collectFieldCoin=function(coin,person){
    if(coin.hunt && person===hunter && !firstHunterCoin)firstHunterCoin=[f,coin.id,person.id];
    if(coin.taxPayer && person===s.player)events.push([f,coin.taxPayer,person.coins,coin.id]);
    return collect.call(this,coin,person);
  };
  for(let title=0;s.intro.stage!=='ride';title++)step({move:title>=180+record.wait?1:0});
  for(f=1;f<=8300;f++){
    if(i<keys.length && keys[i][0]===f-1){
      const [,move,pay]=keys[i++];input={move,pay:!!pay};
    }
    step(input);
    if(!hunter){
      hunter=s.people.find(p=>p.role==='archer');
      if(hunter) first=[f,hunter.id,hunter.side];
    }
    if(s.day===2)break;
  }
  return {stepCount:n,first,dawn:[f,s.player.coins,hunter.held],events,firstHunterCoin,save:game.save()};
}

const birth=trace.firstCommonSample.learning.birth;
assert.equal(birth.id,trace.firstLearningKill.id);
assert(birth.ordinal>0 && Number.isFinite(birth.nestX) && birth.f<trace.firstCommonSample.learning.firstTargetFrame);
assert.equal(trace.firstCommonSample.native.birth,null);
assert.equal(trace.independentNativeOrigins.filter(x=>x.target?.nestX===1 && x.target.ordinal===1).length,3);

const drift=trace.arrowOriginComparison;
assert.equal(drift.oldLearningVersion,'ff8d43829364');
assert.deepEqual([drift.oldLearningFirst.kind,drift.oldLearningFirst.f],['deer',1653]);
assert.deepEqual([drift.learningFirst.kind,drift.learningFirst.f],['rabbit',route.firstHuntedCoin.pickupFrame]);
assert.equal(drift.learningFirst.coin,route.firstHuntedCoin.coinID);
assert.deepEqual(walkedPage.firstHunterCoin,[route.firstHuntedCoin.pickupFrame,route.firstHuntedCoin.coinID,browser.first[1]]);
assert.equal(drift.originalHistoricalFirst.pickup.frame,Number(trace.firstNativeHunterReceipt[1]));
assert.equal(drift.originalHistoricalFirst.coin,trace.firstNativeRabbitDrop[3]);
assert.equal(drift.deerFirstImpact+1,drift.oldDeerFirstImpact);
assert(drift.deerCoinContact.before.touches && !drift.deerCoinContact.after.touches);
const impactData=path.join(root,'tests/original-archer-release.json');
if(fs.existsSync(impactData))assert.equal(sha(fs.readFileSync(impactData)),drift.releaseFixtureSHA256);

assert.equal(sha(walkedPage.save),proof.cases[1].finalSaveSHA256,'complete Node page replay equals the exact fixed-step save');
const compare=trace.browserClockComparison;
assert.deepEqual(compare.current.dawn,browser.dawn);
assert.equal(compare.current.pageUI,browser.pageSources['ui.js']);
assert.equal(compare.current.screenshotSHA256,browser.screenshotSHA256);
assert.equal(compare.current.saveSHA256,browser.saveSHA256);
assert.equal(compare.previous.dawn[1],16);
assert.equal(compare.fixedStep[1],12);
assert.equal(compare.newPageEvents.firstTaxReceipt,route.royalFirstTaxCoin[0]);
assert.deepEqual(compare.newPageEvents,compare.fixedStepEvents);
