const assert=require('node:assert/strict');
const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm');
const stage=vm.createContext({Image:class{constructor(){this.complete=true;this.naturalWidth=2048;}}});
for(const file of ['assets/landscape-data.js','landscape.js']){
  vm.runInContext(fs.readFileSync(path.join(__dirname,'..',file),'utf8'),stage);
}
const d=stage.classicLandscape;
const expected=['cliff_bg','cliff_cave','cliff_fbg','cliff_fg','cliff_ground'];
const seen=[],ops={save(){},restore(){},translate(){},scale(){},rotate(){},
  drawImage(img,x,y){seen.push(d.frames.find(f=>f[1]===x&&f[2]===y)[0]);}};
const map={width:16000,campX:7600};
for(const [side,eye] of [['CliffLeft',7.22*40],['CliffRight',map.width-(20-12.81)*40]]){
  const items=d.cliffs[side].flat();
  assert.deepEqual(Array.from(items,r=>d.frames[r[0]][0]).sort(),expected);
  assert(items.every(r=>r[4]===(side==='CliffLeft'?-1:1)));
  seen.length=0;stage.drawClassicLandscape(ops,eye-320,640,220,map,[0,1,2,3,4,5,6]);
  assert.deepEqual(seen.filter(n=>n.startsWith('cliff_')).sort(),expected);
}
seen.length=0;stage.drawClassicLandscape(ops,map.campX-320,640,220,map,[0,1,2,3,4,5,6]);
assert(!seen.some(n=>n.startsWith('cliff_')));
for(const key of ['arrow','boulder_0','boulder_1']){
  seen.length=0;stage.drawClassicProjectile(ops,key,10,15,.5);assert.deepEqual(seen,[key]);
}
console.log('通过：两端峭壁各五层原图、朝向与可见范围，以及原版箭矢和两种石弹。');
