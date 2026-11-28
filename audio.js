// Short original cues use oscillators so the offline build needs no media files.
(() => {
  let context, enabled=true, previous=null, lastHoof=0;
  try { enabled=localStorage.getItem('classic-study-sound')!=='off'; } catch {}
  function unlock(){
    if(!enabled) return;
    const Audio=window.AudioContext || window.webkitAudioContext;
    if(!Audio) return;
    try { context ??= new Audio(); if(context.state==='suspended') context.resume().catch(()=>{}); } catch {}
  }
  function note(from,to,length,volume,type='sine',delay=0){
    if(!enabled || context?.state!=='running')return;
    const t=context.currentTime+delay, oscillator=context.createOscillator(), envelope=context.createGain();
    oscillator.type=type;oscillator.frequency.setValueAtTime(from,t);
    oscillator.frequency.exponentialRampToValueAtTime(to,t+length);
    envelope.gain.setValueAtTime(.0001,t);envelope.gain.exponentialRampToValueAtTime(volume,t+.008);
    envelope.gain.exponentialRampToValueAtTime(.0001,t+length);
    oscillator.connect(envelope);envelope.connect(context.destination);
    oscillator.start(t);oscillator.stop(t+length+.01);
  }
  function update(s){
    if(previous && previous.seed===s.seed && s.elapsed>=previous.time){
      if(s.destroyed>previous.destroyed) {note(140,39,.7,.11,'triangle');note(92,32,.8,.08,'sine',.13);}
      else if(s.player.coins!==previous.gold){note(s.player.coins>previous.gold?920:680,1390,.10,.037,'sine');}
      if(s.phase==='night' && previous.phase!=='night')note(185,162,.75,.055,'triangle');
      if(s.day>previous.day){note(402,486,.22,.037);note(602,698,.33,.033,'sine',.16);}
      if(s.player.moving && s.elapsed-lastHoof>(s.player.running?.24:.42)){
        note(106,46,.07,.045,'triangle');note(82,44,.06,.033,'triangle',.075);lastHoof=s.elapsed;
      }
      if(s.player.crowned!==previous.crown)note(s.player.crowned?330:660,s.player.crowned?660:190,.36,.06,'triangle');
      if(previous.status==='playing' && s.status!=='playing') {
        (s.status==='won'?[330,415,495,660]:[392,311,220]).forEach((f,i)=>note(f,f,.5,.057,'triangle',.20*i));
      }
    } else lastHoof=s.elapsed;
    previous={seed:s.seed,time:s.elapsed,gold:s.player.coins,phase:s.phase,day:s.day,destroyed:s.destroyed,crown:s.player.crowned,status:s.status};
  }
  window.ClassicAudio={unlock,update,get enabled(){return enabled;},toggle(){
    enabled=!enabled;
    try {localStorage.setItem('classic-study-sound',enabled?'on':'off');}catch{}
    if(enabled) unlock();
    return enabled;
  }};
})();
