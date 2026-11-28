const assert=require('node:assert/strict');
const data=require('./three-gate-campaign.json');
const {traces:t,links}=data;
const full=[[-198,100],[-146,100],[106,100],[166,100]];
const westernGone=[[-198,100],[106,76],[166,100]];
assert.deepEqual(data.start.regular,full);
assert.equal(data.start.sha256,'79c6b71a0763db80b964130606ff930d0cbc3baaa203c40f750aa18a254d5cda');
assert.deepEqual(links.map(l=>[l.parent,l.child]),[
  ['near11','morning13'],['morning13','menu15west'],['menu15west','nextwest15'],
  ['nextwest15','richcross16'],['richcross16','richmenu16'],['richmenu16','richeast16']]);
assert.deepEqual(links.map(l=>l.regular),[
  [[-198,100],[-146,100],[106,76],[166,100]], [[-198,100],[-146,1],[106,76],[166,100]],
  westernGone,westernGone,[[-198,100],[106,1],[166,100]],[[-198,100],[166,100]]]);
assert.equal(links[0].sha256,'942ba101dabd73461cdfe93276486177ab9e047a4ff723f8bddaae2dd72d575d');
assert.equal(links[2].sha256,'0f3b641e70a526b1e48b45ae4d1bca123c97af4ab162a9b5208e1c42a6f83067');
assert.equal(links[5].sha256,'f42240f2d9f6b39e8b8cb26e9de483406ecec6cb94bb924b7ed2cd28568c1af6');
const check=(rows,begin,end)=>{
  assert.equal(rows.length,begin-end);
  let line=0;
  for(const [i,[n,day,hour,hp]] of rows.entries()){
    assert.ok(n>line && day>0 && hour>=0 && hour<24);
    assert.equal(hp,begin-i-1);
    line=n;
  }
};
check(t.near11.hits,100,76);
check(t.morning13.hits,100,1);
check(t.menu15west.hits,1,0);
check(t.richcross16.hits,76,1);
check(t.richmenu16.hits,1,0);
check(t.richeast16.hits,100,0);
for(const name of ['menu15west','richmenu16']){
  const {fell,pause,open,submit,save}=t[name].selected;
  assert.ok(t[name].hits[0][0]<fell.line && fell.line<pause.line && pause.line<open.line && open.line<submit.line && submit.line<save.line);
  assert.equal(Number(submit.raw.split('|')[1])-Number(open.raw.match(/frame=(\d+)/u)[1]),30);
}
for(const [name,index] of [['near11',0],['morning13',1],['richcross16',4]]){
  assert.ok(t[name].selected.resume.raw.includes(links[index].file));
  assert.ok(t[name].selected.order.line<t[name].hits[0][0]);
}
assert.ok(t.nextwest15.selected.reserve.raw.includes(links[3].file));
const terminal=t.richeast16.selected;
assert.ok(terminal.forwardPost.line<terminal.payment.line && terminal.payment.line<terminal.order.line);
assert.ok(terminal.order.line<t.richeast16.hits[0][0]);
assert.match(terminal.escorts.raw,/:Charge:3:Right/u);
assert.match(terminal.fell.raw,/day=18\|hour=0\.5989795\|.*event=GateFell\|.*x=166\.000\|hp=0/u);
assert.ok(t.richeast16.hits.at(-1)[0]<terminal.fell.line);
assert.deepEqual(data.lastDisk.regular,[[-198,100]]);
assert.equal(data.lastDisk.sha256,'7fa1bba0b34b655a8cb3569a7be87dfbc8b2725b8cba78adc33c0b3cbc61eb41');
console.log('原版同一战役从四座满血门到三门被毁，六次续档逐一对应，磁盘只余西外门100。');
