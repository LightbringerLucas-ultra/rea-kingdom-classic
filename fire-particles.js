/* Particle Playground smoke and fire from the live Classic prefabs, at 32 pixels per unit. */
(() => {
  const data=globalThis.classicFireTiming;
  if(!data || typeof Image==='undefined')return;
  const atlas=new Image();
  atlas.src=globalThis.classicAtlasURL?.('assets/fire-particles.png') ?? 'assets/fire-particles.png';
  const types=['tiny','small','camp'];
  const pending=new WeakMap();
  function begin(g,view){
    pending.set(g,{view,layer:null,lights:[]});
  }
  function emissionLayer(g,pass){
    if(!pass.layer){
      const canvas=pass.view.fireEmission??=document.createElement('canvas');
      if(canvas.width!==g.canvas.width || canvas.height!==g.canvas.height){
        canvas.width=g.canvas.width;canvas.height=g.canvas.height;
      }
      pass.layer=canvas.getContext('2d');
      pass.layer.resetTransform();pass.layer.clearRect(0,0,canvas.width,canvas.height);
      pass.layer.imageSmoothingEnabled=false;
    }
    pass.layer.setTransform(g.getTransform());
    return pass.layer;
  }
  function cover(g,image,...rect){
    const layer=pending.get(g)?.layer;
    if(!layer)return;
    layer.setTransform(g.getTransform());
    layer.globalCompositeOperation='destination-out';
    layer.drawImage(image,...rect);
  }
  function finish(g){
    const layer=pending.get(g)?.layer;
    pending.delete(g);
    if(!layer)return;
    g.save();g.resetTransform();g.globalCompositeOperation='lighter';g.drawImage(layer.canvas,0,0);g.restore();
  }
  function frameAt(track,seconds){
    const ms=Math.round(seconds*1000);
    const phase=((ms%track.period)+track.period)%track.period;
    let lo=0,hi=track.times.length;
    while(lo+1<hi){
      const mid=(lo+hi)>>1;
      if(track.times[mid]>phase)hi=mid;else lo=mid;
    }
    return lo;
  }
  function draw(g,type,x,y,time,scale=1,direction=1,lamp){
    if(!atlas.complete || !atlas.naturalWidth)return false;
    const pass=pending.get(g);
    if(lamp && pass){
      const pos=g.getTransform().transformPoint({x,y});
      pass.lights.push({x:Math.round(pos.x),y:Math.round(pos.y),z:lamp.z,range:lamp.range,power:lamp.power,time});
    }
    const n=frameAt(data.variants[type],time);
    const sx=(n%data.columns)*data.width;
    const sy=(types.indexOf(type)*2*data.rows+Math.floor(n/data.columns))*data.height;
    g.save();g.translate(x,y);g.scale(scale*(direction<0?-1:1),scale);
    g.imageSmoothingEnabled=false;g.globalCompositeOperation='source-over';
    g.drawImage(atlas,sx,sy,data.width,data.height,data.x,data.y,data.width,data.height);
    if(pass)cover(g,atlas,sx,sy,data.width,data.height,data.x,data.y,data.width,data.height);
    const destination=pass?emissionLayer(g,pass):g;
    destination.globalCompositeOperation='lighter';
    destination.drawImage(atlas,sx,sy+data.rows*data.height,data.width,data.height,data.x,data.y,data.width,data.height);
    g.restore();return true;
  }
  globalThis.classicFire={draw,frameAt,begin,cover,finish,lights:g=>pending.get(g)?.lights??[]};
})();
