const assert=require('node:assert/strict');
const {createHash}=require('node:crypto');
const fs=require('node:fs');
const path=require('node:path');
const d=require('./reverse-east-knight.json');
const previous=require('./reverse-east-flank.json');
assert.equal(d.build,1062187);
assert.equal(d.origin.sha256,previous.intermediate.sha256);
assert.equal(d.restored,d.origin.sha256);
assert.deepEqual(d.origin.ordinary,[[106,49],[166,100]]);
assert.deepEqual(d.reached.ordinary,[[106,25],[166,100]]);
assert.match(d.load[1],/106\.000:49:False/u);
assert.equal(d.pairs.length,4);
for(const [index,[[start,r],[end,h]]] of d.pairs.entries()){
  const before=49-index*6;
  assert.equal(end,start+1);
  assert.match(r,new RegExp(`event=native-gate-damage-request\\|gate=106\\.000\\|before=${before}\\|amount=6\\|source=Knight\\(Clone\\)\\|category=Knight$`,'u'));
  assert.match(h,new RegExp(`event=GateHit\\|type=Portal\\(Clone\\)\\|x=106\\.000\\|hp=${before-6}$`,'u'));
  assert.equal(h.split('|')[2],r.split('|')[2]);
}
assert.match(d.savedRow[1],/portal-106-hp-25-/u);
const base=process.argv[2] || path.resolve(__dirname,'..');
const trace=path.join(base,d.window.path);
const sha=b=>createHash('sha256').update(b).digest('hex');
if(process.argv[2] || fs.existsSync(trace)){
  for(const s of [d.origin,d.reached])assert.equal(sha(fs.readFileSync(path.join(base,s.path))),s.sha256);
  const lines=fs.readFileSync(trace,'utf8').split(/\r?\n/u).slice(0,d.window.through);
  assert.equal(sha(lines.join('\n')+'\n'),d.window.normalizedSha256);
  for(const[n,s] of [d.load,d.firstCompany,...d.pairs.flat(),d.savedRow])assert.equal(lines[n-1],s);
  assert.equal(lines.filter(l=>l.includes('|event=GateHit|')).length,4);
}
console.log('双西门倒下后的原版续局，东骑士四次各打6点，东内门49→43→37→31→25，25点存档已核对。');
