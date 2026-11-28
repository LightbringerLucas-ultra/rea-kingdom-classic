(() => {
  'use strict';
  function frameSeconds(now,previous){
    const elapsed=now-previous;
    if(elapsed<=0)return 0;
    const frequency=Math.round(1000/elapsed);
    const timestampError=Number.EPSILON*(Math.abs(now)+Math.abs(previous)+elapsed);
    // An exact fixed cadence can reach this boundary slightly above or below
    // 1000/frequency after subtracting two rounded millisecond timestamps.
    const exact=frequency>0 && Math.abs(elapsed-1000/frequency)<=timestampError;
    return Math.min(exact?1/frequency:elapsed/1000,.08);
  }
  if(typeof module!=='undefined' && module.exports && typeof document==='undefined'){
    module.exports={frameSeconds};
    return;
  }
  const byId = id => document.getElementById(id);
  const canvas = byId('land');
  const menu = byId('menu');
  const guide = byId('guide');
  const slot = 'classic-study-save-v1';
  const held = new Set();
  const pointers = new Map();
  let game = new ClassicGame();
  let screen = 'start';
  let saved = null;
  let invalidSave = false;
  let last = performance.now();
  let lastDirection = '', lastTap = -1000, doubleRun = '';
  let retryBack = 'start';
  let showReadouts=false;
  let endingStart=0, endingAge=0, creditDirection=1;
  function roman(day){
    let text='';
    for(const [value,letters] of [[1000,'m'],[900,'cm'],[500,'d'],[400,'cd'],[100,'c'],[90,'xc'],[50,'l'],[40,'xl'],[10,'x'],[9,'ix'],[5,'v'],[4,'iv'],[1,'i']]){
      while(day>=value){text+=letters;day-=value;}
    }
    return text;
  }
  function advanceEnding(now){
    endingAge=(now-endingStart)/1000;
    const won=screen==='won', wordsAt=won?2:7;
    const progress=(delay,duration)=>Math.max(0,Math.min(1,(endingAge-delay)/duration));
    const credits=won && endingAge>=23;
    const panel=byId('ending');
    const pixelScale=Math.max(1,Math.round(canvas.clientWidth/canvas.width));
    panel.style.setProperty('--pixel',Math.min(pixelScale,panel.clientHeight/212)+'px');
    panel.style.setProperty('--rim',String(.6*progress(0,1)));
    const curtain=won&&endingAge>=22?(credits?1-.7*progress(23,.3):progress(22,1)):0;
    panel.style.setProperty('--curtain',String(curtain));
    byId('endingWords').hidden=credits;
    byId('endingTitle').style.opacity=progress(wordsAt,2);
    byId('endingDays').style.opacity=progress(wordsAt+1,.1);
    const ink=progress(wordsAt+3,5);
    const dayColor=[65,45,43].map((v,i)=>Math.round(v+([38,35,43][i]-v)*ink));
    tintClassicEndingDay('rgb('+dayColor.join(',')+')');
    byId('creditWindow').hidden=!credits;
    const next=byId('endingContinue');
    next.hidden=won?!credits:endingAge<wordsAt+6;
    next.style.opacity=won?1:progress(wordsAt+6,1);
    if(credits){
      const distance=(endingAge-23)*Math.max(24,panel.clientHeight*.065);
      byId('creditRoll').style.transform='translateY('+Math.round(panel.clientHeight-distance)+'px)';
      if(distance>panel.clientHeight+byId('creditRoll').offsetHeight)showScreen('victoryMenu');
    }
  }
  function finishEnding(){
    if(screen==='lost' && endingAge>=7)newGame();
    else if(screen==='won' && endingAge>=23)showScreen('victoryMenu');
  }
  byId('endingContinue').onclick=finishEnding;
  try{showReadouts=localStorage.getItem('classic-study-readouts')==='1';}catch{}
  function setReadouts(){
    byId('hud').classList.toggle('classicView',!showReadouts);
    byId('studyHud').textContent='研习读数'+(showReadouts?'开启':'关闭');
    byId('studyHud').setAttribute('aria-pressed',String(showReadouts));
  }
  setReadouts();
  byId('studyHud').onclick=()=>{showReadouts=!showReadouts;setReadouts();try{localStorage.setItem('classic-study-readouts',showReadouts?'1':'0');}catch{}};
  const phases = { dawn:'黎明',day:'白昼',dusk:'黄昏',night:'夜晚' };
  try {
    const raw = localStorage.getItem(slot);
    if (raw) {
      const loaded = ClassicGame.load(raw);
      if (loaded.state.status === 'playing') saved = raw;
    }
  } catch { invalidSave = true; }

  function rememberProgress() {
    try {
      if(game.state.tutorialDone)localStorage.setItem('classic-study-tutorial-completed','1');
      const earned=game.state.history?.earned;
      if(earned?.length) {
        const list=readHonours();
        if(earned.some(title=>!list.includes(title))) localStorage.setItem('classic-study-honours',JSON.stringify([...new Set([...list,...earned])]));
      }
    } catch {}
  }
  function save() {
    rememberProgress();
    try {
      const raw = game.saveForMenu();
      localStorage.setItem(slot,raw);
      saved = raw;
      invalidSave = false;
      return true;
    } catch { return false; }
  }
  function clearWorldSave(){
    saved=null; invalidSave=false;
    try{localStorage.removeItem(slot);}catch{}
  }
  function flushInput() { held.clear(); pointers.clear(); doubleRun=''; lastDirection=''; }
  function showScreen(next) {
    screen = next;
    flushInput();
    byId('hud').hidden = next !== 'play';
    const ending=next==='won'||next==='lost';
    byId('ending').hidden=!ending;
    menu.hidden = next === 'play'||ending;
    const victoryMenu=next==='victoryMenu';
    globalThis.setClassicPause?.(next==='pause'||victoryMenu,game.state,roman(game.state.day));
    byId('play').disabled=victoryMenu;
    byId('pauseReturn').textContent=victoryMenu?'返回标题':'保存并返回标题';
    if(ending){
      endingStart=performance.now();endingAge=0;
      const won=next==='won';
      byId('endingTitle').textContent=won?'王冠安然无恙。':game.state.player.gender==='queen'?'王冠已失，女王不再。':'王冠已失，国王不再。';
      showClassicEndingDay(roman(game.state.day));
      byId('endingDays').setAttribute('aria-label','第 '+game.state.day+' 天');
      byId('endingContinue').textContent=won?'返回菜单':'↓  重新启程';
      if(won){
        byId('creditNames').textContent=globalThis.classicCredits;
        creditDirection=Math.random()<.5?-1:1;
      }
      advanceEnding(endingStart);return;
    }
    if (next === 'play') { last = performance.now(); document.activeElement?.blur(); return; }
    const day = game.state.day;
    const screens = {
      start:['经典版玩法研习','狮王边境','骑马巡视两翼，把金币交给愿意追随你的人。守住王冠，摧毁林地深处的四座传送门。',saved?'继续旅程':'开始游戏',saved?'新的王国':''],
      pause:['第 '+day+' 日','暂歇营火','回到马背上，继续巡视你的王国。','继续游戏','重新开始'],
      victoryMenu:['第 '+day+' 日','王冠已保全','','继续游戏','重新开始'],
      restart:['新的王国','重新启程？','开始新一局将覆盖这个浏览器中的当前进度。','建立新王国','返回']
    };
    const [tag,title,desc,play,other] = screens[next];
    byId('eyebrow').textContent = tag; byId('title').textContent = title;
    byId('description').textContent = desc; byId('play').textContent = play;
    byId('other').hidden = !other; byId('other').textContent = other;
    byId('saveStatus').textContent = next === 'start' && invalidSave ? '现有存档无法读取，可开始新一局。' : '';
  }
  function newGame() {
    let returning=false;
    try{returning=localStorage.getItem('classic-study-tutorial-completed')==='1';}catch{}
    clearWorldSave();
    game=new ClassicGame(Date.now(),null,returning);showScreen('play');
  }
  byId('pauseReturn').onclick=()=>{
    if(screen==='victoryMenu'){showScreen('start');return;}
    if(screen!=='pause')return;
    if(save())showScreen('start');
    else byId('saveStatus').textContent='浏览器未能写入存档，请保持此页打开。';
  };
  byId('play').onclick = () => {
    ClassicAudio.unlock();
    if (screen === 'pause') showScreen('play');
    else if (screen === 'start' && saved) {
      try { game=ClassicGame.loadMenuSave(saved); showScreen('play'); }
      catch { saved=null; invalidSave=true; showScreen('start'); }
    } else newGame();
  };
  byId('other').onclick = () => {
    if (screen === 'restart') showScreen(retryBack);
    else { retryBack=screen; showScreen('restart'); }
  };
  byId('pause').onclick = () => showScreen('pause');
  byId('help').onclick = () => {
    const earned=readHonours();
    byId('honours').textContent=earned.length?'本地成就 · '+earned.join('、'):'本地成就将在达成后显示。';
    guide.showModal();
  };
  function readHonours(){
    try { const list=JSON.parse(localStorage.getItem('classic-study-honours')||'[]'); return Array.isArray(list)?list:[]; }
    catch { return []; }
  }
  byId('closeHelp').onclick = () => guide.close();
  function soundLabel() {
    byId('sound').textContent=ClassicAudio.enabled?'音效开启':'音效关闭';
    byId('sound').setAttribute('aria-pressed',String(ClassicAudio.enabled));
  }
  soundLabel();
  byId('sound').onclick=()=>{ClassicAudio.toggle();soundLabel();};
  const gameKeys = new Set(['ArrowLeft','ArrowRight','ArrowDown','KeyA','KeyD','KeyS','ShiftLeft']);
  const payKeys = ['ArrowDown','KeyS'];
  const active = key => held.has(key) || [...pointers.values()].includes(key);
  let tapped = false;
  function noteKey(key) {
    if(payKeys.includes(key)) tapped=true;
    const positive=['KeyD','ArrowRight','PadRight'].includes(key);
    if (!positive && !['KeyA','ArrowLeft','PadLeft'].includes(key)) return;
    const now=performance.now();
    const dir=positive?'right':'left';
    doubleRun=(dir===lastDirection && now-lastTap<=600)?key:'';
    lastDirection=dir; lastTap=now;
  }
  window.addEventListener('keydown', e => {
    if (guide.open || byId('pauseNames').open) return;
    if(screen==='lost'||screen==='won'){
      if(!e.repeat && (payKeys.includes(e.code)||e.code==='Enter'||e.code==='Space')){
        e.preventDefault();finishEnding();
      }
      return;
    }
    if (e.code==='Escape') {
      if (e.repeat) return;
      if (screen==='play' && game.state.travel && e.code==='Escape') { e.preventDefault(); game.updateTravel(0,{cancel:true}); return; }
      if (screen==='play' || screen==='pause') { e.preventDefault(); showScreen(screen==='play'?'pause':'play'); }
      return;
    }
    if (screen!=='play' || !gameKeys.has(e.code)) return;
    e.preventDefault();
    if (!held.has(e.code)) noteKey(e.code);
    held.add(e.code);
  });
  window.addEventListener('keyup',e => held.delete(e.code));
  document.querySelectorAll('[data-key]').forEach(b => {
    b.onpointerdown = e => {
      e.preventDefault(); b.setPointerCapture(e.pointerId); const key=b.dataset.key;
      pointers.set(e.pointerId,key); noteKey(key);
    };
    b.onlostpointercapture = e => pointers.delete(e.pointerId);
  });
  function suspend() { if (screen==='play') showScreen('pause'); tapped=false; flushInput(); }
  window.addEventListener('blur',suspend);
  document.addEventListener('visibilitychange',() => { if (document.hidden) suspend(); });
  function hud(prompt) {
    const s=game.state;
    byId('hud').classList.toggle('inLesson',!s.tutorialDone);
    byId('hud').classList.toggle('travel',!!s.travel);
    byId('sun').textContent=phases[s.phase] || '白昼';
    byId('day').textContent='第 '+s.day+' 日';
    byId('gold').textContent=s.player.coins;
    const lesson=game.lesson();
    byId('event').textContent=s.messageTime>0 ? s.message : lesson;
    const remaining=prompt && Math.max(0,prompt.cost - (s.tender ? s.tender.reserved+s.tender.original : prompt.paid||0));
    byId('action').textContent=s.travel?'← →  选择传送落点　↓ 确认　Esc 取消':prompt ? (prompt.disabled?'':'长按 ↓  ')+prompt.label+(remaining ? ' · 还需 '+remaining+' 枚' : '') : '';
    if (s.lastAchievement && s.elapsed<s.achievementUntil) {
      byId('event').textContent='达成本地成就 · '+s.lastAchievement;
    }
  }
  let padPrevious={};
  function readPad(){
    let pads=[];
    try{pads=Array.from(navigator.getGamepads?.()||[]);}catch{}
    const pad=pads.find(p=>p?.connected && p.mapping==='standard');
    const button=i=>!!pad?.buttons[i]?.pressed;
    const axis=pad?.axes[0]||0, vertical=pad?.axes[1]||0;
    const p={move:button(15)?1:button(14)?-1:Math.abs(axis)>.5?Math.sign(axis):0,
      pay:button(0)||button(2)||button(13),run:button(6)||button(7),
      menu:button(9),submit:button(0),cancel:button(1),up:button(12)||vertical<-.5,down:button(13)||vertical>.5};
    if(byId('pauseNames').open){
      if(p.cancel&&!padPrevious.cancel || p.submit&&!padPrevious.submit || p.menu&&!padPrevious.menu)byId('pauseNames').close();
    }else if(guide.open){
      if(p.cancel&&!padPrevious.cancel || p.menu&&!padPrevious.menu)guide.close();
      else{
        const controls=[...guide.querySelectorAll('button:not(:disabled),a[href]')].filter(el=>el.offsetWidth);
        const current=controls.indexOf(document.activeElement);
        const horizontal=p.move!==padPrevious.move?p.move:0;
        const step=Number(p.down&&!padPrevious.down)-Number(p.up&&!padPrevious.up)||horizontal;
        if(step && controls.length)controls[(Math.max(current,0)+step+controls.length)%controls.length].focus();
        if(p.submit && !padPrevious.submit)controls[current]?.click();
      }
    }else if(screen==='won'||screen==='lost'){
      if(p.pay&&!padPrevious.pay)finishEnding();
    }else if(p.menu && !padPrevious.menu && (screen==='play'||screen==='pause'))showScreen(screen==='play'?'pause':'play');
    else if(screen!=='play'){
      const buttons=[...menu.querySelectorAll('button:not(:disabled)')].filter(b=>!b.hidden && b.offsetWidth);
      const slot=buttons.indexOf(document.activeElement);
      const d=Number(p.down&&!padPrevious.down)-Number(p.up&&!padPrevious.up);
      if(d && buttons.length)buttons[(Math.max(0,slot)+d+buttons.length)%buttons.length].focus();
      if(p.submit && !padPrevious.submit)(buttons[slot]||byId('play')).click();
    } else if(p.cancel && !padPrevious.cancel && game.state.travel)game.updateTravel(0,{cancel:true});
    if(p.move && p.move!==padPrevious.move)noteKey(p.move>0?'PadRight':'PadLeft');
    if(p.pay && !padPrevious.pay && screen==='play')tapped=true;
    padPrevious=p;
    return p;
  }
  function frame(now) {
    const dt=frameSeconds(now,last); last=now;
    const pad=readPad();
    let selected=null;
    if (screen==='play') {
      const pay=tapped || pad.pay || payKeys.some(active);
      const move=Number(active('ArrowRight')||active('KeyD'))-Number(active('ArrowLeft')||active('KeyA')) || pad.move;
      const before=game.state.elapsed;
      const tutorialBefore=game.state.tutorialDone;
      const earnedBefore=game.state.history?.earned?.length;
      const padDouble=pad.move>0 && doubleRun==='PadRight' || pad.move<0 && doubleRun==='PadLeft';
      game.step(dt,{move,run:active('ShiftLeft')||pad.run||padDouble||!!(doubleRun&&active(doubleRun)),pay});
      if(dt>0 && (game.state.payLatch || game.state.elapsed!==before)) tapped=false;
      ClassicAudio.update(game.state);
      selected=game.interaction();
      hud(selected);
      if(tutorialBefore!==game.state.tutorialDone || earnedBefore!==game.state.history?.earned?.length)rememberProgress();
      if(game.state.status!=='playing'){
        if(game.state.status==='lost')clearWorldSave();
        showScreen(game.state.status);
      }
    } else {
      tapped=false;
      if(screen==='pause' || screen==='restart' && retryBack==='pause')game.advanceKnightReturnFrame();
      if(screen==='lost'||screen==='won')game.step(dt);
    }
    const ending=screen==='won'||screen==='lost';
    if(ending)advanceEnding(now);
    let creditsCameraX=null;
    if(screen==='won' && endingAge>=23){
      const pan=Math.min((endingAge-23)/120,1);
      creditsCameraX=game.center+(2*pan-1)*75*40*creditDirection;
    }
    KingdomArt.draw(canvas,game.state,dt,selected,ending && (screen==='won'||endingAge>=5),creditsCameraX);
    if(screen==='play')drawClassicDawnDay(canvas,game.state,roman);
    requestAnimationFrame(frame);
  }
  showScreen('start'); requestAnimationFrame(frame);
})();
