/* Hand-drawn pixel scenery for the study build. Game coordinates are in ground pixels. */
(() => {
  'use strict';
  const views = new WeakMap();
  const round = Math.round;
  const hash = n => { const h = Math.sin(n * 127.1 + 311.7) * 43758.5453; return h - Math.floor(h); };
  const between = (n, a, b) => Math.max(a, Math.min(b, n));
  let ambientMatrix,previousAmbient;
  function ambientFilter(rgb){
    if(!ambientMatrix){
      const ns='http://www.w3.org/2000/svg',svg=document.createElementNS(ns,'svg');
      svg.setAttribute('width','0');svg.setAttribute('height','0');svg.style.position='absolute';
      svg.setAttribute('aria-hidden','true');
      const filter=document.createElementNS(ns,'filter');filter.id='classic-surface-ambient';
      filter.setAttribute('color-interpolation-filters','sRGB');
      ambientMatrix=document.createElementNS(ns,'feColorMatrix');
      filter.append(ambientMatrix);svg.append(filter);document.body.append(svg);
    }
    const values=rgb.slice(0,3).map(n=>n.toFixed(5));
    const key=values.join(',');
    if(previousAmbient!==key){
      ambientMatrix.setAttribute('values',values[0]+' 0 0 0 0 0 '+values[1]+' 0 0 0 0 0 '+values[2]+' 0 0 0 0 0 1 0');
      previousAmbient=key;
    }
    return 'url(#classic-surface-ambient)';
  }
  const pricePixel=n=>Math.round(n*.8)/.8;
  function priceOpacity(view,site,tx,clock) {
    let mark=view.priceMark;
    if(!site){view.priceMark=null;return 0;}
    if(!mark || mark.site!==site || clock<mark.start)
      mark=view.priceMark={site,start:clock,phase:null,opacity:1,frozen:false};
    const phase=tx?.id===site.id?tx.phase:null;
    if(phase==='paying' && mark.phase!=='paying'){
      mark.start=clock;mark.frozen=false;mark.phase=phase;
      return mark.opacity;
    }
    if(phase==='complete')mark.frozen=true;
    if(!mark.frozen)mark.opacity=Math.max(.2,1-.1*(clock-mark.start));
    mark.phase=phase;
    return mark.opacity;
  }
  function floatingPriceCoin(view,s,site,tx,index,slot,clock,dt) {
    const flight=tx?.flights?.[index];
    let at=slot,behind=false;
    if(flight){
      const starts=view.priceFlights??=new WeakMap();
      if(!starts.has(flight))starts.set(flight,clock-flight.at<=dt+1e-6?clock:flight.at);
      const distance=Math.hypot((flight.endX??slot.x)-flight.x,(flight.endY??slot.y)-flight.y);
      // The flight uses the 3D world distance, even though the road and farm are drawn side-on.
      const depth=site.z??(site.kind==='bow'?1.49:site.kind==='farm'?-.03:undefined);
      const dz=depth===undefined?0:40*(depth-(s.player.z??1.005));
      const durationScale=distance/Math.hypot(distance,dz)||1;
      const elapsed=flight.at+(clock-starts.get(flight))*durationScale;
      at=globalThis.classicTenderCoinPosition(flight,slot,elapsed);
      if(depth!==undefined && distance){
        const remaining=Math.hypot(at.x-slot.x,at.y-slot.y)/distance;
        behind=-dz*remaining>.005*40;
      }
    }
    return {x:at.x,y:at.y,behind};
  }
  function drawPriceCoin(g,at,cam,ground) {
    const x=pricePixel(at.x-cam),y=pricePixel(ground-at.y);
    if(!globalThis.localClassicItem?.(g,'coin',x,y,0))box(g,x-2,y-4,4,4,gold);
  }
  const box = (g, x, y, w, h, c) => { g.fillStyle = c; g.fillRect(round(x), round(y), round(w), round(h)); };
  function poly(g, points, color) {
    g.fillStyle = color;
    g.beginPath();
    for (let i = 0; i < points.length; i += 2) {
      if (i === 0) g.moveTo(round(points[i]), round(points[i + 1]));
      else g.lineTo(round(points[i]), round(points[i + 1]));
    }
    g.closePath(); g.fill();
  }
  function stroke(g, x1, y1, x2, y2, width, color) {
    // A chain of square pixels retains a hard edge on diagonals, even at low zoom.
    const steps = Math.max(Math.abs(round(x2 - x1)), Math.abs(round(y2 - y1)), 1);
    for (let k = 0; k <= steps; k++) box(g, x1 + (x2 - x1) * k / steps, y1 + (y2 - y1) * k / steps, width, width, color);
  }
  function rgb(hex) {
    const n = parseInt(hex.slice(1), 16);
    return [n >> 16, n >> 8 & 255, n & 255];
  }
  function mix(a, b, t) {
    return 'rgb(' + a.map((x, i) => round(x + (b[i] - x) * t)).join(',') + ')';
  }
  const rays = [
    // zenith, horizon, distant mountain, mountain, far pine, close pine, turf, water
    [0, '#59627d','#f7b17d','#ad8996','#877d91','#706f82','#4b6767','#919361','#364f5c'],
    [.13, '#719fb3','#f4d5a5','#b9bbc0','#879fad','#688d90','#436e70','#929c62','#46717a'],
    [.52, '#6c9fb5','#f5daae','#b7bcca','#889fae','#668c8d','#406c6a','#909c60','#426f77'],
    [.625, '#725f83','#ffa877','#bc8c95','#947b92','#816d80','#545e68','#9e8961','#574f69'],
    [.6875, '#232843','#947b92','#746f89','#5d627e','#47556e','#314959','#636d57','#343f59'],
    [.78, '#151d37','#646987','#555b77','#404d68','#31435a','#203a47','#536351','#263850'],
    [.92, '#222942','#777793','#646580','#4e5872','#3c4d62','#293f4e','#5a6250','#303e53'],
    [1, '#59627d','#f7b17d','#ad8996','#877d91','#706f82','#4b6767','#919361','#364f5c']
  ].map(([t, ...colors]) => [t, ...colors.map(rgb)]);
  function palette(t) {
    let i = 0;
    while (i < rays.length - 2 && t > rays[i + 1][0]) i++;
    const a = rays[i], b = rays[i + 1], k = between((t - a[0]) / (b[0] - a[0]), 0, 1);
    return a.slice(1).map((color, j) => mix(color, b[j + 1], k));
  }
  function fir(g, x, y, h, c, id) {
    const w = h * (.15 + .055 * hash(id + 11));
    box(g, x - 1, y - h / 2, 3, h / 2, c);
    for (let i = 0; i < 5; i++) {
      const fy = y - h + i * h * .132;
      const radius = w * (.27 + .17 * i);
      poly(g, [x,fy, x + radius,fy + h * .29, x + radius * .64,fy + h * .28, x + radius * .86,fy + h * .31, x-1,fy + h * .28, x-radius,fy + h * .31, x-radius*.81,fy+h*.26], c);
    }
  }
  function ridge(g, w, bottom, offset, step, range, color, seed) {
    const pts = [-2, bottom + range + 50];
    for (let i = Math.floor(offset / step) - 1; i <= Math.floor((w + offset) / step) + 1; i++) {
      pts.push(i * step - offset, bottom - hash(i + seed) * range - Math.sin(i * .8 + seed) * range * .27);
    }
    pts.push(w+2,bottom+range+50); poly(g, pts, color);
  }
  function mountainFaces(g,w,bottom,offset,step,range,seed){
    const height=i=>bottom-hash(i+seed)*range-Math.sin(i*.8+seed)*range*.27;
    g.globalAlpha=.10;
    for(let i=Math.floor(offset/step)-2;i<(offset+w)/step+2;i++){
      const x=i*step-offset,y=height(i);
      if(y>Math.min(height(i-1),height(i+1)))continue;
      poly(g,[x,y,x+step,height(i+1),x+step*.84,bottom+4,x+step*.41,y+(bottom-y)*.63,x+step*.40,y+(bottom-y)*.41], '#304c64');
      if(hash(i+51)>.45)poly(g,[x,y,x+step*.29,y+(height(i+1)-y)*.29,x+step*.18,y+(bottom-y)*.16,x+step*.11,y+(bottom-y)*.10], '#f0e8d2');
    }
    g.globalAlpha=1;
  }
  function pineBelt(g, w, offset, baseline, step, h, color, seed) {
    for (let i = Math.floor(offset / step) - 3; i < (offset + w) / step + 3; i++) {
      const k = i + seed;
      fir(g, i*step - offset + hash(k)*step*.7, baseline + Math.sin(i*.33)*4, h*(.4+hash(k+23)*.7), color, k);
    }
  }
  function sky(g, w, ground, camera, p, time, sec, light, state) {
    // The sky spans world heights 0 through 6. The road is at height 0.875.
    const skyBottom = light ? ground + .875 * 40 : ground + 1;
    const skyTop = light ? skyBottom - 6 * 40 : 0;
    const skyShade = g.createLinearGradient(0, skyTop, 0, light ? skyBottom : ground*.93);
    const color=c=>'rgb('+c.slice(0,3).map(v=>Math.round(v*255)).join(',')+')';
    skyShade.addColorStop(0,light?color(light.skyTopColor):p[0]);skyShade.addColorStop(1,light?color(light.skyBottomColor):p[1]);
    const skyWidth=light?16*40:w;
    g.fillStyle = skyShade; g.fillRect((w-skyWidth)/2,skyTop,skyWidth,skyBottom-skyTop);
    const darkness=light?light.stars:between((Math.abs(time-.31)-.19)*4.6,0,1);
    if (darkness > .02) {
      g.globalAlpha = darkness*.8;
      for (let i=0;i<85;i++) {
        const x = (hash(i+74)*1400 - camera*.011 + 1400)%1400;
        if(x<w) box(g,x,hash(i-25)*ground*.69, i%9===0?2:1,1,'#e4dfc6');
      }
      g.globalAlpha=1;
    }
    globalThis.drawClassicHeaven?.(g,w,ground,camera+w/2,time,sec,light,state);
    if(light)return;
    ridge(g,w,ground*.70,camera*.095,31,ground*.23,p[2],182);
    mountainFaces(g,w,ground*.70,camera*.095,31,ground*.23,182);
    ridge(g,w,ground*.79,camera*.16,37,ground*.21,p[3],75);
    mountainFaces(g,w,ground*.79,camera*.16,37,ground*.21,75);
    pineBelt(g,w,camera*.22,ground*.81,9,ground*.16,p[3],117);
    ridge(g,w,ground*.87,camera*.29,26,ground*.075,p[4],58);
    pineBelt(g,w,camera*.35,ground*.90,13,ground*.185,p[4],72);
    ridge(g,w,ground*.98,camera*.44,32,ground*.07,p[5],117);
    pineBelt(g,w,camera*.52,ground*.999,20,ground*.23,p[5],75);
  }
  const ink='#262631', edge='#403b40', shadowWood='#564139', wood='#855a43', timber='#b17d50', gold='#e6b65f', light='#c2c2af', blue='#345877', blueLight='#65859a', navy='#26394a';
  function banner(g,x,y,flipped=1,c=blue){
    g.save();g.translate(round(x),round(y));g.scale(flipped,1);
    box(g,0,-2,1,24,wood);box(g,-1,-3,3,2,gold);
    poly(g,[1,0,13,1,10,4,13,7,1,6],c);box(g,2,1,1,5,gold);box(g,6,2,2,2,'#d4ad68');g.restore();
  }
  function torch(g,x,y,t) {
    box(g,x-1,y-6,2,7,shadowWood);
    const shift=Math.floor(t*7)%3;
    box(g,x-2,y-9,4,4,'#d77b3d');box(g,x-1+shift%2,y-11-shift,2,5,'#efab50');box(g,x,y-8,1,2,'#ffe3a0');
  }
  function glow(g,x,y,r) {
    const halo=g.createRadialGradient(x,y,1,x,y,r);
    halo.addColorStop(0,'rgba(255,174,76,.29)');halo.addColorStop(1,'rgba(255,165,72,0)');
    g.fillStyle=halo;g.fillRect(x-r,y-r,r*2,r*2);
  }
  function stone(g,x,y,w,h,seed){
    box(g,x,y,w,h,'#525b62');
    for(let row=0;row<h;row+=4) {
      for(let col=-8+(row%8?0:4);col<w;col+=9){
        const left=Math.max(0,col),right=Math.min(w,col+8);
        if(right<=left)continue;
        const variant=hash(seed+row*51+col);
        box(g,x+left,y+row,right-left,Math.min(3,h-row),variant<.30?'#798384':variant<.63?'#69747a':'#84908c');
      }
    }
    box(g,x,y,w,1,'#b2afb0');box(g,x+w-2,y+1,2,h-1,'#515966');
  }
  function boards(g,x,y,w,h){
    box(g,x,y,w,h,shadowWood);
    for(let i=1;i<w-1;i+=4)box(g,x+i,y+1,3,h-2,i%3?wood:timber);
    box(g,x,y+2,w,2,'#6b4e40');box(g,x,y+h-5,w,2,'#6b4e40');
  }
  function hut(g,x,y,scale=1,color=blue) {
    g.save();g.translate(round(x),round(y));g.scale(scale,scale);
    box(g,-16,-17,32,17,wood);box(g,-12,-16,7,15,'#bba37a');box(g,-2,-16,13,15,'#bca682');
    box(g,-3,-14,5,14,shadowWood);box(g,4,-12,5,5,'#343a42');box(g,5,-11,2,3,'#dbac71');
    poly(g,[-21,-16,-3,-30,1,-31,21,-16],navy);
    poly(g,[-20,-17,-3,-29,0,-29,17,-17],color);
    for(let j=0;j<3;j++)box(g,-15+j*4,-19-j*3,26-j*8,1,blueLight);
    box(g,-20,-17,40,2,'#bea16c');box(g,-14,-1,28,1,ink);g.restore();
  }
  function palisade(g,x,y,level,w=28){
    const h=12+level*3;
    if(level>=3){
      stone(g,x-w/2,y-h,w,h,level*14);
      for(let i=-w/2;i<w/2;i+=7)stone(g,x+i,y-h-4,4,5,i);
      if(level>=4){box(g,x-3,y-h+2,6,h*.57,blue);box(g,x-1,y-h+4,2,3,gold);}
      return;
    }
    for(let i=0;i<w;i+=4) {
      const ph=h+(i%3===0?1:0);const left=x-w/2+i;
      poly(g,[left,y,left,y-ph+3,left+2,y-ph,left+4,y-ph+4,left+4,y],i%8===0?wood:timber);
      box(g,left+3,y-ph+5,1,ph-5,shadowWood);
    }
    box(g,x-w/2-1,y-8,w+2,2,shadowWood);
  }
  function portal(g,x,y,q,t){
    const alive=q.level>0;
    const col=alive?'#786e79':'#59585d';
    for(let i=0;i<5;i++)poly(g,[x-26+i*10,y,x-21+i*10,y-4-hash(i*19)*6,x-14+i*10,y],col);
    if(!alive)return;
    const pulse=.55+Math.sin(t*2.4+x)*.18;
    g.save();g.translate(x,y);
    poly(g,[-19,0,-17,-22,-10,-40,-1,-48,10,-41,16,-31,21,-9,20,0],ink);
    poly(g,[-12,0,-12,-20,-6,-33,1,-40,8,-33,13,-15,13,0],'#432c4a');
    for(let j=0;q.open && j<6;j++){
      const yy=-3-j*5, half=11-j;
      const off=Math.sin(t*2+j)*2;
      box(g,-half+off,yy,half*1.6,1,j%2?'#98538c':'#69416d');
    }
    poly(g,[-23,0,-21,-20,-13,-37,-2,-48,-8,-38,-13,-25,-15,-1],col);
    poly(g,[13,0,9,-27,4,-38,0,-46,10,-39,19,-23,24,0],'#635966');
    for(let i=0;i<4;i++) {box(g,-19+i*2,-7-i*7,3,2,'#ac859e');box(g,17-i*2,-6-i*7,2,2,'#947085');}
    g.globalAlpha=pulse;
    for(let i=0;q.open && i<9;i++){const tick=t*(2.7+i%3);const py=-((i*8+tick)%43);const px=Math.sin(i*9+tick*.3)*(5+i%11);box(g,px,py,1,2,'#f3a3cc');}
    g.restore();
  }
  function bow(g,x,y){
    poly(g,[x,y-5,x+3,y-3,x+4,y,x+3,y+3,x,y+5,x+2,y,x,y-5],gold);
    box(g,x,y-4,1,8,'#e4ce99');
  }
  function buildSite(g,q,x,y,t,state,campLevel) {
    if(globalThis.localClassicSite?.(g,q,x,y,t,state,campLevel))return;
    const level=q.level||0,k=q.kind,s=q.side>=0?1:-1;
    if(k==='portal'){portal(g,x,y,q,t);return;}
    if(k==='chest'){
      boards(g,x-7,y-6,14,6);
      box(g,x-7,y-(level?8:11),14,level?3:2,timber);
      if(level){box(g,x-5,y-8,2,8,gold);box(g,x+3,y-8,2,8,gold);}
      else box(g,x-6,y-6,12,2,ink);
      return;
    }
    if(k==='farmField'){
      box(g,x-15,y-1,30,2,'#68543f');
      for(let i=0;i<7;i++){
        const size=q.withered?7:level?2+Math.floor((q.crop||0)*.7+hash(i+x)*2):0;
        if(size){const color=q.withered?'#937954':size>7?'#dfbe64':'#8e9d63';box(g,x-12+i*4,y-size,1,size,color);box(g,x-13+i*4,y-size+1,3,2,color);}
      }
      return;
    }
    if(k==='teleporter'){
      const bright=q.cooldown>0?'#68868b':'#aae7d9';
      for(const dir of [-1,1]){
        stone(g,x+dir*10-3,y-13,6,13,4);
        if(level || q.expires)stone(g,x+dir*8-3,y-19,6,7,2);
      }
      if(!q.build) for(let i=0;i<7;i++) {
        const a=t*(q.cooldown?.8:2)+i*.9;
        box(g,x+Math.cos(a)*7,y-10+Math.sin(a)*9,2,2,bright);
      }
      return;
    }
    if(k==='steed'){
      box(g,x-19,y-15,2,15,wood);box(g,x-25,y-13,18,2,timber);
      monarch(g,x+9,y,{dir:-1,steed:state.player.steed==='fast'?'regular':'fast'},t,false,false);
      return;
    }
    if(k==='forest'){
      if(q.cleared||q.level<0)return;
      if(!level){box(g,x-4,y-3,8,3,wood);return;}
      fir(g,x-4,y,56+hash(q.x)*25,'#344d48',q.x);
      fir(g,x+4,y-1,49+hash(q.x+3)*16,'#466051',q.x+3);
      box(g,x-2,y-10,4,10,shadowWood);return;
    }
    if(k==='village'){
      if(q.cleared||q.active===false)return;
      poly(g,[x-18,y,x-6,y-16,x-4,y-16,x+8,y],'#a48764');
      poly(g,[x-5,y-14,x+1,y-2,x-9,y-2],shadowWood);box(g,x+9,y-2,8,2,wood);torch(g,x+13,y+1,t);return;
    }
    if(k==='camp'){
      if(state.tax>0){
        box(g,x+55,y-6,10,6,wood);box(g,x+55,y-6,10,2,timber);
        box(g,x+57,y-6,1,6,gold);box(g,x+62,y-6,1,6,gold);box(g,x+59,y-4,2,2,gold);
      }
      if(level<=1){
        if(level){hut(g,x-5,y,.86);banner(g,x+16,y-30);}
        box(g,x-25,y-2,10,2,wood);
        if(level)torch(g,x-20,y,t);else{box(g,x-24,y-4,6,2,'#757467');box(g,x-19,y-3,5,2,'#6a6559');}
        return;
      }
      if(level<=3){hut(g,x,y,1.24);palisade(g,x-25,y,2,12);palisade(g,x+25,y,2,12);banner(g,x,y-52);return;}
      stone(g,x-22,y-29,44,29,3);stone(g,x-30,y-38,13,38,7);stone(g,x+17,y-38,13,38,5);
      for(const dx of [-24,23]) {
        poly(g,[x+dx-9,y-37,x+dx,y-54,x+dx+10,y-37],navy);
        poly(g,[x+dx-8,y-38,x+dx,y-53,x+dx+3,y-38],blueLight);
        box(g,x+dx-1,y-29,3,7,'#35424c');
      }
      for(let dx=-15;dx<16;dx+=8) stone(g,x+dx,y-33,5,5,dx);
      poly(g,[x-6,y,x-6,y-14,x-3,y-18,x+3,y-18,x+6,y-14,x+6,y],ink);
      banner(g,x+23,y-64);box(g,x-14,y-25,5,12,blue);box(g,x-12,y-23,1,6,gold);
      torch(g,x+12,y-6,t);return;
    }
    if(k==='bow'||k==='hammer'||k==='scythe'||k==='shield'){
      if((k==='shield'&&campLevel<6)||(k==='scythe'&&campLevel<3))return;
      box(g,x-11,y-15,2,15,wood);box(g,x+9,y-15,2,15,wood);boards(g,x-12,y-5,25,5);
      poly(g,[x-14,y-15,x-8,y-21,x+9,y-21,x+14,y-15],k==='bow'?'#536d78':k==='hammer'?'#697a82':k==='shield'?'#425e76':'#93845c');
      box(g,x-14,y-15,28,2,gold);
      for(let i=0;i<(k==='shield'?1:4);i++){
        if(!(q.toolSlots?q.toolSlots[i]:i<q.stock))continue;
        const bx=x+(k==='shield'?0:-6+i*6), by=y-8;
        if(k==='bow')bow(g,bx-1,by);else if(k==='hammer'){
          box(g,bx,by-3,1,8,timber);box(g,bx-2,by-4,6,3,light);
        }else if(k==='shield'){
          poly(g,[bx-2,by-4,bx+3,by-4,bx+3,by,bx,by+3,bx-2,by],blueLight);box(g,bx,by-3,1,4,gold);
        }else{box(g,bx,by-3,1,8,timber);poly(g,[bx,by-3,bx+5,by-5,bx+8,by-3,bx+2,by-2],light);}
        g.globalAlpha=1;
      }return;
    }
    if(k==='stoneShrine'||k==='archerStatue'||k==='builderStatue'){
      const active=k==='stoneShrine'?state.stone:state.blessing?.[k]>0;
      stone(g,x-10,y-4,20,4,9);stone(g,x-6,y-8,12,4,8);
      if(k==='stoneShrine'){
        poly(g,[x-7,y-9,x-6,y-22,x-2,y-29,x+4,y-26,x+7,y-8],'#899890');
        poly(g,[x+2,y-26,x+4,y-26,x+7,y-8,x+2,y-8],'#606f70');
        box(g,x-2,y-21,3,5,active?'#efc977':'#b1bbb0');
      } else {
        poly(g,[x-5,y-7,x-4,y-18,x-7,y-20,x-3,y-24,x+4,y-24,x+6,y-18,x+4,y-8],'#89968b');
        box(g,x-2,y-28,5,5,'#aeb4a4');box(g,x-1,y-24,3,7,active?gold:'#7c8d85');
        if(k==='archerStatue')bow(g,x+7,y-18);else {box(g,x+7,y-24,1,18,timber);box(g,x+5,y-25,6,3,light);}
        const charges=(state.blessing?.[k]||0)/state.dayLength;
        for(let i=0;i<3;i++){
          box(g,x-6+5*i,y-6,3,2,'#434a47');
          g.globalAlpha=between(charges-i,0,1);box(g,x-6+5*i,y-6,3,2,'#ffce79');
        }
        g.globalAlpha=1;
      }return;
    }
    if(k==='standard'){
      if(q.hidden || campLevel<6)return;
      banner(g,x,y-32,s);return;
    }
    if(level<=0&&!(q.build>0)){
      if(k==='wall'||k==='tower'){box(g,x-5,y-2,11,2,'#807956');box(g,x-2,y-4,5,2,k==='wall'?'#a0926a':'#a09b84');}
      else if(k==='farm'){box(g,x-12,y-1,24,2,'#829ca0');box(g,x-5,y-3,8,1,'#a0b7ae');}
      else if(k==='catapult'){box(g,x-6,y-2,12,2,wood);}
      return;
    }
    if(k==='wall')palisade(g,x,y,Math.max(1,level));
    else if(k==='tower'){
      const h=17+level*6;
      if(level>=3)stone(g,x-6,y-h+2,12,h-2,2);
      else {box(g,x-7,y-h,3,h,wood);box(g,x+5,y-h,3,h,wood);stroke(g,x-6,y-4,x+5,y-h+5,2,timber);stroke(g,x+5,y-4,x-6,y-h+5,2,timber);}
      boards(g,x-10,y-h-3,21,6);box(g,x-1,y-h-7,1,6,timber);if(level>1)banner(g,x+6,y-h-17);
    } else if(k==='farm'){
      hut(g,x-7,y,.69,'#856c51');
      for(let i=0;i<5;i++){const xx=x+9+3*i, hh=4+(i%3)*2;box(g,xx,y-hh,1,hh,'#d7aa58');box(g,xx-1,y-hh,2,3,'#eac57a');}
    } else if(k==='catapult'){
      boards(g,x-13,y-7,25,4);box(g,x-9,y-3,5,4,ink);box(g,x+7,y-3,5,4,ink);
      poly(g,[x-7,y-7,x,y-19,x+6,y-7],wood);stroke(g,x-10*s,y-19,x+13*s,y-6,2,timber);box(g,x-13*s,y-21,6,2,ink);
    }
    if(k==='wall'&&level>0&&q.maxHp>0&&q.hp<q.maxHp*.65){
      const count=q.hp<q.maxHp*.30?3:1;
      for(let j=0;j<count;j++){
        const xx=x-9+j*7;
        if(level>2){stroke(g,xx,y-14,xx+2,y-10,1,shadowWood);stroke(g,xx+2,y-10,xx-1,y-6,1,shadowWood);}
        else {box(g,xx,y-11,3,3,shadowWood);box(g,xx+2,y-9,2,2,edge);}
      }
    }
    if(q.build>0){
      for(const d of [-11,10]){box(g,x+d,y-21,2,21,timber);box(g,x+d-1,y-17,4,2,'#d0b589');}
      stroke(g,x-10,y-4,x+11,y-17,1,timber);box(g,x-14,y-15,29,2,wood);
    }
  }
  function hoof(g, x, y, stride, back, tone) {
    const knee = x + Math.sin(stride) * 3 + (back ? -1 : 1);
    const foot = x + Math.sin(stride+.65)*5;
    const endY = Math.max(y + 1, y + 11 - Math.max(0, Math.cos(stride))*3);
    stroke(g,x,y,knee,y+5,2,tone);stroke(g,knee,y+5,foot,endY,2,tone);box(g,foot,endY,3,2,ink);
  }
  function royalCrown(g,x,y) {
    box(g,x-4,y-2,9,3,'#ac783d');box(g,x-4,y-3,1,2,'#f0cd73');
    box(g,x,y-4,1,3,'#ffdf81');box(g,x+4,y-3,1,2,'#f4d27e');
    box(g,x-3,y-1,7,1,'#f1c56b');box(g,x,y-1,1,1,'#9bd5db');
  }
  function monarch(g,x,y,p,t,move,rider=true,ambient,onFlame){
    const torch=ambient ? .299*ambient[0]+.587*ambient[1]+.114*ambient[2]<.5 : p.torch;
    if(globalThis.localClassicActor?.(g,rider?'monarch':'horse',x,y,p,t,move,torch,onFlame))return;
    g.save();g.translate(round(x),round(y));g.scale(p.dir<0?-1:1,1);
    const step = move ? t*(p.running?15:10) : 0;
    const bob = move ? round(Math.sin(step*2)*.8) : 0;
    const fast=p.steed==='fast';
    const dark=fast?'#2c3442':'#4a393b', chestnut=fast?'#404e60':'#83543e',
      sun=fast?'#71818b':'#b37a50', mane=fast?'#222a34':'#4d3837';
    g.translate(0,bob-1);
    hoof(g,-9,-12,step+Math.PI,1,dark);hoof(g,9,-12,step,0,dark);
    poly(g,[-15,-18,-8,-22,4,-22,10,-20,11,-26,15,-34,19,-35,23,-31,23,-27,26,-25,24,-23,19,-24,16,-20,15,-13,11,-9,2,-10,-5,-11,-11,-10,-15,-13],dark);
    poly(g,[-14,-17,-8,-21,4,-21,10,-19,13,-25,16,-32,20,-32,21,-29,19,-27,16,-24,14,-18,13,-13,8,-11,0,-13,-9,-12,-14,-14],chestnut);
    poly(g,[10,-20,15,-29,18,-31,17,-26,14,-22,13,-17,11,-15],sun);
    poly(g,[17,-32,17,-37,19,-34,21,-36,21,-32],dark);
    poly(g,[10,-19,10,-24,15,-33,17,-35,18,-33,15,-28,14,-24,13,-22],mane);
    poly(g,[-12,-19,-17,-19,-19,-15,-20,-10+Math.sin(step)*2,-23,-8+Math.sin(step)*2,-20,-7,-16,-11,-15,-15],mane);
    hoof(g,-10,-12,step,1,chestnut);hoof(g,9,-12,step+Math.PI,0,chestnut);
    box(g,20,-30,1,1,ink);box(g,23,-25,2,1,'#d6b28d');
    stroke(g,19,-28,24,-25,1,'#c59859');stroke(g,12,-18,18,-25,1,'#d4aa6c');
    poly(g,[-8,-21,7,-21,9,-15,2,-13,-7,-14],navy);
    poly(g,[-6,-21,5,-21,7,-16,2,-15,-6,-16],blue);box(g,-5,-16,10,1,gold);
    box(g,-5,-23,11,3,shadowWood);
    if(!rider){g.restore();return;}
    // Varian's blue cloak, lion-gold shoulder guard, dark ponytail and riding boots.
    poly(g,[-5,-34,0,-34,1,-26,-3,-20,-8,-18,-13,-19,-9,-23],navy);
    poly(g,[-5,-33,-1,-33,-2,-25,-7,-20,-11,-20],blueLight);
    poly(g,[-4,-32,2,-34,6,-32,6,-27,3,-24,-3,-25],navy);
    box(g,-3,-31,5,4,blue);box(g,0,-25,7,2,'#aa7c48');box(g,4,-24,3,6,'#394957');box(g,5,-19,5,2,ink);
    box(g,-1,-39,6,6,'#9f7057');box(g,1,-38,5,5,'#d7a57b');box(g,5,-37,2,2,'#d8a87d');
    box(g,4,-37,1,1,ink);box(g,2,-35,1,1,'#a26958');
    box(g,-3,-40,7,3,ink);box(g,-4,-38,4,4,'#42353b');box(g,-6,-39,3,2,'#373039');box(g,-7,-40,2,4,ink);
    if(p.crowned)royalCrown(g,1,-40);
    poly(g,[-5,-33,-2,-35,3,-34,4,-31,1,-29,-4,-30],gold);
    box(g,-2,-34,4,2,'#eed491');box(g,0,-32,1,2,'#986735');
    stroke(g,4,-30,8,-27,2,'#8a9694');box(g,8,-27,3,2,'#d3a27c');stroke(g,10,-26,19,-27,1,shadowWood);g.restore();
  }
  const outfits = {
    vagrant:['#79725e','#514c43','#664634'],citizen:['#7e94a3','#4c697d','#6d4a38'],
    builder:['#95664f','#62483d','#503a32'],archer:['#637857','#45593e','#6f4935'],
    farmer:['#a7a083','#716f59','#7b6347'],knight:['#879bad','#526674','#61534a'],
    merchant:['#514e5c','#393640','#413a35']
  };
  function person(g,x,y,p,t) {
    if(globalThis.localClassicActor?.(g,p.role,x,y,p,t,p.action==='walk'))return;
    const role=p.role||'citizen', colors=outfits[role]||outfits.citizen;
    g.save();g.translate(round(x),round(y));g.scale(p.dir<0?-1:1,1);
    const id=typeof p.id==='number'?p.id:p.x;
    const pace=t*8+id;
    const active=/walk|run|mov|flee|chase|follow|travel|retreat|return/i.test(p.action||'');
    const stride=active?Math.sin(pace)*2:0;
    const bob=active&&Math.sin(pace*2)>.35?-1:0;
    g.translate(0,bob);
    stroke(g,-3,-7,-3+stride,-2,2,'#3d3d3c');stroke(g,1,-7,2-stride,-2,2,'#53504a');
    box(g,-3+stride,-2,3,2,ink);box(g,2-stride,-2,3,2,ink);
    poly(g,[-3,-17,2,-17,4,-14,5,-7,-5,-7,-4,-13],colors[1]);
    box(g,-3,-16,5,8,colors[0]);box(g,-4,-10,8,1,'#53463c');
    box(g,-3,-23,6,6,colors[2]);box(g,-1,-22,5,4,'#c18f68');
    box(g,3,-21,2,2,'#c79c75');box(g,2,-21,1,1,ink);box(g,0,-18,3,2,'#aa7759');
    if(role==='knight'){
      box(g,-4,-24,8,3,'#879bb0');box(g,-2,-26,4,3,'#5081a6');box(g,-4,-21,2,4,navy);
      poly(g,[-6,-16,0,-17,2,-14,-2,-12,-6,-13],light);
      poly(g,[-6,-14,-1,-13,-1,-7,-4,-4,-7,-7],navy);box(g,-5,-13,3,6,blueLight);box(g,-4,-12,1,4,gold);
      stroke(g,6,-8,7,-18,1,light);box(g,5,-10,4,1,gold);
    } else if(role==='builder'){
      // Red kerchief and a dark leather apron for the stonemason.
      box(g,-3,-19,6,2,'#99574d');box(g,-2,-15,4,7,'#634735');box(g,-1,-14,2,2,timber);
      const high=/build|repair|work|chop/.test(p.action||'')&&Math.sin(t*7)>0;
      stroke(g,3,-14,6,high?-18:-11,2,'#c18f68');stroke(g,6,high?-18:-11,8,high?-22:-15,1,timber);box(g,6,high?-23:-16,5,2,light);
    } else if(role==='archer'){
      box(g,-4,-23,7,2,'#9a564e');box(g,-5,-22,2,4,'#a25a51');box(g,-5,-17,2,7,wood);
      stroke(g,2,-14,6,-13,1,'#cc9d74');bow(g,7,-13);
    } else if(role==='farmer'){
      box(g,-5,-23,10,1,'#c2a26b');box(g,-3,-25,5,3,'#ab915c');
      stroke(g,5,-6,6,-21,1,timber);poly(g,[6,-22,11,-24,14,-22,10,-22,6,-20],light);
    } else if(role==='merchant'){
      poly(g,[-4,-24,-1,-26,3,-25,5,-22,0,-23,-3,-19],navy);
      poly(g,[-4,-17,-8,-15,-8,-7,-4,-5,-2,-12],wood);box(g,-7,-14,4,2,timber);
      box(g,-2,-13,4,1,'#a38662');stroke(g,5,-15,6,-1,1,timber);
    } else if(role==='vagrant'){
      box(g,-4,-23,5,3,'#655849');poly(g,[-4,-17,-7,-14,-7,-9,-3,-9,-2,-14],shadowWood);
    } else {box(g,-4,-16,2,8,navy);box(g,2,-14,2,6,'#c18f68');}
    g.restore();
  }
  function beast(g,x,y,e,t) {
    if(globalThis.localClassicActor?.(g,e.kind,x,y,e,t,e.action==='walk'))return;
    const breed=e.kind||'greed', masked=breed==='masked'||breed==='tough', big=['breeder','killer','ogre'].includes(breed);
    g.save();g.translate(round(x),round(y));g.scale(e.dir<0?-1:1,1);
    if(breed==='floater'){
      const flap=Math.sin(t*7+e.x*.003), lift=-(e.y||39)+flap*2;
      g.translate(0,round(lift));
      const tip=-14-8*flap;
      poly(g,[-1,-4,-10,-13,-21,tip-4,-27,tip,-19,tip+1,-17,-5,-11,-7,-7,0], '#4a3c4a');
      poly(g,[-2,-5,-9,-10,-19,tip,-16,-4,-9,-6,-7,-2],'#976b63');
      poly(g,[-10,3,-6,-2,4,-4,9,-7,15,-5,12,-1,5,0,1,5,-6,6],'#777967');
      poly(g,[-7,4,-14,6,-20,3,-15,8,-7,7],'#656b5b');box(g,10,-6,2,1,'#edbd67');
      box(g,-2,-7,7,4,'#665145');box(g,0,-12,5,5,'#7f9065');box(g,3,-10,3,1,'#b4af78');box(g,-2,-14,5,3,shadowWood);
      g.restore();return;
    }
    if(big){const factor=breed==='ogre'?1.32:breed==='killer'?1.9:1.65;g.scale(factor,factor);}
    const leg=Math.sin(t*8+(typeof e.id==='number'?e.id:0))*2;
    stroke(g,-4,-6,-5+leg,-1,3,'#494a3b');stroke(g,3,-6,3-leg,-1,3,'#575842');
    box(g,-5+leg,-2,4,2,ink);box(g,3-leg,-2,4,2,ink);
    poly(g,[-8,-15,-5,-20,3,-20,8,-16,9,-10,5,-7,-5,-7,-8,-10],'#485345');
    poly(g,[-7,-16,-3,-19,4,-18,6,-14,3,-9,-3,-10],'#75845b');
    box(g,-5,-9,11,3,shadowWood);box(g,-1,-9,3,2,'#be9255');
    poly(g,[-3,-22,1,-26,7,-25,8,-21,11,-19,11,-16,5,-15,0,-17], '#839467');
    poly(g,[-4,-24,-1,-22,-1,-19,-6,-22],'#9a9c71');
    box(g,6,-22,2,1,'#e4bf78');box(g,6,-17,1,2,'#ecdfb0');box(g,9,-18,1,2,'#e4cea5');
    if(masked||big){
      poly(g,[-3,-23,-2,-26,5,-28,8,-24,8,-22,4,-23,1,-22],'#74757a');
      box(g,2,-25,5,1,light);poly(g,[-9,-17,-7,-21,-2,-21,1,-17,-3,-15],'#65616a');
      box(g,-6,-22,2,3,'#d7c5a1');
    }else{box(g,-1,-27,6,3,shadowWood);box(g,-4,-25,4,3,'#5e443a');}
    stroke(g,4,-15,8,-11,3,'#7c895f');stroke(g,8,-12,12,-13,2,'#849168');
    if(e.action==='retreat'||e.loot)box(g,10,-14,3,3,gold);
    g.restore();
  }
  function animal(g,x,y,a,t) {
    if(globalThis.localClassicActor?.(g,a.kind,x,y,a,t,a.mode==='walk'||a.mode==='hop'||a.mode==='run'))return;
    g.save();g.translate(round(x),round(y));g.scale(a.dir<0?-1:1,1);
    if(a.kind==='deer'){
      poly(g,[-9,-10,-6,-15,2,-16,6,-14,8,-19,9,-23,15,-23,16,-21,12,-20,10,-14,8,-9,2,-8,-5,-8],'#a17f60');
      box(g,9,-21,3,2,'#d7bd92');box(g,13,-23,1,1,ink);
      stroke(g,9,-23,7,-27,1,'#665d50');box(g,6,-27,3,1,'#665d50');
      for(const d of [-6,-4,4,6])stroke(g,d,-9,d+Math.sin(t*3+d),-1,1,'#746654');
    } else{
      poly(g,[-5,-1,-5,-4,-2,-6,2,-6,3,-8,5,-7,5,-3,3,-1],'#a39e89');
      box(g,2,-10,1,5,'#beb5a0');box(g,4,-9,1,3,'#c2b6a0');box(g,-6,-4,2,2,'#d4ccae');
    }g.restore();
  }
  function groundStrip(g,w,y,cam,p) {
    box(g,0,y-2,w,2,p[6]);box(g,0,y,w,3,'#6e6651');
    box(g,0,y+3,w,3,'#574f43');box(g,0,y+6,w,2,'#383d3e');
    for(let i=Math.floor(cam/5)-1;i<(cam+w)/5+1;i++){
      const x=i*5-cam;const n=hash(i);
      if(n<.36)box(g,x,y-3-n*4,1,2+n*4,p[6]);
      if(n>.48)box(g,x,y+(i%2===0?1:4),1+n*3,1,n>.83?'#b1a184':'#817562');
    }
  }
  function lostTool(g,x,y,kind){
    g.save();g.translate(round(x),round(y-3));
    if(kind==='bow'){
      poly(g,[-5,1,-4,-2,-1,-4,3,-4,6,-2,3,-3,-1,-3,-4,0],gold);
      stroke(g,-5,1,6,-2,1,'#e3c78c');
    }else if(kind==='hammer'){
      stroke(g,-4,2,3,-3,1,timber);box(g,1,-5,5,3,light);
    }else if(kind==='scythe'){
      stroke(g,-5,2,2,-4,1,timber);poly(g,[1,-4,4,-6,8,-5,9,-3,5,-4,2,-3],light);
    }else if(kind==='shield'){
      poly(g,[-4,-4,2,-5,5,-2,4,1,-1,3,-5,-1],navy);poly(g,[-3,-3,2,-4,4,-2,3,0,-1,2,-4,-1],blueLight);
      stroke(g,-2,0,2,-3,1,gold);
    }
    g.restore();
  }
  function rainField(g){
    const {width,height}=g.canvas;
    let layer=rainField.scratch;
    if(!layer || layer.width!==width || layer.height!==height){
      const canvas=document.createElement('canvas');canvas.width=width;canvas.height=height;
      const ctx=canvas.getContext('2d');
      layer=rainField.scratch={width,height,ctx,data:ctx.createImageData(width,height)};
    }else layer.data.data.fill(0);
    return layer;
  }
  function rainDrop(layer,x,y,vx,vy,far,rgb){
    // Classic's stretched particle has its leading edge at the particle.
    // Its quad trails the velocity vector and stays one native pixel wide.
    if(vy<=0)return;
    const speed=Math.hypot(vx,vy),length=1+speed,ux=vx/speed,uy=vy/speed;
    const data=layer.data.data,opacity=(far?90:192)/255;
    const bottom=Math.min(layer.height-1,Math.floor(y));
    const first=Math.max(0,Math.floor(y-.75*length*uy-.5));
    for(let row=first;row<=bottom;row++){
      const dy=y-row-.5,center=x-dy*ux/uy,half=.5/uy;
      const left=Math.max(0,Math.ceil(center-half-.5)),end=Math.min(layer.width,Math.ceil(center+half-.5));
      for(let col=left;col<end;col++){
        const along=(x-col-.5)*ux+dy*uy;
        if(along<0 || along>=.75*length)continue;
        const a=opacity*Math.min(1,1.5-2*along/length);
        const i=(row*layer.width+col)*4;
        data[i]=rgb[0];data[i+1]=rgb[1];data[i+2]=rgb[2];data[i+3]+=a*(255-data[i+3]);
      }
    }
  }
  const rainParticles=Array.from({length:256},(_,i)=>({
    scatter:hash(i*7+23),height:hash(i*7+11),life:hash(i*7+19),phase:hash(i*7+7)
  }));
  function rainLayer(g,w,ground,cam,t,light,far,raw=false,motion=light.wind*.54,eyeSpeed=0){
    const active=128-Math.round(128*(1-light.rain)),spread=far?10:12,speed=far?14:20;
    const tint=far?[.596,.596,.624]:[.612,.612,.612];
    const rgb=tint.map((v,i)=>Math.round(255*v*(raw?1:light.ambientColor[i])));
    const slant=20*motion/speed;
    const eye=cam+w/2,eyeUnit=eye/40;
    const tile=2*spread;
    const layer=rainField(g);
    for(let i=128-active;i<128;i++){
      const p=rainParticles[i+(far?128:0)],life=far?.6:.3+.15*p.life;
      // Near emitters schedule 128 slots over the maximum lifetime. Shorter
      // randomly assigned lifetimes leave their slot dormant before rebirth.
      const period=far?.6:.45,age=((t/period+p.phase)%1)*period;
      if(age>=life)continue;
      // At 30 Hz the measured velocity closes a third of the gap per tick.
      // The near and far renderers stretch by three and one respectively.
      const vy=(far?1:3)*32*speed/30*(1-Math.pow(2/3,30*age));
      const x=(p.scatter*tile+speed*slant*age-eyeUnit)%tile;
      const centreX=w/2+40*(x+tile-Math.floor((x+tile+spread)/tile)*tile);
      const worldY=6.52+(far?2+p.height:.5*p.height)-speed*age;
      const headY=(ground+(.875-worldY)*40)*.8;
      const vx=slant*vy-eyeSpeed*.005*32*(far?1:3);
      rainDrop(layer,centreX*.8,headY,vx,vy,far,rgb);
    }
    layer.ctx.putImageData(layer.data,0,0);
    g.drawImage(layer.ctx.canvas,0,0,layer.width/.8,layer.height/.8);
  }
  function drawWeather(g,weather,w,ground,cam,t,light,plane,state,eyeSpeed=0){
    if(light){
      if(light.rain<=.1)return;
      g.save();g.imageSmoothingEnabled=false;
      const motion=state&&globalThis.classicWind?classicWind.sample(state,t,light.wind):light.wind*.54;
      if(plane!=='near')rainLayer(g,w,ground,cam,t,light,true,plane==='far',motion,eyeSpeed);
      if(plane!=='far')rainLayer(g,w,ground,cam,t,light,false,false,motion,eyeSpeed);
      g.restore();return;
    }
    if(!weather||weather==='clear')return;
    const rain=weather==='rain'||weather==='storm';
    g.save();
    if(rain||weather==='cloud'){
      const veil=g.createLinearGradient(0,0,0,ground);
      veil.addColorStop(0,'rgba(51,69,84,.19)');
      veil.addColorStop(.68,'rgba(51,69,84,.13)');
      veil.addColorStop(1,'rgba(51,69,84,0)');
      g.fillStyle=veil;
      g.fillRect(0,0,w,ground);
    }
    if(rain||weather==='wind'||weather==='autumn'){
      const count=rain?(weather==='storm'?100:55):12;
      for(let i=0;i<count;i++){
        const x=(hash(i+18)*w+t*(rain?-27:18)-cam*.15)%(w+10);
        const y=(hash(i+33)*ground+t*(rain?123:9))%ground;
        if(rain)g.globalAlpha=between((ground-y)/Math.min(64,ground),.18,.65);
        box(g,x<0?x+w+10:x,y,rain?1:3,rain?4:1,rain?'#acbac1':'#bd9a67');
      }
    }
    g.restore();
  }
  function draw(canvas,s,dt=.016,selected=null,followEnding=false,creditsCameraX=null){
    if(!canvas||!s||!s.player)return;
    let view=views.get(canvas);
    if(!view||view.state!==s){
      view?.water?.gpu?.dispose();
      view={state:s,g:canvas.getContext('2d'),camera:null,lastPlayer:s.player.x,walk:0,anim:0};
      views.set(canvas,view);
    }
    const bounds=canvas.getBoundingClientRect();
    const cssW=bounds.width||960,cssH=bounds.height||450;
    const scale=globalThis.classicViewportZoom(cssW,cssH);
    const nativeW=Math.max(1,round(cssW/scale)),nativeH=Math.max(1,round(cssH/scale));
    const w=nativeW/.8,h=nativeH/.8;
    if(canvas.width!==nativeW||canvas.height!==nativeH){canvas.width=nativeW;canvas.height=nativeH;}
    const g=view.g,t=s.elapsed||0;
    g.setTransform(.8,0,0,.8,0,0);
    const delta=between(Number.isFinite(dt)?dt:.016,0,.1);
    const moving=Math.abs(s.player.x-view.lastPlayer)>.02;
    view.walk=moving?.12:Math.max(0,view.walk-delta);view.lastPlayer=s.player.x;
    const focus=globalThis.classicCameraFollow.focus(view,s,followEnding,creditsCameraX);
    view.camera=between(focus-w*.5,0,Math.max(0,s.width-w));
    const openingShake=globalThis.classicOpeningShake?.(s,view.camera,w);
    const priorCenter=view.displayedCenter;
    view.displayedCenter=globalThis.classicCameraFollow.displayed((view.camera+w*.5)/40,openingShake?.x);
    // Portal jumps have no continuous camera velocity across the jump.
    const displacement=view.displayedCenter-priorCenter;
    const eyeSpeed=delta>0 && Math.abs(displacement)<w/80?displacement/delta:0;
    const cam=view.displayedCenter*40-w*.5;
    const ground=h*.5+40+globalThis.classicCameraFollow.displayed(0,openingShake?.y)*40;
    const time=s.time<0?1+s.time:between(s.time||0,0,1),pal=palette(time);
    const visible=x=>x>=cam-78&&x<=cam+w+78;
    g.imageSmoothingEnabled=false;g.globalAlpha=1;
    const light=globalThis.classicLightAt?.(s,cam+w*.5);
    const ambient=light?.ambientColor;
    if(light)globalThis.classicWind?.sample(s,t,light.wind);
    const campSite=s.sites?.find(q=>q.kind==='camp');
    const settlementLighting=light && campSite?.level>0 && s.sites.some(q=>
      (q.kind==='camp' && q.level===1 || q.kind==='hammer' || q.kind==='bow') && visible(q.x));
    const torchlit=ambient && .299*ambient[0]+.587*ambient[1]+.114*ambient[2]<.5 && globalThis.classicRiderLight;
    let flame=torchlit && globalThis.localClassicTorchPose?.(s.player.x-cam,ground,s.player,t,view.walk>0);
    // The reference camera clears to opaque black outside the sky quad. Keep
    // additive celestial glows premultiplied over that colour in reflections.
    g.fillStyle='#000';g.fillRect(0,0,w,h);
    sky(g,w,ground,cam,pal,time,t,light,s);
    if(light){
      view.sky??=document.createElement('canvas');
      if(view.sky.width!==nativeW||view.sky.height!==nativeH){view.sky.width=nativeW;view.sky.height=nativeH;}
      const skyCtx=view.sky.getContext('2d');
      skyCtx.clearRect(0,0,nativeW,nativeH);skyCtx.drawImage(canvas,0,0);
      g.clearRect(0,0,w,h);
      globalThis.drawClassicLandscape?.(g,cam,w,ground,s,[0,1,2,3],null,light.treeCurtainColor);
      globalThis.drawClassicAtmosphere?.(g,w,ground,cam+w/2,t,light,s,'rear',flame,view);
      drawWeather(g,null,w,ground,cam,t,light,'far',s,eyeSpeed);
    }
    globalThis.drawClassicOpeningTitle?.(g,s,cam,ground,w);
    if(settlementLighting){
      const back=view.sky.getContext('2d');
      back.save();back.filter=ambientFilter(ambient);back.drawImage(canvas,0,0);back.restore();
      g.clearRect(0,0,w,h);
    }
    groundStrip(g,w,ground,cam,pal);
    globalThis.drawClassicLandscape?.(g,cam,w,ground,s,[4]);
    globalThis.drawClassicGrass?.(g,s,cam,ground,w,light);
    if(settlementLighting){
      const road=view.roadAlbedo??=document.createElement('canvas');
      if(road.width!==nativeW || road.height!==nativeH){road.width=nativeW;road.height=nativeH;}
      const roadCtx=road.getContext('2d');
      roadCtx.clearRect(0,0,nativeW,nativeH);roadCtx.drawImage(canvas,0,0);
      g.clearRect(0,0,w,h);
    }else if(torchlit){
      // The terrain and distant scenery lie outside the actor's lit surface.
      const skyCtx=view.sky.getContext('2d');
      skyCtx.save();skyCtx.filter=ambientFilter(ambient);skyCtx.drawImage(canvas,0,0);skyCtx.restore();
      g.clearRect(0,0,w,h);
    }
    if(light)globalThis.classicFire?.begin(g,view);
    for(const side of [-1,1]){
      const xx=s.outerPortalX?.[side];
      if(!Number.isFinite(xx)||!visible(xx))continue;
      const gates=view.cliffGates??={};
      const gate=gates[side]??={id:'outer'+side,kind:'portal',level:1,side};
      gate.x=xx;gate.open=s.waves.some(w=>w.x===xx);
      globalThis.localClassicSite?.(g,gate,round(xx-cam),ground,t,s,0);
    }
    const campLevel=campSite?.level||0;
    const treeParts=globalThis.classicForest?.ready() ? globalThis.classicForest.visible(s,cam,w) : null;
    const actorDepth=s.player.z ?? 1.005;
    if(treeParts)globalThis.classicForest.draw(g,treeParts.filter(part=>part.z>actorDepth),cam,ground+35);
    const workshop=s.campX-11.5*40;
    if(campLevel>=4 && visible(workshop) && !globalThis.localClassicSite?.(g,{kind:'workshop'},round(workshop-cam),ground,t,s,campLevel)){
      const wx=round(workshop-cam);hut(g,wx,ground,.9,'#796e59');
      box(g,wx+12,ground-10,2,10,wood);box(g,wx+8,ground-11,10,2,timber);
    }
    for(const q of s.sites||[]) {
      if(q.kind==='forest' && treeParts)continue;
      if(q.kind==='catapult' && campLevel<4)continue;
      const px=q.kind==='catapult'&&Number.isFinite(q.unitX)&&q.unitX!==0?q.unitX:q.x;
      if(visible(px) || q.kind==='camp' && px>=cam-400 && px<=cam+w+400)buildSite(g,q,round(px-cam),ground,t,s,campLevel);
    }
    for(const wreck of s.siegeWrecks||[])if(visible(wreck.x))
      globalThis.drawClassicSiegeWreck?.(g,wreck,round(wreck.x-cam),ground);
    for(const rock of s.looseStones||[])if(visible(rock.x)){
      globalThis.drawClassicProjectile(g,'boulder_'+(rock.variant??0),rock.x-cam,ground-5);
    }
    globalThis.drawClassicFallenActors?.(g,s,cam,ground,visible,true);
    for(const a of s.animals||[])if(visible(a.x))animal(g,a.x-cam,ground,a,t);
    for(const a of s.tools||[])if(visible(a.x)&&a.stock>0){
      const y=ground-(a.y||0);
      if(a.kind==='bow' && globalThis.localClassicItem?.(g,'bow',a.x-cam,y,t,{angle:-(a.angle||0)}))continue;
      lostTool(g,a.x-cam,y,a.kind);
    }
    for(const a of s.people||[])if(visible(a.x)){
      if(a.captured)continue;
      if(a.role==='merchant'){
        const mule=a.mule||a,muleX=(a.mule?.x??(a.x+40))-cam;
        if(!globalThis.localClassicActor?.(g,'mule',muleX,ground,mule,t,mule.action==='walk')){
        g.save();g.translate(round(muleX),ground);g.scale(.65,.65);
        monarch(g,0,0,{dir:mule.dir,steed:'regular'},t,mule.action==='walk',false);
        boards(g,-6,-20,11,8);box(g,-3,-20,2,8,'#d2ac75');g.restore();
        }
      }
      const post=globalThis.classicTowerPosts.position(s,a);
      if(post)person(g,post.x-cam,ground-post.y,a,t);
      else person(g,a.x-cam,ground,a,t);
    }
    globalThis.drawClassicFallenActors?.(g,s,cam,ground,visible,false);
    for(const e of s.enemies||[])if(visible(e.x)){
      beast(g,e.x-cam,ground,e,t);
      (e.captives||[]).forEach((id,i)=>{
        const captive=s.people.find(a=>a.id===id);
        if(captive)person(g,e.x-cam+(i?-4:4),ground-(e.y||39)+19,captive,t);
      });
    }
    monarch(g,s.player.x-cam,ground,s.player,t,view.walk>0,true,ambient,torchlit?pose=>{flame=pose;}:null);
    globalThis.classicBirds?.draw(g,s,cam,ground,visible);
    if(s.player.grazing){
      const xx=s.player.x-cam+s.player.dir*24;
      for(let i=0;i<3;i++)box(g,xx+s.player.dir*(i*2),ground-3-((t*7+i*3)%7),2,1,'#aac37b');
    }
    if(light){
      const skyCtx=view.sky.getContext('2d');
      const lamps=globalThis.classicFire?.lights(g)||[];
      if(settlementLighting){
        skyCtx.save();skyCtx.filter=ambientFilter(ambient);
        skyCtx.drawImage(view.roadAlbedo,0,0);skyCtx.restore();
        globalThis.classicRiderLight?.addBuildings(skyCtx,view.roadAlbedo,view,s,lamps,0,ambient);
      }
      skyCtx.save();skyCtx.filter=ambientFilter(ambient);
      skyCtx.drawImage(canvas,0,0);skyCtx.restore();
      if(settlementLighting)globalThis.classicRiderLight?.addBuildings(skyCtx,canvas,view,s,lamps,1,ambient);
      if(flame)globalThis.classicRiderLight.add(skyCtx,canvas,view,flame,t,s);
      g.drawImage(view.sky,0,0,w,h);
      globalThis.classicFire?.finish(g);
      if(flame)globalThis.localClassicTorchFlame?.(g,flame,t);
    }
    if(treeParts){
      g.save();
      if(light)g.filter=ambientFilter(ambient);
      globalThis.classicForest.draw(g,treeParts.filter(part=>part.z<=actorDepth),cam,ground+35);
      g.restore();
    }
    const tx=s.tender,choice=selected?.entity;
    const showsPrice=choice && !selected.disabled && !s.player.running && selected.cost>0;
    const priceClock=t+(s.accumulator||0);
    if(view.priceState!==s){view.priceState=s;view.finishingPrice=null;view.priceMark=null;}
    const opacity=priceOpacity(view,showsPrice?choice:null,tx,priceClock);
    if(showsPrice){
      const n=selected.cost;
      const paid=tx?.id===choice.id?tx.reserved+tx.original:selected.paid||0;
      const slots=Array.from({length:n},(_,i)=>globalThis.classicTenderSlot(s,choice,n,i));
      const coins=slots.slice(0,paid).map((slot,i)=>floatingPriceCoin(view,s,choice,tx?.id===choice.id?tx:null,i,slot,priceClock,delta));
      for(const coin of coins)if(coin.behind)drawPriceCoin(g,coin,cam,ground);
      for(const slot of slots){
        const x=pricePixel(slot.x-cam),y=pricePixel(ground-slot.y);
        g.save();g.globalAlpha*=opacity;
        if(!globalThis.localClassicItem?.(g,'indicator',x,y,0))box(g,x-2,y-4,4,4,'#b0a27a');
        g.restore();
      }
      for(const coin of coins)if(!coin.behind)drawPriceCoin(g,coin,cam,ground);
    }
    if(tx?.reserved && (!showsPrice || tx.id!==choice.id)){
      const site=s.sites.find(q=>q.id===tx.id)||s.people.find(q=>q.id===tx.id)||{kind:tx.kind,x:tx.x};
      for(let i=tx.original;i<tx.original+tx.reserved;i++){
        const slot=globalThis.classicTenderSlot(s,site,tx.cost,i);
        drawPriceCoin(g,floatingPriceCoin(view,s,site,tx,i,slot,priceClock,delta),cam,ground);
      }
    }
    if(tx?.phase==='complete' && view.finishingPrice?.tx!==tx){
      const site=s.sites.find(q=>q.id===tx.id)||s.people.find(q=>q.id===tx.id)||{kind:tx.kind,x:tx.x};
      const slots=Array.from({length:tx.reserved},(_,i)=>globalThis.classicTenderSlot(s,site,tx.cost,i+tx.original));
      view.finishingPrice={tx,slots};
    }
    const finish=view.finishingPrice;
    if(finish && finish.tx!==tx){
      if(finish.tx.phase==='complete'){
        finish.start??=priceClock;
        const alpha=.5-2.5*(priceClock-finish.start);
        if(alpha>0){
          g.save();g.globalAlpha*=alpha;
          for(const slot of finish.slots)drawPriceCoin(g,slot,cam,ground);
          g.restore();
        }else view.finishingPrice=null;
      }else view.finishingPrice=null;
    }
    for(const c of s.coins||[])if(visible(c.x)){
      const refund=c.friendlyClaimedByRider;
      const x=refund?pricePixel(c.x-cam):c.x-cam;
      const y=refund?pricePixel(ground-c.y):ground-(c.y||0)-2,sw=2+round(Math.sin(t*5+c.x)*.6);
      let spin=t+(c.id%13)/12;
      if(refund){
        const starts=view.priceFlights??=new WeakMap();
        if(!starts.has(c))starts.set(c,priceClock-Math.max(0,c.age-1/30));
        spin=Math.max(0,priceClock-starts.get(c)-1e-6);
      }
      g.save();
      if(!c.opening)g.globalAlpha*=between(121+(c.initialLock||0)-c.age,0,1);
      if(!globalThis.localClassicItem?.(g,'coin',x,y,spin)){
        box(g,x-1,y-2,sw+1,4,'#a87136');box(g,x-1,y-2,sw,3,'#f3c76b');box(g,x-1,y-2,1,2,'#ffdf93');
      }
      g.restore();
    }
    for(const f of s.coinPickups||[])if(visible(f.x) && f.duration>0){
      const owner=f.owner?s.people.find(p=>p.id===f.owner):s.player;
      if(!owner)continue;
      const u=between(f.elapsed/f.duration,0,1);
      // Coin.moveCurve is a two-key Hermite curve. The last quarter also
      // scales the sprite and its opacity down to one half.
      const curve=between((-2*u+3)*u*u+3.063589096*u*(1-u)*(1-u),0,1);
      const x=f.x+(owner.x+owner.dir*f.offsetX-f.x)*curve;
      const y=f.y+(f.offsetY-f.y)*curve;
      const size=1-.5*Math.max(0,(u-.75)*4);
      g.save();g.translate(x-cam,ground-y-2);g.scale(size,size);g.globalAlpha*=size;
      globalThis.localClassicItem?.(g,'coin',0,0,0);g.restore();
    }
    for(const a of s.shots||[])if(visible(a.x)){
      const x=a.x-cam,y=ground-(a.y||0);
      if(a.kind==='stone'||a.kind==='hostileStone')globalThis.drawClassicProjectile(g,'boulder_'+(a.variant??a.id%2),x,y);
      else globalThis.drawClassicProjectile(g,'arrow',x,y,a.impactAngle===undefined?Math.atan2(-a.vy,a.vx):-a.impactAngle);
    }
    const crown=s.crown||s.returningCrown;
    if(crown){
      const x=crown.x-cam,y=ground-(crown.y||0);
      g.save();g.globalAlpha*=crown.glowAlpha??1;
      globalThis.localClassicItem?.(g,'crownGlow',x,y,t);
      g.restore();
      if(!globalThis.localClassicItem?.(g,'crown',x,y,t,{angle:-(crown.angle||0)}))royalCrown(g,x,y);
    }
    // Darken only the playable plane; torches and their reflections stay warm.
    const shade=time<.12?.09*(1-time/.12):between((time-.56)/.20,0,1)*between((1.03-time)/.11,0,1)*.31;
    if(!light && shade>0){
      const evening=g.createLinearGradient(0,ground-115,0,ground-20);
      evening.addColorStop(0,'rgba(22,30,57,0)');evening.addColorStop(1,'rgba(22,30,57,'+shade+')');
      g.fillStyle=evening;g.fillRect(0,ground-115,w,123);
    }
    if(time>=.595||time<.1){
      for(const q of s.sites||[]){
        if(!visible(q.x))continue;
        if(q.kind==='camp'&&q.level>0&&!(settlementLighting&&q.level===1))glow(g,q.x-cam,ground-13,20);
        else if(q.kind==='village'&&!q.cleared)glow(g,q.x-cam,ground-13,12);
      }
    }
    const weather=s.weatherProfile?.[{dawn:0,day:1,dusk:2,night:3}[s.phase]];
    if(!light)drawWeather(g,weather,w,ground,cam,t);
    if(light)classicWaterSurface.draw(g,canvas,view,cam+w*.5,t,light,s);
    g.save();
    globalThis.drawClassicLandscape?.(g,cam,w,ground,s,[5,6],light?.ambientColor);
    g.restore();
    if(light)drawWeather(g,weather,w,ground,cam,t,light,'near',s,eyeSpeed);
    if(light)globalThis.drawClassicAtmosphere?.(g,w,ground,cam+w/2,t,light,s,'front');
    classicWaterSurface.capture(canvas,view);
    if(s.travel){view.lastTravel=s.travel;view.travelSeenAt=t;}
    if(view.lastTravel){
      const closing=Math.max(0,t-view.travelSeenAt);
      if(closing>=1.6)view.lastTravel=null;
      else globalThis.drawTravelAperture(g,view.lastTravel,cam,ground,closing,dt);
    }
    const barY=Math.max(0,(h-6.75*40)/2),barX=Math.max(0,(w-16*40)/2);
    g.fillStyle='#000';
    if(barY){g.fillRect(0,0,w,barY);g.fillRect(0,h-barY,w,barY);}
    if(barX){g.fillRect(0,0,barX,h);g.fillRect(w-barX,0,barX,h);}
    const bag=globalThis.updateClassicPurse.display(view.bag??={},s,selected);
    if(bag.back>0 || bag.closed>0 || bag.front>0){
      const bx=w-52,by=h/2-2.25*40;
      const item=globalThis.localClassicItem;
      g.save();g.globalAlpha=bag.back;item(g,'bagBack',bx,by,t);
      if(bag.coins){
        g.globalAlpha=1;
        for(const layer of [8,2,4])for(const c of s.purse?.stack||[]){
          if((c.layer??(c.front?2:4))!==layer)continue;
          if(layer!==4)g.filter='brightness('+(layer===8?.8:.9)+')';
          item(g,'bagCoin',bx+c.x*40,by-c.y*40,t,{variant:c.variant,angle:-(c.angle||0)});
          g.filter='none';
        }
      }
      g.globalAlpha=bag.front;item(g,'bagFront',bx,by,t);
      g.globalAlpha=bag.closed;item(g,'bagClosed',bx,by,t);g.restore();
    }
  }
  window.KingdomArt={draw,drawWeather};
})();
