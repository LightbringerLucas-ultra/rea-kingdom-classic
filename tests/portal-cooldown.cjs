'use strict';
const assert=require('node:assert/strict'),Game=require('../game.js');
const fs=require('node:fs'),path=require('node:path'),zlib=require('node:zlib'),crypto=require('node:crypto');
const native=require('./original-portal-cooldown.json');
for(const ref of native.observed){
  const raw=zlib.gunzipSync(fs.readFileSync(path.join(__dirname,'传送冷却原机日志',ref.name+'.txt.gz')));
  assert.equal(crypto.createHash('sha256').update(raw).digest('hex'),ref.sha256);
  const byFrame=new Map(raw.toString('utf8').split(/\r?\n/).filter(r=>r.startsWith('cool|')).map(line=>{
    const row=line.split('|').slice(1).map(Number);
    return [row[0],Math.max(0,row[3])];
  }));
  const g=new Game('completed-portal-cooldown'),s=g.state;
  g.skipTutorial();g.camp.level=6;s.enemies=[];s.waves=[];s.people=[];s.time=.2;
  const gate=g.site('teleporter',g.center+1160,1);
  s.sites=s.sites.filter(site=>site===gate||site===g.camp||Math.abs(site.x-gate.x)>200);
  s.player.x=gate.x;s.player.coins=8;
  let paidAt,restored,otherGate,samples=0;
  const dt=1/ref.fps;
  for(let f=0;f<ref.expired+ref.fps*2;f++){
    g.step(dt,{pay:f>3&&paidAt===undefined});
    if(paidAt===undefined && s.travel){paidAt=f;assert.equal(s.player.coins,7);}
    if(paidAt===undefined)continue;
    const n=f-paidAt;
    if(restored){restored.step(dt,{});assert.equal(otherGate.cooldown,gate.cooldown,'continued menu timer');}
    if(n===ref.fps*3){
      restored=Game.load(g.saveForMenu(),true);
      otherGate=restored.state.sites.find(site=>site.id===gate.id);
      assert.equal(otherGate.cooldown,gate.cooldown);
    }
    if(byFrame.has(n)){
      assert(Math.abs(gate.cooldown-byFrame.get(n))<.00001,ref.name+' cooldown at '+n);
      samples++;
    }
    if(n<ref.expired)assert(g.offer(gate)?.disabled,'gate must still be cooling');
    else{
      assert.equal(gate.cooldown,0);
      assert.equal(g.offer(gate)?.kind,'travel');
      break;
    }
  }
  assert(paidAt>=0&&otherGate&&samples>=15);
  console.log(ref.name,'opens on measured frame',ref.expired,'after normal payment, including menu continuation');
}
