const assert=require('node:assert/strict');
const path=require('node:path');
const Game=require(process.argv[2]?path.resolve(process.argv[2]):'../game.js');
const {attempts}=require('./original-eastern-return.json');
const source=attempts.outerretreat, command=source.orders[0];
const row=([,line])=>Object.fromEntries(line.split('|').filter(v=>v.includes('=')).map(v=>{
  const i=v.indexOf('=');return [v.slice(0,i),v.slice(i+1)];
}));
const view=row(command.context['western-front']), census=row(command.context.survey);
const g=new Game('western-return-to-east');g.skipTutorial();
const s=g.state, at=x=>g.center+(Number(x)+4)*40;
s.people=[];s.animals=[];s.enemies=[];s.coins=[];s.shots=[];s.parties=[];s.waves=[];
s.sites=[g.camp];g.camp.level=6;
s.elapsed=100;s.day=Number(census.day);s.time=(Number(census.hour)-5)/24;
s.raidDay=s.day;s.raidSchedule=[];s.kingdomSafe=true;
for(const token of census.walls.split(',')){
  const [,level,x]=token.match(/^Wall(\d+)\(Clone\)@(-?[\d.]+)$/);
  const w=g.site('wall',at(x),Number(level));w.hp=w.maxHp=200;
}
const gates={};
for(const token of view.gates.split(',')){
  const [x,hp,outer]=token.split(':');const side=Number(x)> -4?1:-1;
  const gate=g.site('portal',at(x),1,side);gate.hp=Number(hp);gate.maxHp=100;gate.outerSpawner=outer==='True';
  if(!gate.outerSpawner)gates[Number(x)]=gate;
}
assert.deepEqual(Object.values(gates).map(v=>v.hp),[76,100]);
const formation=row(command.context['army-detail']), rosters={};
for(const token of formation.knights.split(',')){
  const [x,state,count,team]=token.split(':');const side=team==='Right'?1:-1;
  const k=g.person('knight',at(x),side);rosters[side]={k,n:Number(count)};assert.equal(state,'Assemble');
}
for(const token of row(command.context['escort-detail']).archers.split(',')){
  const [x,duty]=token.split(':'),side=Number(x)> -4?1:-1;
  const a=g.person('archer',at(x),side);
  if(duty==='GoToTower')a.station=g.site('tower',at(x),1,side).id;
  if(duty==='FollowKnight'){a.knightId=rosters[side].k.id;a.knightRoster=true;}
}
g.plan();
for(const {k,n} of Object.values(rosters))assert.equal(s.people.filter(a=>a.knightId===k.id).length,n);
assert.equal(rosters[1].n,2);
const flagX=Number(row(command.order).x);
const flag=g.site('standard',at(flagX),1,1);
s.wallBorders={...g.readWallEdges(),calculateIn:0,moveIn:0};
s.wallBorders.outer[1]=flag.x-.75*40;
const expected=command.purse.map(([,n])=>n);s.player.x=flag.x;s.player.coins=expected[0];
const purse=[s.player.coins];assert.equal(g.offer(flag).cost,4);
for(let f=0;f<100 && !s.parties.length;f++){
  g.step(1/30,{pay:true});
  if(purse.at(-1)!==s.player.coins)purse.push(s.player.coins);
}
assert.deepEqual(purse,expected);
assert.equal(s.parties.length,1);assert.equal(s.parties[0].side,1);assert.equal(s.parties[0].portal,gates[106].id);
assert.equal(s.people.filter(a=>a.role==='archer' && a.party===rosters[1].k.party).length,2);
const copy=Game.load(g.save()), savedGate=copy.state.sites.find(b=>b.id===gates[106].id);
let frame=0;
while(frame<4500 && gates[106].hp===76){g.step(1/30);copy.step(1/30);frame++;}
assert.ok(gates[106].hp<76);assert.equal(gates[106].hp,savedGate.hp);assert.equal(gates[166].hp,100);
assert.equal(copy.state.sites.find(b=>b.id===gates[166].id).hp,100);
console.log('原版阵容与门位的受控演练通过。4币东旗，右骑士带2名弓手原地读档后仍于第'+frame+'帧命中东内门，东外门保持100。');
