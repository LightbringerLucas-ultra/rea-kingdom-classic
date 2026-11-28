const assert=require('node:assert/strict'),path=require('node:path'),fs=require('node:fs'),vm=require('node:vm');
const base=path.join(__dirname,'..'),Game=require('../game.js'),fixtures=require('./panorama-views.json');
const context=vm.createContext({Image:class{complete=true;naturalWidth=2048;}});
for(const [key,file] of Object.entries({classicMapLayout:'layout.js',makeClassicWorld:'world.js',classicSceneTransition:'scene-transition.js',classicScatterWorld:'scatter.js',classicRandomizeScene:'scene-variants.js',classicForestRegions:'forest-regions.js'}))context[key]=require(path.join(base,file));
for(const file of ['assets/landscape-data.js','background-trees.js','background-tree-depth.js','landscape.js'])vm.runInContext(fs.readFileSync(path.join(base,file),'utf8'),context);
const scene=context.classicLandscape,terrain=context.classicBackgroundTreeDepth;
const names=/^(backdrop_(rocks|hills)|rocks_big_0[2-5]|hills_0[2-4])$/;
const order=(a,b)=>a[0].localeCompare(b[0])||a[1]-b[1]||a[2]-b[2];
let locations=0,rocks=0,anchors=0;
for(const source of fixtures){
  const game=new Game(source.seed),s=game.state;
  const previous=game.save();
  const rows=[0,1,3].flatMap(i=>Array.from(terrain.panoramaPlacements(scene,s,i,scene.placements[i])).filter(r=>names.test(scene.frames[r[0]][0])).map(r=>[scene.frames[r[0]][0],r[1],r[3],r[4]]));
  const want=source.views[0].rows.map(r=>r.slice(0,4)).sort(order);
  rows.sort(order);
  assert.equal(rows.length,want.length);
  rows.forEach(([name,x,z,sx],i)=>{assert.equal(name,want[i][0]);assert.equal(x,want[i][1]);assert(Math.abs(z-want[i][2])<.000002,name+' depth '+z+' vs '+want[i][2]);assert.equal(sx,want[i][3]);});
  rocks+=rows.length;
  for(const v of source.views){
    const actual=[],[width,height]=v.dimensions,w=width/.8,foot=height/.8/2+(v.height-.875)*40;
    const context2d={save(){},restore(){},translate(x,y){this.xy=[x*.8,y*.8];},scale(sx){this.sx=sx;},drawImage(image,ax,ay){
      const f=scene.frames.find(r=>r[1]===ax&&r[2]===ay);
      if(names.test(f[0])&&this.xy[0]>=0 && this.xy[0]<width)actual.push([f[0],...this.xy,this.sx]);
    }};
    context.drawClassicLandscape(context2d,s.campX+(v.eye+4)*40-w/2,w,foot,s,[0,1,3]);
    const expected=v.rows.filter(r=>r[4]>=0&&r[4]<width).map(r=>[r[0],r[4],r[5],r[3]]);
    assert.deepEqual(actual.sort(order),expected.sort(order),'camera at '+v.eye);
    anchors+=expected.length;locations++;
  }
  assert.equal(game.save(),previous);
  const loaded=Game.load(previous).state;
  for(const i of [0,1,3])assert.deepEqual(terrain.panoramaPlacements(scene,loaded,i,scene.placements[i]),terrain.panoramaPlacements(scene,s,i,scene.placements[i]));
}
const custom=new Game(731615947,context.classicMapLayout.fromSeed(-94728,0)).state;
for(const i of [0,1,3]){
 const rows=scene.placements[i];
 assert.equal(terrain.panoramaPlacements(scene,custom,i,rows),rows);
 assert.equal(terrain.panoramaPlacements(scene,{seed:0},i,rows),rows);
}
console.log('原版三种地图核对通过，'+rocks+' 处远山、岩石与山坡，'+locations+' 个实机镜头，'+anchors+' 个屏内图像锚点。');
