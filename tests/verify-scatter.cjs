const assert=require('node:assert/strict'),crypto=require('node:crypto'),path=require('node:path');
const hash=a=>crypto.createHash('sha256').update(JSON.stringify(a)).digest('hex');
const bits=new DataView(new ArrayBuffer(4));
function floatBits(v){bits.setFloat32(0,v,true);return bits.getInt32(0,true);}
function row(o){return [o.prefab,o.parentLayer,o.siblingIndex,o.scaleX,o.word,...[o.localX,o.localY,o.localZ,o.finalLocalX,o.finalLocalY,o.finalLocalZ,o.x,o.y,o.z].map(floatBits)];}
{
  const game=path.resolve(process.argv[2]||path.join(__dirname,'..'));
  const standalone=path.resolve(process.argv[3]||game);
  const {MapRandom,generate}=require(path.join(game,'layout.js')),scatter=require(path.join(standalone,'scatter.js'));
  const fixture=require('./scatter-native.json');
  let total=0;
  for(const c of fixture.cases){
    const rng=new MapRandom(c.seed);for(let n=0;n<129;n++)rng.next();
    const map=generate(rng);
    const alias={portals:'portal',chests:'chest',villages:'village',clearings:'clearing'};
    const ordered=Object.entries(map).flatMap(([key,weights])=>[weights].flat().map(w=>[alias[key]||key,w])).sort((a,b)=>a[1]-b[1]).map(x=>x[0]);
    assert.deepEqual(ordered,c.blocks);
    let left=0;const blocks=ordered.map(kind=>{const start=left;left+=fixture.widths[kind]*40;return {kind,start,end:left};});
    for(let n=0;n<100;n++)rng.next();assert.equal(rng.words[0]|0,c.start);
    const result=scatter(blocks,rng);assert.equal(rng.words[0]|0,c.end);
    for(const [i,[prefab,layer,count,rejected,word,census]] of c.groups.entries()){
      const stage=result.stages[i],objects=result.objects.slice(stage.first,stage.first+stage.count);
      assert.equal(stage.prefab,prefab);assert.equal(stage.count,count);assert.equal(stage.rejected,rejected);
      assert.equal(stage.start[0]|0,word);assert.equal(hash(objects.map(row)),census,prefab+' / '+c.seed);
      if(count)assert.equal(objects[0].parentLayer,layer);total+=count;
    }
  }
  console.log(fixture.cases.length+' 个新局，'+total+' 件物件，逐个核对生成次序、父层及兄弟序、镜像、随机字和 9 个单精度坐标。');
}
module.exports={hash,row};
