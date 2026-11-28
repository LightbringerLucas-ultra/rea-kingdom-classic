'use strict';
const assert=require('node:assert/strict');
const Game=require('../game.js');
const evidence=require('./original-travel-cursor.json');
const fs=require('node:fs'),path=require('node:path'),zlib=require('node:zlib'),crypto=require('node:crypto');
const unit=40;
for(const run of evidence.runs){
  const raw=zlib.gunzipSync(fs.readFileSync(path.join(__dirname,'传送选点原机日志',run.name+'.txt.gz')));
  assert.equal(crypto.createHash('sha256').update(raw).digest('hex'),run.sha256);
  const recorded=raw.toString('utf8').split(/\r?\n/).map(line=>line.split('|'));
  const before=new Map(recorded.filter(r=>r[0]==='cursor'&&r[1]==='before').map(r=>[+r[2],r]));
  for(const [frame,axis,x,v,remaining,time] of run.samples){
    const row=before.get(frame);
    assert.deepEqual([axis,x,v,remaining,time],[+row[7],+row[8],+row[10],+row[11],+row[5]]);
  }
  const g=new Game('teleporter-input'),s=g.state;
  g.skipTutorial();
  const place=g.center+run.startX*unit, entrance=g.site('teleporter',place,1);
  s.sites=[g.camp,entrance];s.enemies=[];s.day=1;s.time=.25;
  s.player.x=place+(run.kingX-run.startX)*unit;
  [s.westLimit,s.eastLimit]=evidence.wallCenters.map(x=>g.center+x*unit);
  s.elapsed=s.frameClock=run.startTime;s.accumulator=0;s.payLatch=false;
  s.travel={sourceId:entrance.id,cursorX:place,speed:0,remaining:15};
  const rows=new Map(run.samples.map(r=>[r[0],r]));
  const wall=new Map(run.wallFrames);
  const start=s.player.x,dt=1/run.fps;
  let error=0,velocityError=0,input=0,lastX=place;
  for(let frame=1;frame<=run.endFrame;frame++){
    const row=rows.get(frame);
    if(row)input=row[1];
    const confirm=frame===run.endFrame && run.confirm;
    assert(s.travel,'cursor must remain active until the measured ending frame');
    const travel=s.travel;
    if(row)assert(Math.abs(travel.remaining-row[4])<.0002);
    g.step(dt,{move:input,pay:confirm});
    lastX=travel.cursorX;
    if(wall.has(frame))error=Math.max(error,Math.abs((lastX-place)/unit+run.startX-wall.get(frame)));
    if(row){
      error=Math.max(error,Math.abs((travel.cursorX-place)/unit+run.startX-row[2]));
      if(!confirm && row[6]!=null)velocityError=Math.max(velocityError,Math.abs(travel.speed/unit-row[6]));
    }
  }
  assert.equal(s.travel,null);
  assert(Math.abs((lastX-place)/unit+run.startX-run.endX)<.001,'final cursor position on both edges');
  assert(error<.001,run.name+' cursor position error '+error);
  assert(velocityError<.001,run.name+' velocity error '+velocityError);
  const expected=run.confirm?place+(run.endKingX-run.startX)*unit:start;
  assert(Math.abs(s.player.x-expected)/unit<.0025,'king at confirmed destination or original position');
  if(run.rift)assert(s.sites.some(b=>b.sourceId===entrance.id && Math.abs(b.x-expected)/unit<.0025));
  console.log(run.name,run.endFrame,'frames; max position error',error,'max velocity error',velocityError);
}
