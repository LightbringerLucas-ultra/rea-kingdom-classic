/* Verify every active randomizer in six isolated original new games. The native
   fixture digest covers order, random words, coordinates, chosen sprites, color,
   visibility and flips, including the seven color writes of each foreground tree. */
const path=require('node:path'),fs=require('node:fs'),assert=require('node:assert/strict'),crypto=require('node:crypto');
const native=require('./original-scene-variants.json');
const source=path.resolve(process.argv[2]||path.join(__dirname,'..'));
const {MapRandom}=require(path.join(source,'layout.js'));
const scatter=require(path.join(source,'scatter.js'));
const variants=require(path.join(source,'scene-variants.js'));
const settings=require(path.join(source,'variant-settings.js'));
let count=0;
for(const c of native.cases){
  const origin=c.blocks[0][1];
  const blocks=c.blocks.map(([kind,start,width])=>({kind,start:(start-origin)*40,end:(start+width-origin)*40}));
  const rng=new MapRandom(c.seed);rng.words.splice(0,4,...c.beforeScatter);
  const scattered=scatter(blocks,rng);
  assert.deepEqual(rng.words,c.beforeScene,'scatter, seed '+c.seed);
  const digest=crypto.createHash('sha256'),classes={};
  const result=variants(blocks,scattered.objects,rng,(o,spec,node,nodes,before,after)=>{
    const root='/'+settings.layers.indexOf(o.parentLayer)+':'+o.parentLayer+'/'+o.siblingIndex+':'+o.prefab+'(Clone)';
    const sprite=spec.type==='RandomizeSprite';
    const renderer=node.color?[node.sprite,node.enabled,node.flipX,node.flipY,...node.color]:null;
    const colors=sprite?null:Object.entries(nodes).filter(([,n])=>n.color).map(([key,n])=>[key,...n.color]);
    const row=[root+spec.path,spec.type,before,after,node.position,sprite?node.pick:null,sprite?node.flip:null,renderer,colors];
    digest.update(JSON.stringify(row)+'\n');classes[spec.type]=(classes[spec.type]||0)+1;
    count++;
  });
  assert.equal(result.components,c.components);assert.equal(result.objects.length,c.objects);
  assert.deepEqual(classes,c.classes);assert.deepEqual(result.words,c.afterScene);
  assert.deepEqual(rng.words,c.afterScene);assert.equal(digest.digest('hex'),c.digest,'scene, seed '+c.seed);
  for(const [prefab,expected] of Object.entries(c.examples)){
    const root=result.byScatterIndex[scattered.objects.find(o=>o.prefab===prefab).index].root;
    assert.deepEqual([root.sprite,root.flipX],expected);
  }
}
console.log('Original scene variants matched:',native.cases.length,'seeds,',count,'component calls.');
