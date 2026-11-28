const assert=require('node:assert/strict');
const fs=require('node:fs'),vm=require('node:vm'),path=require('node:path');
const root=path.resolve(__dirname,'..');
const runtime={Image:class {complete=true;naturalWidth=132;}};
vm.createContext(runtime);
for(const name of ['assets/fire-timing.js','fire-particles.js','assets/classic-scenery-data.js']){
  vm.runInContext(fs.readFileSync(path.join(root,name),'utf8'),runtime);
}
const meta=runtime.classicFireTiming,draw=runtime.classicFire.draw;
const img=fs.readFileSync(path.join(root,'assets/fire-particles.png'));
assert.equal(img.readUInt32BE(16),meta.columns*meta.width);
assert.equal(img.readUInt32BE(20),6*meta.rows*meta.height);
for(const [row,key] of ['tiny','small','camp'].entries()){
  const track=meta.variants[key];assert.equal(track.times.length,72);
  for(const [i,ms] of track.times.entries()){
    assert(i===0 || ms>track.times[i-1]);
    for(const shift of [0,track.period])assert.equal(runtime.classicFire.frameAt(track,(ms+shift)/1000),i);
    const calls=[];
    const g={save(){},translate(){},scale(){},restore(){},
      drawImage(image,...rect){calls.push([this.globalCompositeOperation,...rect]);}};
    assert(draw(g,key,0,0,ms/1000));
    const y=(row*2*meta.rows+Math.floor(i/meta.columns))*meta.height;
    assert.deepEqual(calls[0],['source-over',i%meta.columns*meta.width,y,meta.width,meta.height,meta.x,meta.y,meta.width,meta.height]);
    assert.deepEqual(calls[1],['lighter',i%meta.columns*meta.width,y+meta.rows*meta.height,meta.width,meta.height,meta.x,meta.y,meta.width,meta.height]);
  }
}
const prefabs=runtime.ClassicSceneryData.prefabs;
const emitters=name=>prefabs[name].filter(p=>p[6].includes('f')).map(p=>p[7]).join(',');
assert.equal(emitters('Castle1'),'0.55');assert.equal(emitters('Beggar Camp'),'0.5');
assert.equal(emitters('Farmhouse2'),'0.5,0.25,0.25');assert.equal(emitters('Tower1'),'0.25');
console.log('通过：三类原版火焰共 216 个采样时刻，烟层、发光层、各类建筑火点尺寸和循环边界。');
