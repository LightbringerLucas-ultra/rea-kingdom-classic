const assert=require('node:assert/strict');
const {focus,displayed}=require('../camera-follow.js');
const original=require('./original-camera-follow.json');
const view={};
const state={intro:{stage:'waiting'},player:{dir:1,x:0},elapsed:0,tutorialDone:false};
let maxRawError=0, maxLeadError=0, differentPixels=0;
const end=original.events.find(e=>e.action==='end-intro').frame;
for(const row of original.frames){
  const frame=Object.fromEntries(original.columns.map((key,i)=>[key,row[i]]));
  const expected=Object.fromEntries(original.stateColumns.map((key,i)=>[key,frame.post[i]]));
  const riding=frame.target==='Player(Clone)';
  state.intro.stage=riding?'ride':frame.frame>=end?'pan':'waiting';
  if(!riding)state.intro.cameraX=40*frame.observedTargetX;
  state.player.x=40*frame.playerX;
  state.player.dir=frame.playerDir;
  state.elapsed=frame.time;
  const position=focus(view,state,false,null)/40;
  maxRawError=Math.max(maxRawError,Math.abs(expected.rawX-position));
  maxLeadError=Math.max(maxLeadError,Math.abs(expected._leadOffset-view.follow.lead));
  view.displayedCenter=displayed(position,expected.shakeX);
  if(view.displayedCenter!==expected.cameraX)differentPixels++;
  if(frame.frame>=end && !riding)assert.equal(position,-59,'the view moves during the initial hold');
}
assert(maxRawError<.001,`raw camera position differed by ${maxRawError} units`);
assert(maxLeadError<.001,`camera lead differed by ${maxLeadError} units`);
assert.equal(differentPixels,0,'with the same measured shake, all camera X positions should agree');
console.log('通过原版开场相机 '+original.frames.length+' 帧，最大位置差 '+maxRawError.toFixed(6)+
  ' 个世界单位；输入实测震动后，所有帧的显示横坐标一致。');
