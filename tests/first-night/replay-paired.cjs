const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict'),crypto=require('node:crypto');
const native=require('./固定种子首夜原机.json');
const gameRoot=path.resolve(process.argv[2]||path.join(__dirname,'../..')),Game=require(path.join(gameRoot,'game.js'));
const seed=731615947;
function run(ref,mode){
  const matchRoad=mode==='recorded-coins-and-rider-edges';
  const game=new Game(seed),s=game.state,p=s.player,U=40;
  // All three native runs have the same camp, blocks, coins and measured road.
  const camp=-4,local=x=>(x-game.center)/U+camp,round=x=>Number(x.toFixed(4))||0;
  const gCoins=s.coins.filter(c=>c.opening).sort((a,b)=>a.x-b.x),coins=ref.opening.map(c=>c[1]).sort((a,b)=>a-b);
  assert.equal(gCoins.length,10);if(mode!=='new-game')gCoins.forEach((c,i)=>c.x=game.center+(coins[i]-camp)*U);
  for(let n=0;s.intro.stage!=='ride';n++){assert(n<600);game.step(1/30,{move:1});}
  const keyMap=new Map(native.keys.map(([f,move,pay])=>[f,{move,pay:Boolean(pay)}]));
  assert.equal(crypto.createHash('sha256').update(JSON.stringify(native.keys)).digest('hex'),ref.keysSha256);
  const collect=game.collectFieldCoin.bind(game),tally=game.offerResidentTaxes.bind(game),offer=[],picks=[],openingPicks=[],refunds=[],snap=[],walletEvents=[];
  const ground=game.groundAt.bind(game),ride=game.ride.bind(game);
  let at=0,firstBow=null,lastGold=-1,lastHeld=-1,firstSide=null,onHorse=false,archerId=null;
  if(matchRoad){
    game.ride=(dt,keys)=>{onHorse=true;try{return ride(dt,keys);}finally{onHorse=false;}};
    game.groundAt=(x,...args)=>{
      if(!onHorse)return ground(x,...args);
      let type=ref.terrainBoundaries[0][1];for(const [start,value] of ref.terrainBoundaries){if(start>local(x))break;type=value;}
      return type.toLowerCase();
    };
  }
  game.collectFieldCoin=(c,person)=>{
    let source=c.opening?'opening':c.friendlyClaimedByRider?'hammer-refund':c.hunt?'wildlife':c.taxPayer?'resident-tax':c.droppedByPlayer?'king':'other';
    if(person.role==='archer'||person===p){const row=[at,person===p?'king':'archer',source,round(local(c.x))];if(source==='opening')openingPicks.push(row);else picks.push(row);}
    return collect(c,person);
  };
  game.offerResidentTaxes=person=>{const was=person.taxOffer;const result=tally(person);if(!was&&person.taxOffer&&person.role==='archer')offer.push([at,person.held]);return result;};
  let input={};let second=null;
  for(at=0;at<ref.dawn[0]+10;at++){
    if(at){input=keyMap.get(at-1)||input;game.step(1/30,input);}
    const a=s.people.find(actor=>actor.role==='archer'&&(!archerId||actor.id===archerId));
    if(a&&!firstBow){archerId=a.id;firstBow=[at,round(local(a.x)),a.side];}
    const held=a?.held??null;
    if(p.coins!==lastGold||held!==lastHeld){walletEvents.push([at,p.coins,held,round(local(p.x)),a?round(local(a.x)):null]);lastGold=p.coins;lastHeld=held;}
    if(at%300===0)snap.push([at,p.coins,held,round(local(p.x)),a?round(local(a.x)):null,a?.side??null]);
    if(s.day>=2){second=[at,round(local(p.x)),p.coins,held,a?round(local(a.x)):null,s.enemies.length];break;}
  }
  assert(second);return {mode,firstBow,second,openingPicks,picks,archerTaxOffers:offer,walletEvents,keyframes:snap};
}
const reference=native.runs[0];assert(reference&&reference.keysCount===338);
for(const r of native.runs){
  assert.equal(r.keysSha256,reference.keysSha256);assert.deepEqual(r.blockOrder,reference.blockOrder);
  assert.deepEqual(r.opening,reference.opening);assert.deepEqual(r.terrainBoundaries,reference.terrainBoundaries);
  assert.deepEqual(r.seedHooks.map(v=>Number(v[5])),[731615947,8283861]);
  assert.equal(r.dawn[0],8202);assert.equal(r.keysCount,338);
}
assert.deepEqual(native.runs.map(r=>r.dawn[3]),[0,0,8]);
assert.deepEqual(native.runs.map(r=>r.archerTaxKingReceipts.length),[0,0,10]);
const out={learningSeed:seed,notes:'三组均以原版新局使用的地图种子开局，逐帧重放相同的338次按键。第一组自行生成全部场景；第二组对齐原机十枚开场金币的横向位置；第三组进一步采用实测的骑手林地边界。动物、居民和后续钱包均独立演算。',
  runs:['new-game','recorded-coins','recorded-coins-and-rider-edges'].map(mode=>run(reference,mode))};
if(process.argv[3])fs.writeFileSync(path.resolve(process.argv[3]),JSON.stringify(out,null,2)+'\n');
else assert.deepEqual(out,require('./固定种子首夜学习版-巡猎结束追币.json'));
for(const r of out.runs)console.log(r.mode,r.firstBow,r.second,r.archerTaxOffers);
