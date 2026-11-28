'use strict';
// node long-menu.cjs <游戏目录> <第33天边境198录像目录> [本次续局资料目录]
const assert=require('node:assert/strict');
const fs=require('node:fs'),path=require('node:path'),os=require('node:os');
const {createHash}=require('node:crypto'),{gunzipSync}=require('node:zlib');
const root=path.resolve(process.argv[2]), parent=path.resolve(process.argv[3]);
const record=path.resolve(process.argv[4] || __dirname);
const {saveInBrowser,selectedModules,preparePage}=require(process.env.CAMPAIGN_MENU_HELPER || path.join(root,'tests/campaign-menu.cjs'));
const read=(p,n)=>fs.readFileSync(path.join(p,n));
const digest=bytes=>createHash('sha256').update(bytes).digest('hex');
const expected=JSON.parse(read(record,'long-menu-result.json'));
const proof=JSON.parse(read(parent,'ordinary-victory.json'));
assert.equal(proof.seed,expected.seed);
assert.equal(proof.input.sha256,expected.originalInputs);

function* inputs(bytes, hash){
  assert.equal(digest(bytes),hash);
  for(const line of gunzipSync(bytes).toString('utf8').trim().split('\n')){
    const [bits,dt,num]=JSON.parse(line);
    assert(Number.isInteger(bits) && bits>=0 && bits<=15 && (bits&3)!==3);
    assert(Number.isFinite(dt) && dt>0 && dt<=1/30);
    assert(Number.isSafeInteger(num) && num>0);
    const keys={move:bits&1?-1:bits&2?1:0,run:!!(bits&4),pay:!!(bits&8)};
    for(let i=0;i<num;i++)yield {dt,keys};
  }
}
async function verify(){
  const pageSources={...proof.sourceSHA256,'ui.js':proof.endingScreen.uiSourceSHA256};
  const modules=selectedModules(root,pageSources);
  const temp=modules.some(m=>m.historical)?fs.mkdtempSync(path.join(os.tmpdir(),'long-menu-campaign-')):null;
  try{
    if(temp)preparePage(root,temp,modules,pageSources);
    const actual=temp||root,Game=require(path.join(actual,'game.js'));
    let game=new Game(proof.seed),step=0;
    for(const {dt,keys} of inputs(read(parent,proof.input.file),proof.input.sha256)){
      assert.equal(game.state.status,'playing');
      game.step(dt,keys);
      if(++step===expected.checkpoint.step)break;
    }
    const checkpoint=game.save();
    assert.equal(digest(checkpoint),expected.checkpoint.before);
    const {slot,resumed}=await saveInBrowser(actual,checkpoint,true);
    assert.equal(digest(slot),expected.checkpoint.slot);
    assert.equal(digest(resumed),expected.checkpoint.resumed);
    game=Game.load(resumed);
    assert.equal(game.state.day,expected.checkpoint.day);
    assert.equal(game.state.destroyed,3);
    let after=0;
    for(const {dt,keys} of inputs(read(record,expected.branch.file),expected.branch.sha256)){
      assert.equal(game.state.status,'playing');
      game.step(dt,keys);after++;
    }
    assert.equal(after,expected.branch.steps);
    const s=game.state;
    assert.deepEqual({day:s.day,status:s.status,gates:s.destroyed,wallet:s.player.coins,crowned:s.player.crowned,
      elapsed:s.elapsed,saveSHA256:digest(game.save())},expected.end);
    console.log('第'+expected.checkpoint.day+'天通过菜单保存退出并继续。续玩'+after+'步，第'+s.day+'天结算，'+s.status+'，'+s.destroyed+'座门。',expected.end.saveSHA256);
  }finally{
    if(temp && path.dirname(temp)===path.resolve(os.tmpdir()) && path.basename(temp).startsWith('long-menu-campaign-'))
      fs.rmSync(temp,{recursive:true,force:true});
  }
}
verify().catch(e=>{console.error(e);process.exitCode=1;});
