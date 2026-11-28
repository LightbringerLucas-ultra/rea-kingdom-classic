const assert=require('node:assert/strict');
const Game=require('../game.js');
const evidence=require('./original-hunt-while-gathering.json');
const U=40,dt=1/evidence.fps;

function field(){
  const g=new Game('hunt-while-gathering'),s=g.state;
  g.skipTutorial();g.camp.level=1;
  s.people=[];s.sites=[g.camp];s.animals=[];s.coins=[];s.enemies=[];s.shots=[];
  s.time=.25;s.phase='day';s.kingdomSafe=true;s.player.x=g.center+25*U;
  return g;
}

function rangeSamples(){
  const g=field(),p=g.person('archer',g.center,1);
  const deer={kind:'deer',id:g.id(),hp:2};g.state.animals=[deer];
  // The original controlled method was called with an already selected target.
  p.wildlifeScan={last:g.state.elapsed,members:[deer.id]};
  const failures=[];
  for(const [dx,dy,reachable] of evidence.controlled.samples){
    p.timer=0;p.aim=null;p.volley=null;
    deer.x=p.x+dx*U;deer.y=dy*U;
    g.soldierTick(p,0,dt);
    if(Boolean(p.aim)!==reachable)failures.push([dx,dy,reachable]);
  }
  return failures;
}

// Drive the normal resident update, replaying the target's measured world X.
// This isolates the bow decision from unrelated deer wandering and money drops.
function play(letter){
  const trace=evidence.normal[letter],initial=trace.samples[0],g=field();
  const world=x=>g.center+x*U, p=g.person('archer',world(initial[1]),letter==='A'?1:-1);
  const lastCoin=trace.receipts.at(-1);
  const coin=g.coin(world(lastCoin[4]),0,0,false,0,0);coin.hunt=true;coin.claim=p.id;
  p.coinId=coin.id;p.coinFollow=coin.poolSlot;p.goal=world(initial[3]);p.vx=initial[2]*U;
  const deer={kind:'deer',id:g.id(),hp:2,x:world(initial[4])};g.state.animals=[deer];
  // Both native segments begin after the scanner has selected this deer.
  p.wildlifeScan={last:g.state.elapsed,members:[deer.id]};
  // At 30 fps the displacements show two, two and one 50 Hz steps starting
  // at B1701 or at A1771. A1770 itself is the preceding single-step frame.
  p.fieldStep=letter==='A'?0:2/150;
  p.timer=letter==='A'?dt:0;
  if(letter==='A')p.volley={target:deer.id,left:0};
  let maxX=0,maxV=0;
  const starts=[],releases=[],copies=[g];
  for(const [frame,x,vx,,targetX] of trace.samples.slice(1)){
    for(const game of copies){
      const s=game.state,archer=s.people[0],quarry=s.animals[0];
      quarry.x=world(targetX);s.elapsed+=dt;
      const drawing=Boolean(archer.aim),arrows=s.shots.length;
      game.peopleTick(dt);
      assert.equal(archer.coinId,coin.id);assert.equal(archer.coinFollow,coin.poolSlot);
      if(game===g){
        if(!drawing && archer.aim){assert.equal(archer.aim.target,quarry.id);starts.push(frame);}
        if(s.shots.length>arrows){
          const arrow=s.shots.at(-1);
          assert.equal(arrow.target,quarry.id);assert.equal(arrow.owner,p.id);
          releases.push(frame);
        }
        maxX=Math.max(maxX,Math.abs((archer.x-g.center)/U-x));
        maxV=Math.max(maxV,Math.abs((archer.vx||0)/U-vx));
      }else assert.deepEqual([archer.x,archer.vx,archer.aim,archer.volley,s.shots],
                              [p.x,p.vx,p.aim,p.volley,g.state.shots]);
    }
    if(frame===initial[0]+8)copies.push(Game.load(g.save()));
  }
  return {starts,releases,maxX,maxV,game:g};
}

function verify(){
  const failures=rangeSamples();
  assert.equal(evidence.controlled.samples.length,224);
  assert.equal(failures.length,0,JSON.stringify(failures));
  const A=play('A'),B=play('B');
  assert.deepEqual([A.starts,A.releases],[[1780],[1793]]);
  assert.deepEqual([B.starts,B.releases],[[1716],[1729]]);
  for(const t of [A,B]){assert(t.maxX<=.001,t.maxX);assert(t.maxV<=.001,t.maxV);}
  // Native A picked two deer coins while still following the original P4.
  const receipts=evidence.normal.A.receipts;
  assert.deepEqual(receipts.map(r=>[r[0],r[3]]),[[1801,'Deer(Clone)@-55356'],[1834,'Deer(Clone)@-55356'],[1860,'-']]);
  const game=A.game,archer=game.state.people[0],original=archer.coinId;
  const incidental=game.coin(archer.x,0,0,false,.18*U,0);incidental.hunt=true;
  game.collectForPerson(archer);
  assert.equal(archer.held,1);assert(incidental.taken);assert.equal(archer.coinId,original);assert(archer.volley);
  console.log('通过原机224个猎物射程位置和两段追币过程。A在1780帧再停、1793帧放箭，B在1716帧停、1729帧放箭。');
}
module.exports={rangeSamples,play,verify};
if(require.main===module)verify();
