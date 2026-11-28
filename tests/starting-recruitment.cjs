const assert = require('node:assert/strict');
const path = require('node:path');
const Game = require(path.resolve(process.argv[2] || path.join(__dirname,'..'),'game.js'));
const {cases} = require('./original-starting-recruitment.json');
for (const c of cases) {
  const g = new Game(c.seed), s=g.state;
  const local=x=>(x-g.center)/40-4;
  const people = c.people.map(native => {
    const resident=s.people.find(p=>local(p.x)===native.initialX);
    assert.ok(resident && native.active && native.enabled);
    assert.equal(resident.role,'vagrant');
    assert.equal(Boolean(resident.settler),native.settler);
    assert.ok(Math.abs(native.firstMovedSample[1]-native.initialX)>.01);
    assert.equal(native.firstCampSample?.[1] ?? null,native.settler ? null : 22);
    return resident;
  });
  const initialCount=s.people.length,step=(input={})=>g.step(1/30,input);
  const wait=(sec,input={})=>{for(let i=0;i<Math.round(sec*30);i++)step(input);};
  function ride(x) {
    for(let i=0;i<4000 && Math.abs(x-s.player.x)>2;i++)step({move:Math.sign(x-s.player.x)});
    assert.ok(Math.abs(s.player.x-x)<=2);
    wait(.1);
  }
  // Use the same public inputs as a new player. Neither purse nor actors are edited.
  ride(g.camp.x);
  assert.equal(s.player.coins,10);
  wait(1.2,{pay:true});wait(.2);
  for(let i=0;i<10 && people.some(p=>p.role==='vagrant');i++) {
    const target=people.filter(p=>p.role==='vagrant').sort((a,b)=>Math.abs(a.x-s.player.x)-Math.abs(b.x-s.player.x))[0];
    ride(target.x);
    wait(.08,{pay:true});wait(.8);
  }
  assert.equal(people.filter(p=>p.role==='citizen').length,4,c.seed+' four originally placed residents recruited');
  assert.equal(initialCount,16);
}
console.log('Four original StartingArea vagrants recruited with ordinary movement and payment.');
