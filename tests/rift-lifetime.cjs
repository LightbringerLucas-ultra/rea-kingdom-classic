const path=require('node:path'),assert=require('node:assert/strict');
const {createHash}=require('node:crypto'),{gunzipSync}=require('node:zlib'),{readFileSync}=require('node:fs');
const Game=require(path.resolve(process.argv[2]||path.join(__dirname,'..'),'game.js'));
function observe(phase,partial){
 const g=new Game('rift-expiration'),s=g.state;
 g.skipTutorial();g.camp.level=6;s.time=.25;s.enemies=[];s.waves=[];s.people=[];
 const source=g.site('teleporter',g.center+1200,1);
 s.sites=s.sites.filter(b=>b===source||b===g.camp);
 s.player.x=source.x;s.player.coins=10;
 for(let n=0;n<phase;n++)g.step(1/30,{});
 for(let n=0;n<100&&!s.travel;n++)g.step(1/30,{pay:true});
 assert(s.travel);
 for(let n=0;n<120;n++)g.step(1/30,{move:1});
 g.step(1/30,{pay:true});g.step(1/30,{});
 const rift=s.sites.find(b=>b.sourceId===source.id);
 assert(rift && !rift.level);
 let age=1,paid=false;
 while(s.sites.includes(rift)&&age<1000){
   ++age;g.step(1/30,{pay:partial&&age>=12&&!paid});
   if(s.player.coins===8)paid=true;
 }
 assert.equal(paid,partial);
 return {phase,partial,age,wallet:s.player.coins};
}
const results=[0,1,2,3,4,5,6,7].flatMap(p=>[observe(p,false),observe(p,true)]);
if(!process.argv.includes('--measure')){
 const records=JSON.parse(readFileSync(path.join(__dirname,'original-rift-life.json'),'utf8'));
 for(const capture of records){
   const raw=gunzipSync(readFileSync(path.join(__dirname,capture.name+'.txt.gz')));
   assert.equal(createHash('sha256').update(raw).digest('hex'),capture.nativeSHA256);
   const events=raw.toString().split(/\r?\n/).filter(x=>x.startsWith('lifetime|')).map(x=>x.split('|'));
   const gone=events.find(r=>r[3]==='0');
   assert.equal(Number(gone[1]),900);
   const nativeSpent=Number(capture.born[5])-Number(gone[4]);
   for(const sample of results.filter(r=>r.partial===(capture.name==='partial'))){
     assert.equal(sample.age,Number(gone[1]));
     assert.equal(9-sample.wallet,nativeSpent);
   }
 }
}
console.log(JSON.stringify(results));
