'use strict';
const fs = require('node:fs'), path = require('node:path'), zlib = require('node:zlib');
const assert = require('node:assert/strict');
const {capture,hash} = require('./replay-wallet.cjs');
const sources = require('./sources.json');
const original = {}, learning = {};
let keys, verifiedVersion;
for (const [label, meta] of Object.entries(sources.original)) {
  const bytes = zlib.gunzipSync(fs.readFileSync(path.join(__dirname, 'classic-'+label+'.txt.gz')));
  assert.equal(hash(bytes), meta.excerptSHA256);
  const stream = bytes.toString().trimEnd().split('\n').map(r => r.split('|'));
  const events = type => stream.filter(r => r[0] === type);
  const input = events('keys').map(r => r.slice(1).map(Number));
  assert.equal(input.length, 338); assert.equal(hash(JSON.stringify(input)), sources.keysSHA256);
  if (keys) assert.deepEqual(input, keys); else keys = input;
  assert.deepEqual(events('seed').map(r => +r.at(-1)), [731615947,8283861]);
  const cash = events('cash'), moves = [], taxes = cash.filter(r=>r[2]==='tax-start');
  const opening = new Set(cash.filter(r=>r[2]==='opening').map(r=>r[3]));
  assert.equal(opening.size,10);
  const archer = cash.find(r=>r[2]==='wallet' && r[3].startsWith('Archer('))[3];
  let balance = 0;
  for (const r of cash.filter(e=>e[2]==='wallet' && e[3].startsWith('Player('))) {
    const f=+r[1], before=+r[4], after=+r[5];
    assert.equal(before,balance); assert.equal(Math.abs(after-before),1);
    const same = cash.filter(q => q[1]===r[1]);
    const rec = {f,before,after};
    if (after>before) {
      const coin = same.find(q => q[2]==='pickup' && q[4]===r[3]); assert(coin);
      rec.coin=coin[3]; rec.source=coin[5];
      if (opening.delete(coin[3])) rec.kind='opening';
      else if (coin[5] === archer) rec.kind='tax';
      else if (coin[5].startsWith('Bunny(')) rec.kind='hunt';
      else {
        assert.equal(coin[5],'-');
        const currency = cash.filter(q => q[2]==='fake' && q[3]===coin[3] && +q[1]<f).at(-1);
        assert(currency && currency[4]==='False' && Math.abs(+currency[5]-Number(coin[6]))<.001);
        const cancelled=events('ledger').find(q=>q[5]==='Cancelling' && +q[1]<=+currency[1] && +q[1]>=+currency[1]-12);
        assert(cancelled); rec.kind='refund';
      }
    } else {
      const drop=same.find(q=>q[2]==='drop' && q[4]===r[3]);
      if (drop) {
        const policy=same.find(q=>q[2]==='policy' && q[3]===drop[3]); assert(policy);
        rec.kind='toss'; rec.coin=drop[3]; rec.policy=+policy[4];
        if (rec.policy===1) {
          const paid=cash.find(q=>q[2]==='pickup' && +q[1]>=f && q[3]===rec.coin && q[5]===r[3]);
          assert(paid && paid[4].startsWith('Beggar(')); rec.recipient=[+paid[1],paid[4]];
        }
      } else {
        const state=events('ledger').find(q=>+q[1]===f);
        assert(state && ['Completed','Transaction','Cancelling'].includes(state[5]));
        rec.kind='payment'; rec.phase=state[5]; rec.kingX=+r[7];
      }
    }
    moves.push(rec); balance=after;
  }
  const dawn=events('dawn')[0], sampled=events('balances').at(-1);
  assert.equal(+dawn[1],8202); assert.equal(balance,+dawn[4]);
  assert.equal(balance,+sampled[2]); assert.equal(opening.size,0);
  const lastHunterWallet=cash.filter(e=>e[2]==='wallet' && e[3]===archer).at(-1);
  assert.equal(+lastHunterWallet[5],+sampled[3]);
  original[label]={dawn:[+dawn[1],balance,+sampled[3]],archer,royal:moves,
    archerTaxes:taxes.map(q=>[+q[1],q[3],+q[4]]),
    patrol:events('hunt').filter(q=>['Left','Right'].includes(q[8])).map(q=>[+q[1],q[8]])};
}
assert.deepEqual(Object.values(original).map(r=>r.dawn),[[8202,0,9],[8202,0,10],[8202,8,1]]);
assert.deepEqual(original.a.archerTaxes,[]); assert.deepEqual(original.b.archerTaxes,[]);
assert.deepEqual(original.c.royal.filter(v=>v.f>1765).map(e=>[e.f,e.kind,e.after]),[
  [2289,'tax',1],[2305,'payment',0],...[6273,6277,6281,6285,6289,6301,6305,6309,6313].map((f,i)=>[f,'tax',i+1]),[7419,'toss',8]]);
