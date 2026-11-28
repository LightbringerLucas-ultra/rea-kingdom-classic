const assert=require('node:assert/strict');
const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm');
const runtime=vm.createContext({Image:class {}});
for(const p of ['assets/environment.js','landscape.js']){
  vm.runInContext(fs.readFileSync(path.join(__dirname,'..',p),'utf8'),runtime);
}
const state={day:1,time:-1/24,dayArt:3748,player:{x:0},groves:[{left:-1600,right:0}]};
const rgb=(actual,expected)=>expected.forEach((v,i)=>assert(Math.abs(actual[i]-v)<.001,'原机色值 '+actual+' / '+expected));
const inside=runtime.classicLightAt(state,-800);
rgb(inside.ambientColor,[.225,.241,.303]);rgb(inside.skyTopColor,[.055,.102,.047]);
rgb(inside.skyBottomColor,[.035,.031,.031]);rgb(inside.waterColor,[.091,.091,.091,.953]);
const outside=runtime.classicLightAt(state,0);
rgb(outside.ambientColor,[.382,.382,.382]);rgb(outside.skyTopColor,[.195,.228,.241]);
rgb(outside.skyBottomColor,[.597,.601,.676]);rgb(outside.waterColor,[.254,.265,.237,1]);
rgb(runtime.classicLightAt(state,-4*40).ambientColor,outside.ambientColor);
const middle=runtime.classicLightAt(state,-11*40);
rgb(middle.ambientColor,inside.ambientColor.map((v,i)=>(v+outside.ambientColor[i])/2));
const original=require('./original-environment.json'),data=runtime.classicEnvironment;
assert.equal(data.parameters.length,27);
for(const {previous,current,rows} of original.transitions){
  // The Unity observer supplies a one-second transition with no regional overlay.
  data.days.previous=[[5,5,previous],[8,13,previous],[16,19,previous],[21,23,previous]];
  data.days.current=[[5,5.1,current]];
  for(const row of rows){
    const [elapsed,...values]=row;
    const actual=runtime.classicLightAt({day:2,dayArt:'current',previousDayArt:'previous',
      dayLength:240,time:elapsed/240,player:{x:0},groves:[]});
    for(const [i,target] of values.entries()){
      const key=original.fields[i+1];
      if(Array.isArray(target))rgb(actual[key],target);
      else assert(Math.abs(actual[key]-target)<.001,key+' '+elapsed+': '+actual[key]+' / '+target);
    }
  }
}
const midFog=runtime.classicLightAt({day:2,dayArt:3728,previousDayArt:3739,time:(14-5)/24,groves:[],player:{x:0}});
rgb(midFog.waterColor,[.38039,.38039,.38039,.72549]);
rgb(midFog.ambientColor,[.80047,.80508,.82353,1]);
assert.equal(outside.stars,0);
assert.equal(midFog.stars,0);
console.log('通过：原机昼夜、森林内外色值、35组环境状态、雨转雾的水色、晴夜转阴的星光、雨夜转秋天的三秒退场。');
