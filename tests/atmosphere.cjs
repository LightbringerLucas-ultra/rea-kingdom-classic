const assert=require('node:assert/strict');
const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm');
const samples=[],gradients=[],context=vm.createContext({
  Image:class{},drawClassicAirSprite(g,frame,color,x,y,scale,dir,alpha){samples.push({frame,color,x,y,scale,dir,alpha});}
});
for(const f of ['assets/heaven-data.js','assets/environment.js','landscape.js','fog.js']){
  vm.runInContext(fs.readFileSync(path.join(__dirname,'..',f),'utf8'),context);
}
const g={
  createLinearGradient(x,top,xx,bottom){
    const stops=[];
    gradients.push({top,bottom,stops});
    return {addColorStop(pos,rgba){stops.push([pos,rgba]);}};
  },
  fillRect(x,y,width,height){assert.deepEqual([x,y,width,height],[0,95,640,140]);}
};
for(const [day,art,hour,fogs,mists,haze] of [[1,3748,4,30,12,.578],[2,3728,14,30,3,.84314]]){
  const world={seed:467,day,dayArt:art,previousDayArt:art,groves:[],time:(hour-5)/24,player:{x:0}};
  const light=context.classicLightAt(world);
  assert.equal(light.hazeColor[3],haze);
  gradients.length=0;samples.length=0;
  const rear=context.drawClassicAtmosphere(g,640,200,0,120.25,light,world,'rear');
  assert.equal(gradients.length,2);
  assert.deepEqual(gradients.map(({top,bottom})=>[top,bottom]),[[95,235],[95,235]]);
  assert(gradients.every(gr=>gr.stops[0][1].endsWith(',0)') && gr.stops[1][1].endsWith(','+haze+')')));
  assert.equal(rear.items.filter(c=>c.kind==='fog').length,fogs);
  assert.equal(rear.items.filter(c=>c.kind==='mist').length,mists);
  assert(samples.some(p=>p.frame.startsWith('mist_')));
  assert(samples.every(p=>p.frame.startsWith('mist_') && p.scale===1 && p.y>160 && p.y<220));
  samples.length=0;
  const front=context.drawClassicAtmosphere(g,640,200,0,120.25,light,world,'front');
  assert.equal(front,rear);
  assert.equal(gradients.length,2);
  assert(samples.length>2);
  assert(samples.every(p=>context.classicHeaven[p.frame] && p.frame.startsWith('fog_') && p.scale===2 && p.alpha>0 && p.alpha<=1));
  assert(front.items.filter(p=>p.kind==='fog').every(p=>p.z>=-5 && p.z<=-2 && p.y>=-2 && p.y<=.53));
  assert(front.items.filter(p=>p.kind==='mist').every(p=>p.z>=1.5 && p.z<=4.5 && p.ends-p.born===12));
  const before=front.items.map(p=>p.x);
  context.drawClassicAtmosphere(g,640,200,40,120.25,light,world,'front');
  for(const [i,p] of front.items.entries()){
    assert(Math.abs(((before[i]-p.ratio+48)%32-16)-p.x)<1e-7);
  }
}
assert.equal(Object.keys(context.classicHeaven).filter(k=>k.startsWith('fog_')).length,4);
assert.equal(Object.keys(context.classicHeaven).filter(k=>k.startsWith('mist_')).length,3);
const native=require('./original-atmosphere.json');
const forestDawn={day:1,dayArt:3748,time:-1/24,groves:[{left:-1600,right:1600}],player:{x:0}};
const forest=context.classicLightAt(forestDawn);
for(const key of ['ambientColor','fogColor','mistColor','hazeColor']){
  for(const [i,v] of native[key].entries())assert(Math.abs(forest[key][i]-v)<.001);
}
for(const key of ['fogDensity','mistDensity','rain'])assert(Math.abs(forest[key]-native[key])<.001);
const observed=context.drawClassicAtmosphere(g,640,200,0,29.5,forest,forestDawn,'front');
for(const kind of ['fog','mist'])assert.equal(observed.items.filter(p=>p.kind===kind).length,native.renderers[kind]);
const rainWorld={day:2,dayArt:3729,previousDayArt:3729,time:(14-5)/24,groves:[],player:{x:0}};
assert(Math.abs(context.classicLightAt(rainWorld).rain-.657)<1e-6);
assert.equal(context.classicLightAt({...rainWorld,groves:[{left:-1000,right:1000}]}).rain,context.classicLightAt(rainWorld).rain);
assert.equal(context.classicLightAt({...rainWorld,day:1,dayArt:3748,time:-1/24}).rain,0);
Object.assign(rainWorld,{day:3,previousDayArt:3729,dayArt:3744});
assert.equal(context.classicLightAt(rainWorld).rain,0);
Object.assign(rainWorld,{day:4,previousDayArt:3744});
assert.equal(context.classicLightAt(rainWorld).rain,0);
console.log('通过：清晨与雾日各两层地雾、独立前景雾及林间薄雾密度、风景视差、降雨状态继承。');
