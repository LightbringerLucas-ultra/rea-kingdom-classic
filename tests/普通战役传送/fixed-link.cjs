const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const Game=require(path.resolve(process.argv[2]||path.join(__dirname,'../..'),'game.js'));
const file=process.argv[3]||path.join(__dirname,'harvestreserve.json');
const native=JSON.parse(fs.readFileSync(file,'utf8'));
const link=native.nativeEvents.find(r=>r[2]==='Link');
const trip=native.nativeEvents.find(r=>r[2]==='TeleportPlayer');
const fee=native.nativeEvents.find(r=>r[1]===trip[1]&&r[2]==='Pay');
const sourceX=Number(fee[4]),exitX=Number(link[4]),unit=40;
const g=new Game('fixed-link-native-wallet'),s=g.state;
g.skipTutorial();g.camp.level=6;s.stone=true;s.time=.16;s.enemies=[];s.waves=[];s.people=[];
const source=g.site('teleporter',g.center+sourceX*unit,1);
const rift=g.site('teleporter',g.center+exitX*unit,0);
s.sites=[g.camp,source,rift];rift.sourceId=source.id;rift.expires=s.elapsed+30;
s.player.x=rift.x;s.player.coins=7;
g.person('builder',rift.x-2*unit,1);
const dt=1/30;
function until(check,controls,seconds,description){
  for(let n=0;n<seconds/dt;n++){if(check())return n;g.step(dt,controls());}
  assert(check(),description);
}
until(()=>!!rift.linked,()=>({pay:true}),5,'five coins should commission the permanent exit');
g.step(dt,{});
assert.equal(s.player.coins,2);assert.equal(source.linked,rift.id);
assert(g.offer(source).disabled);
until(()=>Math.abs(s.player.x-source.x)<unit*.3,()=>({move:Math.sign(source.x-s.player.x)}),15,'reach the entrance');
until(()=>rift.level&&!rift.build&&!g.offer(source).disabled,()=>({}),100,'builder completes the second entrance and the link opens');
until(()=>s.player.coins===1&&Math.abs(s.player.x-rift.x)<unit*.01,()=>({pay:true}),4,'forward trip');
assert(!s.travel);
const forward={from:sourceX,to:(s.player.x-g.center)/unit,wallet:s.player.coins};
assert(Math.abs(forward.to-Number(trip[4]))<.00001);
g.step(dt,{});
until(()=>!g.offer(rift).disabled,()=>({}),75,'return cooldown');
until(()=>s.player.coins===0&&Math.abs(s.player.x-source.x)<unit*.01,()=>({pay:true}),4,'return trip');
assert(!s.travel);
console.log(JSON.stringify({forward,back:{from:exitX,to:(s.player.x-g.center)/unit,wallet:s.player.coins}}));
