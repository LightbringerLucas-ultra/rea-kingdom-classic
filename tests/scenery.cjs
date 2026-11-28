const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const path = require('node:path');
const root = path.resolve(__dirname,'..');
const atlas = fs.readFileSync(path.join(root,'assets/classic-scenery.png'));
const width=atlas.readUInt32BE(16),height=atlas.readUInt32BE(20);
const runtime = {URL, Image:class {complete=true; naturalWidth=width;},
  document:{currentScript:{src:'file:///study/scenery.js'}}};
vm.createContext(runtime);
for(const file of ['assets/classic-scenery-data.js','scenery.js'])vm.runInContext(fs.readFileSync(path.join(root,file),'utf8'),runtime);
const data=runtime.ClassicSceneryData;
for(const [name,[x,y,w,h]] of Object.entries(data.frames))assert(w>0 && h>0 && x>=0 && y>=0 && x+w<=width && y+h<=height,name);
for(const prefab of Object.values(data.prefabs))for(const [name] of prefab)assert(data.frames[name],name);
for(const [rate,sequence] of Object.values(data.animations)){
  assert(rate>0 && sequence.length>0);
  for(const key of sequence)assert(data.frames[key],key);
}
for(let level=0;level<7;level++)assert(data.prefabs['Castle'+level].length>0);
for(let level=1;level<5;level++)assert(data.prefabs['Wall'+level+' Wreck'].length>0);
assert.equal(data.animations.coin_spin[0],12);
assert.equal(data.animations.fire_small_burn[0],20);
assert.equal(data.animations.trollcave_surface_destroy[0],16);
const draws=[];const context={drawImage(...args){draws.push(args.slice(1));},save(){},restore(){},scale(){},rotate(){},translate(){}};
const state={sites:[],people:[],seed:'test',dayLength:240,elapsed:10};
const at=(q)=>{draws.length=0;assert(runtime.localClassicSite(context,q,0,0,10,state,6));return draws.slice();};
assert(at({kind:'camp',level:6}).length>10);
assert(at({kind:'forest',level:1,id:13}).length>at({kind:'forest',level:0,id:13}).length);
assert.equal(at({kind:'forest',level:1,cleared:true}).length,0);
assert(at({kind:'bow',level:1,stock:4}).length-at({kind:'bow',level:1,stock:0}).length===4);
assert(at({kind:'portal',level:1,open:true}).length>at({kind:'portal',level:1}).length);
for(const kind of ['coin','indicator','crown','crownGlow','bagBack','bagFront','bagClosed','bagCoin']){
  draws.length=0;assert(runtime.localClassicItem(context,kind,10,20,2));assert.equal(draws.length,1,kind);
}
assert.equal(runtime.localClassicItem(context,'invalid',10,20,2),false);
console.log('PASS 原版建筑图集、遮挡状态、道具时序与钱袋各层');
