// StartTutorial opens the campfire tag. Later steps individually enable the
// two shops and wall foundation. The clock starts at the trigger east of spawn.
(() => {
  'use strict';
  const steps=['fire','recruits','buyBow','archer','buyHammer','builder','wallOrder','wallBuilt','gallop','final'];
  function attachTutorial(Game) {
    Game.tutorialSkip=Object.freeze({seconds:1.2,message:'教学已跳过。向右骑往营火，沿路可拾取金币。'});
    const proto=Game.prototype;
    proto.beginTutorial=function(returning=false,deer) {
      const s=this.state,x=s.player.x;
      s.tutorialDone=false;
      s.intro={stage:'waiting',age:0,returning,clockStarted:false,clockAt:null,
        cameraX:x+9*40,triggerX:x+36*40,barrierX:x-4*40,pan:0,skipHold:0};
      s.tutorial={step:0,done:[],finalAt:null};
      for(let i=0;i<2;i++){
        const position=deer[i].x;
        s.animals.push({id:this.id(),kind:'deer',hp:2,x:position,home:position,goal:position,
          dir:deer[i].facing,scanIn:deer[i].threatScan,timer:0,introDeer:true});
      }
    };
    proto.noteTutorial=function(event) {
      const s=this.state,t=s.tutorial;
      if(s.tutorialDone || !t || !steps.includes(event))return;
      if(event==='recruits' && s.people.filter(p=>p.role==='citizen').length<2)return;
      if(!t.done.includes(event)) t.done.push(event);
      while(t.step<steps.length && t.done.includes(steps[t.step])) t.step++;
      if(steps[t.step]==='final' && t.finalAt===null)t.finalAt=s.elapsed+15;
      if(t.step===steps.length)s.tutorialDone=true;
    };
    proto.skipTutorial=function() {
      const s=this.state;
      if(s.tutorialDone)return;
      s.tutorialDone=true;
      if(s.intro){
        s.player.x=s.intro.triggerX;
        s.intro.stage='ride';s.intro.clockStarted=true;s.intro.clockAt??=s.elapsed;
      }
      this.say(Game.tutorialSkip.message);
    };
    proto.updateIntro=function(dt,input) {
      const s=this.state,b=s.intro,t=s.tutorial;
      if(t && !s.tutorialDone && t.finalAt!==null && s.elapsed>=t.finalAt)this.noteTutorial('final');
      if(!b)return false;
      b.age+=dt;
      if(b.stage==='waiting'){
        const ready=b.age>=(b.returning?2:6);
        if(ready && b.returning && input.pay){
          b.skipHold+=dt;
          if(b.skipHold>=Game.tutorialSkip.seconds){this.skipTutorial();s.payLatch=true;return true;}
        } else b.skipHold=0;
        if(ready && input.move){
          b.stage='pan';b.pan=1.2;
          for(const deer of s.animals.filter(a=>a.introDeer)){
            deer.startleX=s.player.x;
            deer.dir=deer.x>=s.player.x?1:-1;
            deer.goal=deer.x+deer.dir*2.5*40;
            deer.timer=1;
          }
        }
        return true;
      }
      if(b.stage==='pan'){
        b.pan=Math.max(0,b.pan-dt);
        if(b.pan===0)b.stage='ride';
        return true;
      }
      if(!b.clockStarted && s.player.x>=b.triggerX-(.5+.37-.05)*40){
        b.clockStarted=true;b.clockAt=s.elapsed;
      }
      return false;
    };
    proto.tutorialOffer=function(b) {
      const s=this.state,t=s.tutorial;
      if(!t || s.tutorialDone) return true;
      const stage=steps[t.step];
      if(b.kind==='camp')return !b.level;
      if(b.kind==='bow')return stage==='buyBow' || t.done.includes('wallOrder');
      if(b.kind==='hammer')return stage==='buyHammer' || t.done.includes('wallOrder');
      if(b.kind==='wall')return !b.level && t.step>=steps.indexOf('wallOrder');
      return false;
    };
    proto.lesson=function() {
      const s=this.state,t=s.tutorial,i=s.intro;
      if(!t || s.tutorialDone)return '';
      if(i?.stage==='waiting')return i.age<2?'':i.returning?'按方向键开始，或长按 ↓ 跳过教学':i.age<6?'林中有两只鹿。':'向右骑，前往营火';
      if(i?.stage==='pan')return '';
      const nearest=list=>list.reduce((a,b)=>!a || Math.abs(b.x-s.player.x)<Math.abs(a.x-s.player.x)?b:a,null);
      const site=kind=>nearest(s.sites.filter(b=>b.kind===kind));
      const guide=(target,message)=>target && Math.abs(target.x-s.player.x)>35 ? (target.x<s.player.x?'← ':'→ ')+message : message;
      switch(steps[t.step]){
        case 'fire': return s.player.coins ? guide(this.camp,'在营火旁长按 ↓ 点火') :
          guide(nearest(s.coins.filter(c=>c.opening&&!c.taken)),'沿林缘拾取金币');
        case 'recruits':return guide(nearest(s.people.filter(p=>p.role==='vagrant')),'轻点 ↓ 给流民一枚金币，招到两名居民');
        case 'buyBow': return guide(site('bow'),'到弓摊长按 ↓ 买第一把弓');
        case 'archer':return '等居民取走猎弓，成为弓手';
        case 'buyHammer':return guide(site('hammer'),'到锤摊长按 ↓ 买第一把锤');
        case 'builder':return '等居民取锤，成为工匠';
        case 'wallOrder':return guide(site('wall'),'到土堆旁长按 ↓ 建第一道墙');
        case 'wallBuilt':return '等工匠把木墙建好';
        case 'gallop':return '先按方向键骑行，再按住左 Shift 疾驰。也可以连按两次同一方向。';
        case 'final':return '巡视两翼，准备迎接今晚的袭击';
        default:return '';
      }
    };
  }
  globalThis.attachClassicTutorial=attachTutorial;
  if(typeof module!=='undefined' && module.exports)module.exports=attachTutorial;
})();
