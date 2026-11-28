const assert=require('node:assert/strict');
const Game=require('../game.js');
const native=require('./original-purse-ten.json');
const units=100000,step=.02;
const stats=[];
for(const sample of native.cases){
  const {rate,entries,frames}=sample;
  const g=new Game('ten-at-'+rate),s=g.state;
  // Set the initial fixed-clock phase from the recorded frame boundaries. The
  // subsequent six seconds advance by normal display time, without timing input.
  let low=0,high=step;
  for(let i=0;i<frames.length;i++){
    const t=i/rate,steps=frames[i][0];
    low=Math.max(low,steps*step-t);high=Math.min(high,(steps+1)*step-t);
  }
  assert(high>low);g.updatePurse((low+high)/2);
  let draw=0;
  const update=g.updatePurse;
  g.updatePurse=function(dt){
    const random=g.random;
    g.random=()=>{
      const [,x,deg]=entries[draw++];
      const upper=Math.round((x/.4+.5)*0x1000000);
      return (upper*256+Math.ceil((deg+30)*256/60))/0x100000000;
    };
    try{update.call(g,dt);}finally{g.random=random;}
  };
  // The native observer changed the wallet in LateUpdate on frame zero.
  s.player.coins=10;g.updatePurse(0);
  let previous=0,freeError=0,freeAngle=0,stackError=0,stackAngle=0;
  const deposited=[],enteredBowl=new Set();
  for(let i=0;i<frames.length;i++){
    if(i)g.step(1/rate,{});
    const [,wallet,chips]=frames[i],bag=s.purse.stack;
    assert.equal(s.player.coins,wallet);assert.equal(bag.length,chips.length);
    if(bag.length>previous)deposited.push(i);
    previous=bag.length;
    for(let j=0;j<bag.length;j++){
      const [x,y,rotation]=chips[j].map(n=>n/units);
      const distance=Math.hypot(bag[j].x-x,bag[j].y-y);
      const degrees=Math.abs(((bag[j].angle*180/Math.PI-rotation+180)%360+360)%360-180);
      // Above the rim, the fresh coin cannot yet contact the purse or its pile.
      if(y<.65)enteredBowl.add(j);
      if(enteredBowl.has(j)){
        stackError=Math.max(stackError,distance);stackAngle=Math.max(stackAngle,degrees);
      }else{
        freeError=Math.max(freeError,distance);freeAngle=Math.max(freeAngle,degrees);
      }
    }
  }
  assert.equal(draw,10);assert.equal(s.player.coins,10);
  assert.deepEqual(deposited,entries.map(e=>e[0]));
  assert(freeError<.000012 && freeAngle<.005);
  stats.push({rate,frames:frames.length,freeError,freeAngle,stackError,stackAngle});
}
// Reproduce an ordinary opening using rightward input alone. Resume once while
// the physical pile lags the balance and once after all ten coins have entered.
for(const {rate} of native.cases){
  const g=new Game(7412),runs=[g];let mid=false,full=false,rest=0;
  for(let frame=1;frame<=rate*60;frame++){
    const input=full?{}:{move:1};
    for(const run of runs)run.step(1/rate,input);
    const bag=g.state.purse,amount=g.state.player.coins;
    if(!mid && amount>=3 && bag.stack.length<amount){runs.push(Game.load(g.save()));mid=true;}
    if(!full && amount===10 && bag.stack.length===10){runs.push(Game.load(g.save()));full=true;}
    if(full && ++rest>=rate*5)break;
  }
  assert(mid && full && rest>=rate*5);
  assert.equal(g.state.player.coins,10);assert.equal(g.state.purse.stack.length,10);
  assert(!g.state.coins.some(c=>c.opening));
  for(const resumed of runs.slice(1))assert.deepEqual(JSON.parse(resumed.save()),JSON.parse(g.save()));
}
console.log('通过三个帧率、843 个原机帧的钱包余额和入袋时点，以及自然开场、六次存档续玩的检查。',JSON.stringify(stats));
