'use strict';
// Replay the same recorded controls on both sides of an actual menu transition.
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),os=require('node:os');
const {createHash}=require('node:crypto'),{gunzipSync}=require('node:zlib');
const {saveInBrowser,selectedModules,preparePage,inside}=require('./campaign-menu.cjs');
const digest=bytes=>createHash('sha256').update(bytes).digest('hex');
function ecology(s,includeDeer){
  const counts={grass:s.fauna.grass.length,clumps:s.fauna.grass.filter(p=>p.tall).length,
    rabbits:s.animals.filter(a=>a.kind==='rabbit' && a.hp>0).length};
  if(includeDeer)counts.deer=s.animals.filter(a=>a.kind==='deer'&&a.hp>0).length;
  return counts;
}
function outcome(g,step){
  const s=g.state;
  return {steps:step,status:s.status,gates:s.destroyed,day:s.day,wallet:s.player.coins,
    crowned:s.player.crowned,saveSHA256:digest(g.save())};
}
async function run(root,recording,proof,reference=null){
  const pageSources={...proof.sourceSHA256,'ui.js':proof.endingScreen.uiSourceSHA256};
  const modules=selectedModules(root,pageSources);
  const data=fs.readFileSync(inside(recording,proof.input.file));
  assert.equal(digest(data),proof.input.sha256);
  const temp=modules.some(m=>m.historical)?fs.mkdtempSync(path.join(os.tmpdir(),'classic-menu-ecology-')):null;
  try{
    if(temp)preparePage(root,temp,modules,pageSources);
    const gameRoot=temp||root,Game=require(path.join(gameRoot,'game.js'));
    const continuous=new Game(proof.seed),checkpoints=[];
    let mid=null,late=null,steps=0,midEnd=null,lateEnd=null;
    async function checkpoint(){
      const raw=continuous.save(),{slot,resumed}=await saveInBrowser(gameRoot,raw,true);
      assert.equal(continuous.saveForMenu(),slot,'browser menu should write the production save');
      const restored=Game.loadMenuSave(slot);
      assert.equal(restored.save(),resumed,'page continue and production reader must agree');
      const includeDeer=!reference || Object.hasOwn(reference.resume.before,'deer');
      const s=continuous.state, before=ecology(s,includeDeer),after=ecology(restored.state,includeDeer);
      assert.equal(after.rabbits,0);assert.equal(after.clumps,0);
      if(includeDeer)assert.equal(after.deer,0);
      const entry={step:steps,day:s.day,gates:s.destroyed,wallet:s.player.coins,before,after,
        continuousSHA256:digest(raw),menuSlotSHA256:digest(slot),resumedSHA256:digest(resumed)};
      checkpoints.push(entry);
      console.log('真实暂停菜单',JSON.stringify(entry));
      return restored;
    }
    for(const line of gunzipSync(data).toString('utf8').trim().split('\n')){
      const [mask,dt,count]=JSON.parse(line);
      assert(Number.isInteger(mask)&&mask>=0&&mask<=15&&(mask&3)!==3);
      assert(Number.isFinite(dt)&&dt>0&&dt<=.2);
      assert(Number.isSafeInteger(count)&&count>0);
      const input={move:mask&1?-1:mask&2?1:0,run:!!(mask&4),pay:!!(mask&8)};
      for(let i=0;i<count;i++){
        assert.equal(continuous.state.status,'playing');
        continuous.step(dt,input);steps++;
        if(mid && !midEnd){
          if(mid.state.status==='playing')mid.step(dt,input);
          if(steps===checkpoints[0].step+900 || mid.state.status!=='playing')midEnd=outcome(mid,steps);
        }
        if(late && !lateEnd){
          late.step(dt,input);
          if(late.state.status!=='playing')lateEnd=outcome(late,steps);
        }
        const s=continuous.state;
        if(!mid && s.destroyed>0 && s.destroyed<4 && s.animals.some(a=>a.kind==='rabbit'&&a.hp>0)
          && s.fauna.grass.some(p=>p.tall) && !continuous.recentGateCharges && !s.payLatch && !s.tender)mid=await checkpoint();
        if(steps===proof.input.steps-45)late=await checkpoint();
      }
    }
    assert(midEnd && late && checkpoints.length===2);
    const unbroken=outcome(continuous,steps),end=lateEnd||outcome(late,steps);
    assert.equal(unbroken.saveSHA256,proof.end.saveSHA256);
    const result={schema:2,seed:proof.seed,source:proof.sourceSHA256,inputSHA256:proof.input.sha256,
      resume:checkpoints[0],midEnd,finalResume:checkpoints[1],end,unbroken};
    if(reference)assert.deepEqual(result,reference);
    return result;
  }finally{
    if(temp && path.dirname(temp)===path.resolve(os.tmpdir()) && path.basename(temp).startsWith('classic-menu-ecology-'))
      fs.rmSync(temp,{recursive:true,force:true});
  }
}
module.exports={run};
if(require.main===module){
  const root=path.resolve(process.argv[2]),recording=path.resolve(process.argv[3]),out=path.resolve(process.argv[4]);
  const proof=JSON.parse(fs.readFileSync(path.join(recording,'ordinary-victory.json'),'utf8'));
  run(root,recording,proof).then(r=>fs.writeFileSync(out,JSON.stringify(r,null,2)+'\n'))
    .catch(e=>{console.error(e);process.exitCode=1;});
}
