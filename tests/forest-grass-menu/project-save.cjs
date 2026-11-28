'use strict';
const engine='../..';
const layout=require(engine+'/layout.js'),world=require(engine+'/world.js'),transition=require(engine+'/scene-transition.js');
const scatter=require(engine+'/scatter.js'),variants=require(engine+'/scene-variants.js'),regions=require(engine+'/forest-regions.js');
const settings=require(engine+'/variant-settings.js'),blockNodes=require('./block-roster.json'),persist=require('./persistent-settings.json');
const layers=['BackdropFarLayer','BackdropNearLayer','BackgroundFarLayer','BackgroundNearLayer','GameLayer','ForegroundFarLayer','ForegroundNearLayer'];
function build(game,{cameraX=(game.state.player.x-game.center)/40-4}={}){
 const s=game.state, seed=s.seed, hash=Array.from(String(seed)).reduce((n,c)=>Math.imul(n^c.charCodeAt(0),16777619)>>>0,2166136261)||1;
 const {map,random}=layout.sceneLayout(seed,hash),blocks=world.compose(map);
 const clones=transition.cloneSceneBlocks(random,blocks),{objects}=scatter(blocks,random),visual=variants(blocks,objects,random).byScatterIndex;
 const forests=regions.itemsForScene(blocks,objects,visual),forestByIndex=new Map(forests.filter(i=>i.index!=null).map(i=>[i.index,i]));
 const pixel=x=>x*40-clones.worldBounds.left*40,unit=x=>(x-s.campX)/40-4;
 const alive=new Set(s.forestFoliage.map(o=>o.left+':'+o.right)),trees=new Set(s.sites.filter(o=>o.kind==='forest'&&!o.cleared).map(o=>o.x));
 const byLayer=Object.fromEntries(layers.map(k=>[k,[]]));const origin=(blocks.find(b=>b.kind==='keep').start+blocks.find(b=>b.kind==='keep').end)/2;
 function add(layer,kind,x,y,data={},create=-1){byLayer[layer].push({uid:layer+'/'+byLayer[layer].length,prefab:kind,name:kind,x,y,data,create,path:'Level/'+layer+'/'});}
 for(const b of blocks){
   const offset=(b.start-origin)/40-settings.blocks[b.kind].left;
   for(const [layer,nodes] of Object.entries(blockNodes[b.kind]))for(const [label,k,x,y] of nodes){
     if(!k || !persist[k]?.persistObject)continue;
     const kind=persist[k].path.split('/').at(-1);
     add(layer,kind,x+offset,y,kind==='Player'?{Wallet:{coins:s.player.coins}}:{});
     if(kind==='Player')add(layer,'Horse Regular',0,0,{},1);
   }
 }
 for(const o of objects){
   const x=visual[o.index]?.position[0]??o.finalLocalX;
   // Native MainCamera publishes a 20-unit-wide active rectangle. The Fireflies
   // prefab is inactive beyond it and its Persistent component excludes inactive instances.
   if(o.prefab==='Fireflies' && Math.abs(x-cameraX)>10)continue;
   const f=forestByIndex.get(o.index);
   if(f && !(f.prefab==='Tree'?trees.has(pixel(f.x)):alive.has(pixel(f.left)+':'+pixel(f.right))))continue;
   add(o.parentLayer,o.prefab,visual[o.index]?.position[0]??o.finalLocalX,o.finalLocalY);
 }
 const stateGrass=s.fauna.grass.map(c=>unit(c.x)),byX=new Set(stateGrass);
 const fixed=new Set(byLayer.GameLayer.filter(o=>o.name==='Grass').map(o=>o.x));
 const gen=transition.groupForestItems(forests,true);
 const ecology=transition.initializeScene(random,{...clones,...gen});
 const born=new Set(ecology.grassBorn.map(o=>o.x));
 for(const g of ecology.grassBorn)if(byX.has(g.x))add('GameLayer','Grass',g.x,1);
 for(const c of s.coins.filter(c=>c.opening))add('GameLayer','Coin',unit(c.x),c.y);
 for(const x of stateGrass)if(!fixed.has(x)&&!born.has(x))add('GameLayer','Grass',x,1);
 add('GameLayer','Ground',0,0);
 const storage=layers.flatMap(layer=>byLayer[layer]);
 for(const name of ['Director','Blender','Kingdom','Tutorial','Game','Tech Upgrades','Achievements'])storage.push({uid:name,prefab:name,name,x:0,y:0,data:{},create:-1,path:'Managers/'});
 return storage;
}
module.exports={build};
