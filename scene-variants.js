// Classic 1062187. Visual variants are selected after all terrain has been populated.
(() => {
  'use strict';
  const settings=typeof module!=='undefined' && module.exports ? require('./variant-settings.js') : globalThis.classicVariantSettings;
  const f=Math.fround;
  const white=[1,1,1,1];
  function pixel(x){
    const value=f(32*x),floor=Math.floor(value);
    return (value-floor===.5 ? floor+(floor&1) : Math.round(value))/32;
  }
  function sceneObjects(blocks,scattered){
    const keep=blocks.find(b=>b.kind==='keep'),origin=(keep.start+keep.end)/2;
    const layers=Object.fromEntries(settings.layers.map(l=>[l,[]]));
    const counts={};
    for(const block of blocks){
      const shape=settings.blocks[block.kind],start=(block.start-origin)/40-shape.left;
      for(const [parentLayer,children] of Object.entries(shape.layers)){
        for(const child of children){
          const siblingIndex=counts[parentLayer]||0;
          counts[parentLayer]=siblingIndex+1;
          if(!child)continue;
          const [prefab,template,[x,y,z],scaleX]=child;
          layers[parentLayer].push({prefab,template,parentLayer,siblingIndex,scaleX,
            position:[pixel(f(x+start)),pixel(y),z],index:null});
        }
      }
    }
    for(const object of scattered){
      const template=settings.scatter[object.prefab];
      if(template===undefined)throw Error('Unknown scattered prefab '+object.prefab);
      if(template===null)continue;
      layers[object.parentLayer].push({prefab:object.prefab,template,parentLayer:object.parentLayer,
        siblingIndex:object.siblingIndex,index:object.index,scaleX:object.scaleX,
        position:[object.finalLocalX,object.finalLocalY,object.finalLocalZ]});
    }
    return Object.values(layers).flat();
  }

  function randomizeScene(blocks,scattered,random,onComponent){
    const objects=sceneObjects(blocks,scattered),byScatterIndex=new Array(scattered.length).fill(null);
    let components=0;
    for(const o of objects){
      const specs=settings.templates[o.template],nodes=Object.create(null);
      for(const spec of specs){
        if(nodes[spec.path])continue;
        const node={position:spec.path?[...spec.position]:o.position,scaleX:spec.path?spec.scale[0]:o.scaleX};
        if(spec.renderer)Object.assign(node,{...spec.renderer,color:[...spec.renderer.color]});
        nodes[spec.path]=node;
      }
      function pick(spec){
        const node=nodes[spec.path];
        if(!spec.enabled)return;
        if(spec.matchParent){
          let p=spec.path.slice(0,spec.path.lastIndexOf('/'));
          while(!nodes[p] && p)p=p.slice(0,p.lastIndexOf('/'));
          const ancestor=specs.find(s=>s.path===p && s.type==='RandomizeSprite');
          if(!ancestor || ancestor.choices.length!==spec.choices.length)throw Error('Inconsistent sprite hierarchy');
          if(nodes[p].pick==null)pick(ancestor);
          node.pick=nodes[p].pick;node.flip=nodes[p].flip;
        }else{
          node.flip=spec.allowFlip && random.value()<.5 ? -1:1;
          node.pick=random.integer(0,spec.choices.length);
        }
        if(spec.choices.length){
          node.sprite=spec.choices[node.pick];
          if(random.value()<spec.deactivationProbability)node.enabled=false;
          node.flipX=node.flip===-1;
        }
        if(spec.shiftX>0){
          node.position[0]=pixel(f(node.position[0]+random.range(-spec.shiftX,spec.shiftX)));
          node.position[1]=pixel(node.position[1]);
        }
      }
      for(const spec of specs){
        const node=nodes[spec.path],before=onComponent ? random.words[0]|0 : 0;
        if(spec.type==='RandomizeTree'){
          o.front=random.value()<.5;
          const color=o.front ? white:spec.backColor;
          for(const child of Object.values(nodes))if(child.color)child.color=[...color];
          node.position[2]=f((o.front?spec.zFront:spec.zBack)+random.value()*spec.randomOffsetRange);
        }else pick(spec);
        components++;
        if(onComponent)onComponent(o,spec,node,nodes,before,random.words[0]|0);
      }
      o.nodes=nodes;o.root=nodes[''];
      if(o.index!==null)byScatterIndex[o.index]=o;
    }
    return {objects,byScatterIndex,components,words:[...random.words]};
  }
  globalThis.classicRandomizeScene=randomizeScene;
  if(typeof module!=='undefined' && module.exports)module.exports=randomizeScene;
})();
