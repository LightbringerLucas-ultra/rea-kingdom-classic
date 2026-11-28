const assert=require('node:assert/strict'),path=require('node:path'),fs=require('node:fs'),vm=require('node:vm');
const here=__dirname,game=path.resolve(process.argv[2]||path.join(here,'..'));
const foreground=path.resolve(process.argv[3]||game);
const rows=require('./background-tree-views.json'),Game=require(path.join(game,'game.js'));
const context=vm.createContext({Image:class {complete=true;naturalWidth=2048;}});
for(const [key,file] of Object.entries({classicMapLayout:'layout.js',makeClassicWorld:'world.js',classicSceneTransition:'scene-transition.js',
  classicScatterWorld:'scatter.js',classicRandomizeScene:'scene-variants.js',classicForestRegions:'forest-regions.js'})){
  context[key]=require(path.join(game,file));
}
for(const [root,name] of [[game,'assets/landscape-data.js'],[foreground,'background-trees.js'],[foreground,'background-tree-depth.js'],[foreground,'landscape.js']]){
  vm.runInContext(fs.readFileSync(path.join(root,name),'utf8'),context);
}
const scene=context.classicLandscape,bg=context.classicBackgroundTrees,report=[];
function drawn(state,view){
  const results=[],ops={save(){},restore(){},translate(x,y){this.xy=[x,y];},scale(sx){this.sx=sx;},drawImage(image,x,y){
    const frame=scene.frames.find(f=>f[1]===x&&f[2]===y);if(!frame||!/^trees_bg_/.test(frame[0]))return;
    const [px,py]=this.xy.map(a=>a*.8);
    if(px>=0&&px<view.pixels[0])results.push([frame[0],px,py,this.sx]);
  }};
  const [sw,sh]=view.pixels,w=sw/.8,h=sh/.8,eye=state.campX+(view.eye+4)*40,foot=h*.5+(view.height-.875)*40;
  context.drawClassicLandscape(ops,eye-w*.5,w,foot,state,[3]);return results;
}
function tally(rows){const out=new Map();for(const r of rows){const k=JSON.stringify(r);out.set(k,(out.get(k)||0)+1);}return out;}
function diffs(left,right){return [...left].flatMap(([k,n])=>Array(Math.max(0,n-(right.get(k)||0))).fill(k));}
for(const raw of rows){
  const model=new Game(raw.seed),state=model.state;
  for(let n=0;state.intro.stage!=='ride';n++){assert(n<600);model.step(1/30,{move:1});}
  let next=0;
  for(const view of raw.views){
    while(next<view.frame){model.step(1/30,{move:1});next++;}
    const snapshot=model.save();
    const want=[...view.sprites].sort((a,b)=>b[2]-a[2]).map(r=>[r[0],r[3],r[4],r[5]]),actual=drawn(state,view);
    assert.equal(model.save(),snapshot);
    const missing=diffs(tally(want),tally(actual)),extra=diffs(tally(actual),tally(want));
    const old=drawn({campX:state.campX,width:state.width},view),oldMisses=diffs(tally(want),tally(old)).length;
    const saved=Game.load(model.save()).state;assert.deepEqual(drawn(saved,view),actual);
    const legacy=JSON.parse(model.save());delete legacy.generatedBackgroundTrees;
    for(const plant of legacy.forestFoliage)delete plant.backgroundTree;
    assert.deepEqual(drawn(Game.load(legacy).state,view),old);
    assert.deepEqual(drawn({...saved,forestFoliage:[]},view),[]);
    assert.deepEqual(missing,[]);assert.deepEqual(extra,[]);
    const depthBand=r=>r[0].includes('trunk')?'trunk':'leaves';
    assert.deepEqual(actual.map(depthBand),want.map(depthBand));
    const matchingDrawIndex=actual.filter((row,i)=>JSON.stringify(row)===JSON.stringify(want[i])).length;
    assert.deepEqual(actual,want,'background tree paint order');
    report.push({seed:raw.seed,frame:view.frame,eye:view.eye,native:want.length,model:actual.length,missing,extra,oldMisses,matchingDrawIndex});
  }
}
const external=new Game(731615947,context.classicMapLayout.fromSeed(-94728,0)),legacyLayout=Game.load(external.save()).state;
const originalRows=bg.placements(scene,legacyLayout);
assert.equal(context.classicBackgroundTreeDepth.placements(originalRows,legacyLayout),originalRows);
console.log('通过十二处镜头中 '+report.reduce((n,row)=>n+row.native,0)+' 个背景树图层的精灵、屏幕坐标、镜像及遮挡顺序。');
