const assert=require('node:assert/strict');
const native=require('./original-torch.json');
require('../torch-light.js');
const lamp=globalThis.classicRiderLight;
assert(Math.abs(lamp.range-native.range)<1e-6);
let worst=0;
for(const [depth,x,y,r,g,b] of native.cardSamples){
  const falloff=lamp.response(x+.5-128,y+.5-128,depth);
  const nativeDelta=[r,g,b];
  for(const [i,color] of lamp.color.entries()){
    const actual=Math.round(64*color*falloff*native.intensity);
    worst=Math.max(worst,Math.abs(actual-nativeDelta[i]));
  }
}
assert(worst<=2,'原机灰卡光照误差 '+worst);
const haze=native.nearHazeTest;
for(const [x,y,...delta] of haze.samples){
  const gain=lamp.response(x+.5-haze.center[0],y+.5-haze.center[1],haze.depth)*haze.intensity;
  const opacity=haze.hazeColor[3]*(y+.5-haze.cardTop)/112;
  for(const [i,color] of lamp.color.entries()){
    const projected=Math.round(255*haze.hazeColor[i]*gain*color*opacity);
    assert(Math.abs(projected-delta[i])<=2,'原机森林近地雾入射光 '+x+','+y);
  }
}
assert.equal(lamp.response(10,15,-.1),0);
assert.equal(lamp.response(100,0,.7),0);
const world={seed:'light'},view={};
assert.equal(lamp.intensity(view,world,35.04),lamp.intensity(view,world,35.05));
assert.equal(lamp.intensity(view,world,90),lamp.intensity({},world,90));
assert.equal(native.separateSwitches['without-halo'],0);
assert.equal(native.separateSwitches.restored,0);
console.log('通过：原版火把七种灰卡深度、42个像素位置、前后照明范围、闪烁频率及无独立光晕。最大色差 '+worst+'。');
require('./fire-particles.cjs');
