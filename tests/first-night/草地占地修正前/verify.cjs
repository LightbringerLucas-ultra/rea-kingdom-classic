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
assert.deepEqual(browser.dawn,proof.cases[1].dawn,'browser dawn');
assert.equal(Number(browser.walletHUD),browser.dawn[1],'page purse counter');
const payments=browser.events.filter(row=>row[1]===browser.first[1]);
assert.deepEqual(payments.map(row=>row[0]),proof.cases[1].taxReceiptFrames,'browser receipts');
if(fs.existsSync(path.join(root,'index.html'))){
  for(const [file,hash] of Object.entries(browser.pageSources))assert.equal(sha(fs.readFileSync(path.join(root,file))),hash,file);
}
console.log('浏览器实拍、首弓缴税和页面钱包计数核对通过',browser.walletHUD);

const trace=require('./首猎位置差.json');
const route=proof.cases[1];
assert.equal(trace.learningVersion,'f59661464c98');
assert.deepEqual(trace.sourceFiles,proof.sources);
assert.equal(trace.keysSHA256,proof.keysSHA256);
assert.equal(trace.nativeSHA256,proof.original.captureSHA256);
assert.equal(trace.firstNativeRabbitDrop[3],trace.firstNativeHunterReceipt[3]);
assert.deepEqual(trace.firstCommonSample.learning.hunt.slice(0,2),[route.firstHuntedCoin.animalID,'rabbit']);
assert.equal(trace.firstLearningKill.f,route.firstHuntedCoin.deathFrame);
assert.equal(trace.firstLearningHunterReceipt.f,route.firstHuntedCoin.pickupFrame);
assert.deepEqual(trace.learningFirstTax,route.taxStarts[0]);
assert.equal(trace.nativeFirstTax,proof.original.allTaxStarts[0][0]);
assert.deepEqual(trace.firstTaxReceipt,[proof.original.allFirstArcherTaxReceipts[0],route.royalFirstTaxCoin[0]]);
assert.deepEqual(trace.firstTargetOffset.frames,[1470,1533]);
assert.equal(trace.firstTargetOffset.n,64);
console.log('首猎位置记录、掉落与第一次缴税均对应这版开局');
