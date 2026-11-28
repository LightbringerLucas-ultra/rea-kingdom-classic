'use strict';
const fs=require('node:fs'),path=require('node:path'),crypto=require('node:crypto'),assert=require('node:assert/strict'),zlib=require('node:zlib');
const args=process.argv.slice(2),checkOnly=args[0]==='--check-files';
if(checkOnly)args.shift();
const nearby=fs.existsSync(path.join(__dirname,'fallen-crown.json'))?__dirname:path.join(__dirname,'candidate177');
const folder=path.resolve(args[0]||nearby);
let source=args[1]?path.resolve(args[1]):folder;
if(!args[1]){
  while(!fs.existsSync(path.join(source,'game.js')) && source!==path.dirname(source))source=path.dirname(source);
  if(!fs.existsSync(path.join(source,'game.js')))source=path.join(__dirname,'frozen');
}
const evidence=JSON.parse(fs.readFileSync(path.join(folder,'fallen-crown.json')));
const hash=bytes=>crypto.createHash('sha256').update(bytes).digest('hex');
const indexFile=path.join(source,'tests','历史回放源码.json');
const index=fs.existsSync(indexFile)?JSON.parse(fs.readFileSync(indexFile)): {};
const sources=[];
for(const [name,digest] of Object.entries(evidence.sourceSHA256)){
 let file=path.join(source,name);
 if(!fs.existsSync(file)||hash(fs.readFileSync(file))!==digest){
  assert(index[digest],'缺少录制本局时的模块 '+name);file=path.join(source,'tests',index[digest]);
 }
 assert.equal(hash(fs.readFileSync(file)),digest,name);sources.push({name,file,live:file===path.join(source,name)});
}
const bytes=fs.readFileSync(path.join(folder,'fallen-inputs.jsonl.gz'));assert.equal(hash(bytes),evidence.inputSHA256);
if(checkOnly){console.log('落冠胜局录像与全部源码的摘要均匹配。');process.exit(0);}
let engine=source;
if(sources.some(m=>!m.live)){
 const os=require('node:os'),temp=fs.mkdtempSync(path.join(os.tmpdir(),'lion-crown-replay-'));
 process.on('exit',()=>{if(path.dirname(temp)===os.tmpdir()&&path.basename(temp).startsWith('lion-crown-replay-'))fs.rmSync(temp,{recursive:true,force:true});});
 for(const item of sources){
  const destination=path.join(temp,item.name);fs.mkdirSync(path.dirname(destination),{recursive:true});fs.copyFileSync(item.file,destination);
 }engine=temp;
}
const G=require(path.join(engine,'game.js')),game=new G(evidence.seed),s=game.state;
const rows=zlib.gunzipSync(bytes).toString('utf8').trim().split(/\r?\n/);
const events=new Map(evidence.events.map(e=>[e.frame,e]));
let step=0;
for(const line of rows){
 const [bits,dt,n]=JSON.parse(line);
 assert(Number.isFinite(dt) && dt>0 && dt<=1/30 && Number.isInteger(bits) && bits>=0 && bits<16 && Number.isInteger(n)&&n>0);
 for(let i=0;i<n;i++){
  game.step(dt,{move:bits&1?-1:bits&2?1:0,run:!!(bits&4),pay:!!(bits&8)});step++;
  const record=events.get(step);
  if(record){
    assert.equal(s.player.crowned,record.crowned);assert.equal(s.status,record.status);
    assert.equal(s.crown?.landed??false,record.crown?.landed??false);
    assert.equal(!!s.crown?.rest,!!record.crown?.rest);
    if(s.crown){assert.equal(s.crown.x,record.crown.x);assert.equal(s.crown.y,record.crown.y);}
  }
 }
}
assert.equal(step,evidence.inputSteps);assert.equal(s.status,'won');assert.equal(s.destroyed,4);assert(!s.player.crowned && s.crown && !game.raidIsAttacking());
assert.equal(hash(game.save()),evidence.endSHA256);
console.log(step,'步；第',s.day,'天，王冠离身；落地',s.crown.landed,'悬停',!!s.crown.rest,'存档',evidence.endSHA256);
