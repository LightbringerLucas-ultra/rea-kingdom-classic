const assert=require('node:assert/strict');
const zlib=require('node:zlib');
const {decode,makeProjection,project,transfer}=require('../water-surface.js');
const fixture=require('./original-water-material.json');
require('../assets/water.js');
const maps=decode(globalThis.classicWaterMaps);
const {width:w,height:h}=fixture;
const pixels=w*h;
const captured=new Uint8ClampedArray(pixels*4),under=new Uint8ClampedArray(pixels*4);
for(let y=0;y<h;y++)for(let x=0;x<w;x++){
  const fromBottom=h-y-1,at=(y*w+x)*4;
  captured.set([x*2,fromBottom*4,(19*x+33*fromBottom)%256,255],at);
  under.set([...fixture.backdrop,255],at);
}
const geom={textureW:w,textureH:h,bufferW:w,bufferH:h,cropX:0,cropY:0,
  firstU:.5/w,firstV:1-.5/h,stepU:1/w,stepV:-1/h,wrap:false};
for(const shot of fixture.samples){
  const mat={ambient:fixture.ambient,color:fixture.waterColor,slow:fixture.slow,
    fast:fixture.fast,rain:shot.rain};
  const out=makeProjection(w,h),result=new Uint8ClampedArray(pixels*4);
  project(out,maps,geom,mat);transfer(out,captured,under,result,mat);
  const native=zlib.inflateSync(Buffer.from(shot.rgbZlib,'base64'));
  assert.equal(native.length,pixels*3);
  let max=0,sum=0;
  for(let i=0;i<pixels;i++)for(let c=0;c<3;c++){
    const e=Math.abs(native[i*3+c]-result[i*4+c]);max=Math.max(max,e);sum+=e;
  }
  assert(max<=1,'native water output differs by '+max+' at rain '+shot.rain);
  assert(sum/(pixels*3)<.1);
}
console.log('通过原版水面渲染的三组逐像素样本，共 24,576 像素，RGB 各通道最大相差 1。');
