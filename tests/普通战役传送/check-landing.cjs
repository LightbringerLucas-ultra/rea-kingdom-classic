// A first observed point identifies the unknown 50 Hz physics phase. Later points are held out.
const path=require('node:path'),fs=require('node:fs'),zlib=require('node:zlib'),assert=require('node:assert/strict');
const Game=require(path.resolve(process.argv[2]||path.join(__dirname,'../..'),'game.js'));
const data=path.resolve(process.argv[3]||(fs.existsSync(path.join(__dirname,'quietnight-events.txt.gz'))?__dirname:path.join(__dirname,'deliverable')));
for(const name of ['quietnight','quiettimber','onsite']){
  const rows=zlib.gunzipSync(fs.readFileSync(path.join(data,name+'-events.txt.gz'))).toString().trim().split(/\r?\n/).map(r=>r.split('|'));
  const rate=Number(rows.find(r=>r[0]==='cadence')[1]),start=rows.find(r=>r[0]==='native'&&r[2]==='Initialize');
  const fall=rows.find(r=>r[0]==='native'&&r[2]==='CreatedByTeleporter');
  const from=Number(start[1]),x=Number(start[4]),king=Number(start[5].split('=')[1]);
  const keys=new Map(rows.filter(r=>r[0]==='key').map(r=>[Number(r[1]),[Number(r[2]),r[3]==='True']]));
  const aims=new Map(rows.filter(r=>r[0]==='aim').map(r=>[Number(r[1]),Number(r[2])]));
  const solutions=[];
  for(const phase of [0,1/150,2/150]){
    const g=new Game('native-walk'),s=g.state;
    g.skipTutorial();const entry=g.site('teleporter',g.center+x*40,1);
    s.sites=[g.camp,entry];s.people=[];s.waves=[];s.enemies=[];s.time=.25;
    s.player.x=g.center+king*40;s.player.coins=Number(start[6].split('=')[1]);
    s.travel={sourceId:entry.id,cursorX:entry.x,speed:0,remaining:15,physicsRemainder:phase};
    const errors=[];let key=[0,false];
    for(let f=from+1;f<=Number(fall[1]);f++){
      key=keys.get(f)||key;g.step(1/rate,{move:key[0],pay:key[1]});
      if(aims.has(f))errors.push((s.travel.cursorX-g.center)/40-aims.get(f));
    }
    const landed=(s.player.x-g.center)/40;
    const rift=s.sites.find(site=>site.sourceId===entry.id);
    assert(rift && !s.travel && rift.x===s.player.x);
    solutions.push({phase,errors,landed,landingError:landed-Number(fall[4])});
  }
  solutions.sort((a,b)=>Math.abs(a.errors[0])-Math.abs(b.errors[0]));
  assert.equal(rate,15);
  assert(Math.abs(solutions[0].errors[0])<.00005);
  assert(solutions[0].errors.slice(1).every(error=>Math.abs(error)<.00005));
  assert(Math.abs(solutions[0].landingError)<.00005);
  console.log(JSON.stringify({name,rate,solutions}));
}
