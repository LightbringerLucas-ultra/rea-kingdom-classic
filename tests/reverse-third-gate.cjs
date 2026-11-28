const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const {createHash}=require('node:crypto');
const prior=require('./reverse-east-menu.json');
const d=require('./reverse-third-gate.json');
assert.equal(d.build,1062187);
assert.equal(d.input.sha256,prior.output.sha256);
assert.equal(d.input.sha256,d.restored);
assert.deepEqual(d.input.ordinary,[[106,19],[166,100]]);
assert.deepEqual(d.output.ordinary,[[166,100]]);
assert.equal(d.output.sha256,'8ebc326ba5d261b72eec6800961513ea3e03da9d3f2791977b5bb963b7e646ec');
assert.ok(d.noObserverSave && d.ended);
const raw=d.rows.map(([,line])=>line);
const before=raw.filter(line=>line.includes('|event=native-gate-damage-request|'));
const after=raw.filter(line=>line.includes('|event=GateHit|'));
assert.equal(before.length,4);assert.equal(after.length,4);
for(let i=0;i<before.length;i++){
  assert.match(before[i],new RegExp(`before=${19-6*i}\\|amount=6\\|source=Knight\\(Clone\\)\\|category=Knight$`,'u'));
  assert.match(after[i],new RegExp(`x=106\\.000\\|hp=${13-6*i}$`,'u'));
}
const fall=raw.find(line=>line.includes('|event=GateFell|'));
assert.match(fall,/day=19\|hour=18\.06467.*x=106\.000\|hp=-5$/u);
assert.ok(raw.indexOf(after.at(-1))<raw.indexOf(fall));
const pause=raw.find(line=>line.includes('|event=normal-pause-input|'));
const submit=raw.find(line=>line.startsWith('submit|'));
assert.equal(Number(submit.split('|')[1])-Number(pause.match(/frame=(\d+)/u)[1]),30);
assert.ok(submit.endsWith('|Save and Quit|save=True'));
assert.ok(raw.find(line=>line.startsWith('native-save|')).includes('Menu.OnButtonSaveAndQuit'));
const base=process.argv[2] || path.resolve(__dirname,'..');
if(process.argv[2] || fs.existsSync(path.join(base,d.log.path))){
  for(const f of [d.input,d.output,d.log])assert.equal(createHash('sha256').update(fs.readFileSync(path.join(base,f.path))).digest('hex'),f.sha256);
  const lines=fs.readFileSync(path.join(base,d.log.path),'utf8').trimEnd().split(/\r?\n/u);
  assert.equal(lines.length,d.log.lines);
  for(const [i,r] of d.rows)assert.equal(lines[i-1],r);
  assert.ok(lines.every(r=>!r.includes('event=private-native-save')));
}
console.log('原版先拆双西门，东骑士将第三座门19→13→7→1→−5。原版菜单退出后的存档仅剩东外门100。');
