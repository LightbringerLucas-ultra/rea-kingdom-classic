'use strict';
// node tests/first-night/verify-archive.cjs [stageRoot] [historicalCase]
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const os=require('node:os'),{createHash}=require('node:crypto'),{execFileSync}=require('node:child_process');
const root=path.resolve(process.argv[2]||path.join(__dirname,'../..'));
const folder=path.resolve(process.argv[3]||path.join(__dirname,'草地占地修正前'));
const tests=path.join(root,'tests'),index=require(path.join(tests,'历史回放源码.json'));
const meta=require(path.join(folder,'版本.json')),proof=require(path.join(folder,'ordinary-proof.json'));
const sha=bytes=>createHash('sha256').update(bytes).digest('hex');
const fileSHA=file=>sha(fs.readFileSync(file));
assert.equal(sha(JSON.stringify(proof.sources)).slice(0,12),meta.snapshot);
assert.equal(fileSHA(path.join(folder,'ordinary-proof.json')),meta.ordinaryProofSHA256);
assert.equal(meta.keysSHA256,proof.keysSHA256);
const temp=fs.mkdtempSync(path.join(os.tmpdir(),'classic-opening-'));
const stage=path.join(temp,'stage');
try{
  const sources={...proof.sources};
  if(meta.ui){
    const page=require(path.join(folder,'browser-134.json'));
    assert.equal(page.pageSources['ui.js'],meta.ui);
    Object.assign(sources,page.pageSources);
  }
  for(const [name,hash] of Object.entries(sources)){
    const live=path.join(root,name);
    const src=fs.existsSync(live)&&fileSHA(live)===hash ? live : path.join(tests,index[hash]||'');
    assert.ok(fs.statSync(src).isFile()&&fileSHA(src)===hash,name);
    const target=path.join(stage,name);
    fs.mkdirSync(path.dirname(target),{recursive:true});
    fs.copyFileSync(src,target);
  }
  execFileSync(process.execPath,[path.join(folder,'verify.cjs'),stage],{stdio:'inherit'});
  const output=path.join(temp,'paired.json');
  execFileSync(process.execPath,[path.join(__dirname,'replay-paired.cjs'),stage,output],{stdio:'inherit'});
  assert.equal(fileSHA(output),meta.pairedSHA256);
  assert.equal(fileSHA(path.join(folder,'固定种子首夜学习版.json')),meta.pairedSHA256);
  console.log(meta.snapshot,'历史三条普通路线与三组配对轨迹均从其原始源码复现');
}finally{fs.rmSync(temp,{force:true,recursive:true});}
