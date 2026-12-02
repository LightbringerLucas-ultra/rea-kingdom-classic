(() => {
  'use strict';
  // Unit albedo and unit intensity, sampled every two native pixels in the
  // plane of Classic's point light. Its native range is 3.07576 world units.
  const radial=[1.40245,1.40245,1.40245,1.40245,1.40245,1.40245,1.40245,1.33144,
    1.20784,1.09749,.98927,.89116,.80623,.72971,.66367,.60358,.54941,.50246,
    .46046,.42372,.39003,.36053,.33329,.30973,.28719,.26839,.25070,.23463,
    .21951,.20637,.19441,.18276,.17268,.16413,.15409,.14581,.13897,.13276,
    .12448,.12057,.10712,.09235,.07854,.06465,.05304,.04140,.02978,.01990,
    .01095,.00034,0];
  const color=[.9852941,.8509903,.6810121],range=3.07576156;
  function response(dx,dy,depth){
    if(depth<0)return 0;
    const r=Math.sqrt(dx*dx+dy*dy+(32*depth)**2);
    if(r>=range*32)return 0;
    const k=r*.5,i=Math.floor(k);
    return radial[i]+(radial[i+1]-radial[i])*(k-i);
  }
  function intensity(view,world,time){
    const index=Math.max(0,Math.floor(time/.15));
    if(view.torchWorld===world && view.torchTick===index)return view.torchPower;
    if(view.torchWorld!==world){
      let seed=2166136261;
      for(const c of String(world.seed??0))seed=Math.imul(seed^c.charCodeAt(0),16777619);
      view.torchSeed=seed;view.torchWorld=world;
    }
    // Fire.SlowUpdate damps its previous intensity bonus and a new ±0.3 draw
    // by 0.8 every 0.15 s. The visual stream is independent from the campaign.
    let bonus=0;
    for(let k=Math.max(0,index-39);k<=index;k++){
      let h=Math.imul(k+1,0x9e3779b1)^view.torchSeed;
      h=Math.imul(h^(h>>>16),0x21f0aaad);h=Math.imul(h^(h>>>15),0x735a2d97);h=(h^(h>>>15))>>>0;
      bonus=.8*(bonus+.6*h/4294967296-.3);
    }
    view.torchTick=index;view.torchPower=1.56313+bonus;return view.torchPower;
  }
  const masks=new Map();
  function footprint(depth,sourceRange=range){
    const key=depth+':'+sourceRange;
    if(masks.has(key))return masks.get(key);
    const side=sourceRange===range?200:2*Math.ceil(sourceRange*32),values=new Float32Array(side*side);
    const scale=range/sourceRange;
    for(let y=0;y<side;y++)for(let x=0;x<side;x++)
      values[y*side+x]=response((x+.5-side/2)*scale,(y+.5-side/2)*scale,depth*scale);
    masks.set(key,values);return values;
  }
  function add(target,source,view,pose,time,world,depth=.7,sourceRange=range,base=1.56313,daylight=1){
    if(!pose || depth<0 || depth>=sourceRange)return;
    const mask=footprint(depth,sourceRange),side=Math.sqrt(mask.length),half=side/2;
    const left=Math.round(pose.x*.8)-half,top=Math.round(pose.y*.8)-half;
    if(!view.torchCanvas){
      view.torchCanvas=document.createElement('canvas');
      view.torchCanvas.width=view.torchCanvas.height=side;
      view.torchContext=view.torchCanvas.getContext('2d',{willReadFrequently:true});
    }
    if(view.torchCanvas.width<side)view.torchCanvas.width=view.torchCanvas.height=side;
    const work=view.torchContext;
    work.clearRect(0,0,side,side);work.drawImage(source,-left,-top);
    const image=work.getImageData(0,0,side,side),pixels=image.data;
    const power=(intensity(view,world,time)+base-1.56313)*daylight;
    for(let j=0,i=0;j<mask.length;j++,i+=4){
      if(!pixels[i+3])continue;
      const gain=mask[j]*power;
      pixels[i]*=gain*color[0];pixels[i+1]*=gain*color[1];pixels[i+2]*=gain*color[2];
    }
    work.putImageData(image,0,0);
    target.save();target.globalCompositeOperation='lighter';
    target.drawImage(view.torchCanvas,0,0,side,side,left,top,side,side);target.restore();
  }
  function addBuildings(target,source,view,world,lights,surfaceZ,ambient){
    const grey=.299*ambient[0]+.587*ambient[1]+.114*ambient[2];
    const daylight=Math.max(0,Math.min(1,(.8-grey)*5));
    if(!daylight)return;
    for(const lamp of lights){
      const pose={x:lamp.x/.8,y:lamp.y/.8};
      add(target,source,view,pose,lamp.time,world,surfaceZ-lamp.z,lamp.range,lamp.power,daylight);
    }
  }
  function haze(g,w,ground,shade,base,ambient,group,view,pose,time,world){
    if(!pose || !base[3])return false;
    const side=200,half=side/2,left=Math.round(pose.x*.8)-half,top=Math.round(pose.y*.8)-half;
    const x=w/2-320,y=ground-105,patchX=left/.8,patchY=top/.8;
    const x0=Math.max(x,patchX),x1=Math.min(x+640,patchX+250);
    const y0=Math.max(y,patchY),y1=Math.min(y+140,patchY+250);
    if(x1<=x0 || y1<=y0)return false;
    g.fillStyle=shade;
    g.fillRect(x,y,640,y0-y);g.fillRect(x,y1,640,y+140-y1);
    g.fillRect(x,y0,x0-x,y1-y0);g.fillRect(x1,y0,x+640-x1,y1-y0);
    if(!view.litHaze){
      view.litHaze=document.createElement('canvas');view.litHaze.width=side;view.litHaze.height=side;
      view.hazeContext=view.litHaze.getContext('2d');view.hazeImage=view.hazeContext.createImageData(side,side);
    }
    const pixels=view.hazeImage.data,mask=footprint(1.805),power=intensity(view,world,time);
    for(let row=0,i=0;row<side;row++){
      const alpha=255*base[3]*Math.min(1,Math.max(0,(top+row+.5-y*.8)/112));
      for(let col=0;col<side;col++,i+=4){
        const gain=mask[row*side+col]*power;
        for(let ch=0;ch<3;ch++)pixels[i+ch]=255*base[ch]*(ambient[ch]+gain*color[ch])/Math.max(.001,group[ch]??group);
        pixels[i+3]=alpha;
      }
    }
    view.hazeContext.putImageData(view.hazeImage,0,0);
    g.save();g.beginPath();g.rect(x0,y0,x1-x0,y1-y0);g.clip();
    g.drawImage(view.litHaze,patchX,patchY,250,250);g.restore();
    return true;
  }
  globalThis.classicRiderLight={add,addBuildings,haze,response,intensity,color,range};
})();
