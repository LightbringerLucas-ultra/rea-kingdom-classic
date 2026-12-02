// Classic's camera writes its previous 512 x 256 field to a reflection texture.
// The water quad covers its full width, with 64 native pixels from bank to front.
(() => {
  'use strict';
  const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
  const repeat = (i, size) => ((i % size) + size) % size;
  function decode(maps) {
    return ['water_coarse', 'water_fine'].map(name => {
      const [width, height, encoded] = maps[name];
      return {width, height, rgb: Uint8Array.from(atob(encoded), c => c.charCodeAt(0))};
    });
  }
  function makeProjection(width, height) {
    const n = width * height;
    return {width, height, source: new Int32Array(n), alpha: new Float32Array(n),
      tint: new Float32Array(n), glint: new Uint8Array(n)};
  }
  function project(out, maps, geom, material) {
    const [coarse, fine] = maps, {width, height} = out;
    const {rain, color, slow, fast} = material;
    const {textureW, textureH, bufferW, bufferH, cropX, cropY, firstU, firstV, stepU, stepV, wrap} = geom;
    const coarseAmp = .3 * (1-rain), fineAmp = .2 * (1+rain);
    let i = 0;
    for (let y=0; y<height; y++) {
      const v = firstV + y*stepV;
      const coarseRow = repeat(Math.floor(v*coarse.height), coarse.height)*coarse.width;
      const fineRow = repeat(Math.floor(v*fine.height), fine.height)*fine.width;
      const alpha = clamp(8*v, 0, 1);
      const baseV = .28 + .35*v, baseTint = (v+.2)*color[3];
      for (let x=0; x<width; x++, i++) {
        const u = firstU + x*stepU, waveU = 4*(u+.5*v)/(1+v);
        const ca = 3*(coarseRow + repeat(Math.floor((waveU+slow)*coarse.width),coarse.width));
        const fb = 3*(fineRow + repeat(Math.floor((waveU+fast)*fine.width),fine.width));
        const cr=coarse.rgb[ca]/255, cg=coarse.rgb[ca+1]/255;
        const fr=fine.rgb[fb]/255, fg=fine.rgb[fb+1]/255;
        const dx=coarseAmp*(cr-.5)+fineAmp*(fr-.5);
        const dy=coarseAmp*(cg-.5)+fineAmp*(fg-.5);
        let sx=Math.floor(u*textureW+16*dx), sy=Math.floor(baseV*textureH+16*dy);
        if(wrap){sx=repeat(sx,textureW);sy=repeat(sy,textureH);}
        out.source[i]=clamp(textureH-1-sy-cropY,0,bufferH-1)*bufferW + clamp(sx-cropX,0,bufferW-1);
        out.alpha[i]=20*v-cr*fg>=.4 ? alpha : 0;
        out.tint[i]=clamp(baseTint+Math.min(fineAmp,.2)*dy,0,1);
        out.glint[i]=cg*fg>=.9 ? 1 : 0;
      }
    }
  }
  function transfer(out, previous, underlay, result, material) {
    const {rain, ambient, color} = material;
    const reflected = 1-.8*rain, glintGain = .4*(1-rain);
    for(let i=0,j=0;i<out.source.length;i++,j+=4){
      const a=out.alpha[i],f=out.tint[i],src=out.source[i]*4;
      const sourceGain=(1-f)*reflected, ambientGain=(1-f)*(1-reflected)*.5+out.glint[i]*glintGain;
      for(let c=0;c<3;c++){
        const lit=sourceGain*previous[src+c]+255*(f*color[c]+ambientGain*ambient[c]);
        result[j+c]=Math.round((1-a)*underlay[j+c]+a*clamp(lit,0,255));
      }
      result[j+3]=255;
    }
  }
  const api={decode,makeProjection,project,transfer};
  if(typeof module!=='undefined' && module.exports)module.exports=api;
  if(typeof document==='undefined')return;

  let maps;
  function layer(w,h,read=false){
    const canvas=document.createElement('canvas');
    canvas.width=w;canvas.height=h;
    const ctx=canvas.getContext('2d',{willReadFrequently:read});
    ctx.imageSmoothingEnabled=false;
    return ctx;
  }
  // A local-file browser may draw an atlas but disallow reading its pixels.
  // Copy adjacent reflected texels in runs, then combine the same three shader
  // terms on independent pixel masks. No source pixels need to be read here.
  function composeWithCanvas(cache, back, screen, top, mat){
    const {out, reflection, scratch, colorMap, lightMap, alphaMap}=cache;
    const {width:w,height:h}=out;
    const dest=reflection;
    dest.clearRect(0,0,w,h);
    for(let y=0,i=0;y<h;y++){
      for(let x=0;x<w;){
        if(!out.alpha[i]){x++;i++;continue;}
        const src=out.source[i],srcX=src%back.width;
        let len=1;
        while(x+len<w && srcX+len<back.width && out.source[i+len]===src+len && out.alpha[i+len])len++;
        dest.drawImage(back,srcX,Math.floor(src/back.width),len,1,x,y,len,1);
        x+=len;i+=len;
      }
    }
    const r=1-.8*mat.rain;
    for(let i=0,j=0;i<out.source.length;i++,j+=4){
      const f=out.tint[i], cover=1-(1-f)*r;
      const ambientWeight=(1-f)*(1-r)*.5;
      for(let c=0;c<3;c++){
        colorMap.data[j+c]=cover ? 255*(mat.color[c]*f+mat.ambient[c]*ambientWeight)/cover : 0;
        lightMap.data[j+c]=255*mat.ambient[c]*.4*(1-mat.rain);
      }
      colorMap.data[j+3]=cover*255;
      lightMap.data[j+3]=out.glint[i]*255;
      alphaMap.data[j+3]=out.alpha[i]*255;
    }
    for(const [image,mode] of [[colorMap,'source-over'],[lightMap,'lighter'],[alphaMap,'destination-in']]){
      scratch.putImageData(image,0,0);
      dest.globalCompositeOperation=mode;dest.drawImage(scratch.canvas,0,0);
    }
    dest.globalCompositeOperation='source-over';
    screen.drawImage(dest.canvas,0,top);
  }
  function draw(screen,canvas,view,center,time,light,state){
    const w=canvas.width,h=canvas.height;
    const cropX=Math.floor((512-w)/2),cropY=Math.floor((256-h)/2);
    const top=Math.max(0,180-cropY),bottom=Math.min(h,244-cropY);
    if(bottom<=top)return;
    const depth=bottom-top;
    maps??=decode(globalThis.classicWaterMaps);
    let c=view.water;
    if(!c || c.w!==w || c.h!==h || c.state!==state || c.seed!==state.seed || time<c.time){
      c?.gpu?.dispose();
      c=view.water={w,h,state,seed:state.seed,center,time,slow:0,fast:0,read:true,hasFrame:false,
        last:layer(w,h,true),out:makeProjection(w,depth),reflection:layer(w,depth),scratch:layer(w,depth)};
      for(const key of ['colorMap','lightMap','alphaMap','result'])c[key]=c.scratch.createImageData(w,depth);
      c.gpu=globalThis.createClassicWaterGPU?.(w,h,depth,maps);
    }
    const dt=time-c.time,delta=(center-c.center)/160;
    // A new camera view needs its own reflection source immediately.
    if(Math.abs(center-c.center)>w/.8/2)c.hasFrame=false;
    c.slow=repeat(c.slow+.08*dt+delta,1);
    c.fast=repeat(c.fast-.1*(light.wind||0)*dt+delta,1);
    c.time=time;c.center=center;
    const material={rain:clamp(light.rain||0,0,1),color:light.waterColor,ambient:light.ambientColor,slow:c.slow,fast:c.fast};
    const geo={textureW:512,textureH:256,bufferW:w,bufferH:h,cropX,cropY,
      firstU:(cropX+.5)/512,firstV:(top+cropY-180+.5)/64,stepU:1/512,stepV:1/64,wrap:true};
    screen.save();screen.setTransform(1,0,0,1,0,0);
    if(c.gpu){
      try{
        if(!c.hasFrame)c.gpu.capture(canvas);
        if(c.gpu.paint(screen,top,geo,material)){screen.restore();return;}
      }catch(error){if(error.name!=='SecurityError')throw error;}
      c.gpu.dispose();c.gpu=null;c.hasFrame=false;
    }
    project(c.out,maps,geo,material);
    const back=c.last;
    if(!c.hasFrame){
      back.clearRect(0,0,w,h);
      back.drawImage(canvas,0,0);
    }
    if(c.read){
      try{
        const prev=back.getImageData(0,0,w,h), under=screen.getImageData(0,top,w,depth);
        transfer(c.out,prev.data,under.data,c.result.data,material);
        screen.putImageData(c.result,0,top);
      }catch(error){
        if(error.name!=='SecurityError')throw error;
        c.read=false;
      }
    }
    if(!c.read)composeWithCanvas(c,back.canvas,screen,top,material);
    screen.restore();
  }
  function capture(canvas,view){
    const c=view.water;if(!c)return;
    if(c.gpu){
      try{c.gpu.capture(canvas);c.hasFrame=true;return;}
      catch(error){if(error.name!=='SecurityError')throw error;}
      c.gpu.dispose();c.gpu=null;
    }
    c.last.clearRect(0,0,c.w,c.h);
    c.last.drawImage(canvas,0,0);c.hasFrame=true;
  }
  globalThis.classicWaterSurface={draw,capture};
})();