assert.equal(original.c.royal.at(-1).policy,3);
const nativeFile=path.join(__dirname,'native-ledgers.json');
if (process.argv.includes('--extract-native')) fs.writeFileSync(nativeFile,JSON.stringify(original,null,2)+'\n');
else assert.deepEqual(original,require(nativeFile));

for (const [version,meta] of Object.entries(sources.versions)) {
  const sample=require('./'+version+'.json'); learning[version]=sample;
  let balance=0;
  for (const change of sample.royal) {
    assert.equal(change.before,balance); assert.equal(Math.abs(change.after-balance),1); balance=change.after;
  }
  assert.equal(balance,sample.dawn[1]); assert.equal(sample.saveSHA256,meta.fixedEndSHA256);
  const taxes=sample.royal.filter(v=>v.kind==='tax');
  const page=taxes.map(v=>[v.f,v.payer,v.before,v.coin]);
  assert.equal(meta.pages.length,2);
  for(const browser of meta.pages) {
    assert.deepEqual(page,browser.receipts); assert.deepEqual(browser.wallet.slice(0,2),sample.dawn);
    assert.equal(browser.saveSHA256,meta.pages[0].saveSHA256); assert.equal(browser.imageSHA256,meta.pages[0].imageSHA256);
  }
  for(const t of taxes) {
    const origin=sample.taxFates.find(q=>q.coin===t.coin);
    assert.deepEqual([origin.who,...origin.disposition],[t.payer,t.f,'king','king']);
  }
  const arg=process.argv[2];
  if (arg && arg!=='--extract-native') {
    const root=path.resolve(arg);
    if (hash(fs.readFileSync(path.join(root,'combat.js')))===meta.sources['combat.js']) {
      assert.deepEqual(capture(root,keys,meta.sources),sample);
      const Game=require(path.join(root,'game.js'));
      for(const r of meta.openings.filter(r=>r.wait!==134)) {
        const game=new Game(731615947), s=game.state;
        for(let i=0;s.intro.stage!=='ride';i++)game.step(1/30,{move:i>=180+r.wait?1:0});
        let input={}, edge=0, f=0;
        while(s.day===1) {
          assert(f<8300);
          if(edge<keys.length && keys[edge][0]===f) {
            const [,move,pay]=keys[edge++];input={move,pay:!!pay};
          }
          f++;game.step(1/30,input);
        }
        assert.equal(edge,338);
        assert.deepEqual([f,s.player.coins,s.people.find(p=>p.role==='archer').held],r.dawn);
        assert.equal(hash(game.save()),r.sha256);
      }
      console.log('Verified all three fresh input replays and final saves:',version,meta.openings.map(v=>v.dawn[1]));
      verifiedVersion=version;
    }
  }
}
if(process.argv[2] && process.argv[2]!=='--extract-native')assert(verifiedVersion,'Unrecognized gameplay files');
const [old,newer]=['394d76bd8d9b','76472ae9419d'].map(v=>learning[v]);
assert.deepEqual(old.royal.filter(c=>c.f<=1765),newer.royal.filter(c=>c.f<=1765));
assert.deepEqual(old.royal.filter(r=>r.kind==='hunt').map(r=>[r.f,r.coin,r.prey]),[[3585,291,[3585,'rabbit',238]]]);
assert.deepEqual(old.royal.filter(r=>r.kind==='hit').map(r=>[r.f,r.before,r.after]),[[7431,14,13]]);
assert.deepEqual(newer.royal.filter(r=>r.kind==='payment' && r.f>1765).map(r=>[r.f,r.target,r.phase]),
  [[2725,'hammer','cancelling'],[2749,'hammer','cancelling']]);
assert.deepEqual(newer.taxFates.filter(r=>r.disposition[2]==='greed').map(r=>[r.coin,...r.disposition]),[[304,7423,302,'greed']]);
assert.deepEqual([old.dawn,newer.dawn],[[8202,13],[8202,6]]);
console.log('Verified native A/B/C 0/0/8, historical 13, revised 6, and four archived browser readouts.');
