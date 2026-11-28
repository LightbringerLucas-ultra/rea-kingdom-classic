const assert = require('node:assert/strict');
const Game = require('../game.js');
const original = require('./original-four-gates-campaign.json');
const arrow = require('./original-arrow-surfaces.json');

const run = original.runs.find(r => r.trace === 'four-gates-k');
const first = run.encounters[0];
const departure = run.squads.find(row => row.day === first.order.day);
const arrival = first.lastSquadBeforeFirstHit.charging[0];
assert.equal(departure.charging[0].archers, 1);
assert.equal(arrival.archers, 3);
assert.equal(first.gateHits[0].x, 106);
assert.deepEqual(first.gateHits.map(hit => hit.hp), [99, 98, 97, 96]);
assert.deepEqual(first.gateQueues.filter(q => q.x === 106).map(q => q.roster), ['TrollWeak:1', 'TrollWeak:1']);
assert.equal(first.firstSurveyWithoutKnights.knights, 0);

const game = new Game('classic-first-native-charge');
game.skipTutorial();
const s = game.state, U = 40;
const at = x => game.center + (x + 4) * U;
s.sites = [game.camp];
game.camp.level = 6;
s.people = []; s.enemies = []; s.animals = []; s.shots = [];
s.elapsed = 100; s.phase = 'day'; s.time = first.order.hour / 24;
const wall = game.site('wall', at(11.5), 3, 1);
wall.hp = wall.maxHp = 200;
const flag = game.site('standard', wall.x, 1, 1);
const portal = game.site('portal', at(first.gateHits[0].x), 1, 1);
portal.maxHp = portal.hp = 100;
const knight = game.person('knight', at(10.284), 1);
const scout = game.person('archer', knight.x, 1);
// An unaffiliated archer stays on the other side of the kingdom.
game.person('archer', game.center - 40 * U, -1);
game.plan();
assert.equal(flag.x, at(first.order.x));
assert.equal(game.offer(flag).cost, 4);
s.player.x = flag.x;
s.player.coins = 4;
for (let paid = 1; paid <= 4; paid++) {
  assert.equal(game.interaction().entity.id, flag.id);
  game.pay();
  assert.equal(s.parties.length, paid === 4 ? 1 : 0);
}
assert.equal(s.player.coins, 0);
assert.equal(s.parties[0].portal, portal.id);
assert.equal(scout.party, knight.party);
const joined = run.squads.find(row => row.day === first.order.day && row.charging[0].archers === arrival.archers);
knight.x = at(joined.charging[0].x);
s.elapsed += (joined.hour - departure.hour) * 10;
game.person('archer', knight.x - U, 1);
game.person('archer', knight.x - 2 * U, 1);
game.plan();
const escorts = s.people.filter(p => p.role === 'archer' && p.party === knight.party);
assert.equal(escorts.length, arrival.archers);

// The siege log identifies the exact gate and damage callbacks. For a repeatable
// collision, use the arrow release conditions from a separate native measurement.
const flight = arrow.cases.hard2;
const [, y, vx, vy] = flight.start;
const [, dx, dy] = flight.structure;
portal.y = (y + dy) * U;
const firingX = portal.x - dx * U;
for (const hit of run.gateHits) {
  game.launch(firingX, (y - arrow.standingY) * U, portal, 'arrow', 1, -1, true);
  const projectile = s.shots.at(-1);
  Object.assign(projectile, {vx:vx * U, vy:vy * U, gravityScale:flight.gravityScale});
  for (let tick = 0; tick < 100 && !projectile.spent; tick++) game.shotTick(arrow.fixedStep);
  assert.deepEqual(projectile.hitIds, [portal.id]);
  assert.equal(portal.hp, hit.hp);
  if ([96, 74, 48].includes(hit.hp)) {
    const restored = Game.load(game.save());
    assert.equal(restored.state.sites.find(site => site.id === portal.id).hp, hit.hp);
  }
}
const continued = original.runs.find(r => r.trace === 'four-gates-m');
const lastHitDay12 = run.encounters[1].gateHits.at(-1).hp;
const initialGateHealth = continued.nativeGateHealth.find(r => r.event === 'portal-health-on-load');
assert.equal(lastHitDay12, 74);
assert(initialGateHealth.portals.split(',').includes('106.000:74:False'));
assert.equal(continued.sourceCheckpointSHA256, run.checkpoints.find(c => c.day === 14).sha256);
const latest = original.runs.find(r => r.trace === 'four-gates-n');
const recovered = latest.nativeGateHealth.find(r => r.event === 'portal-health-on-load');
assert.equal(run.encounters[2].gateHits.at(-1).hp, 48);
assert(recovered.portals.split(',').includes('106.000:48:False'));
assert.equal(latest.sourceCheckpointSHA256, run.checkpoints.find(c => c.day === 15).sha256);
const column = original.runs.find(r => r.trace === 'four-gates-l');
const vanguard = column.encounters.find(r => r.order.day === 16);
assert.equal(vanguard.gateHits.length, 79);
assert.equal(vanguard.gateHits.at(-1).hp, 10);
const rescue = original.runs.find(r => r.trace === 'four-gates-o');
assert(rescue.nativeGateHealth[0].portals.split(',').includes('106.000:10:False'));
assert.equal(rescue.sourceCheckpointSHA256, column.checkpoints.find(c => c.day === 17).sha256);

const broken = original.runs.find(r => r.trace === 'four-gates-w');
const continuedAfterCollapse = original.runs.find(r => r.trace === 'four-gates-x');
const sequence = broken.collapseSequences[0];
const fell = sequence.find(e => e.event === 'GateFell');
const deregistered = sequence.find(e => e.event === 'registered-gates-changed');
const afterSave = sequence.find(e => e.event === 'remaining-gates-save');
const queues = sequence.filter(e => e.event === 'portal-queue');
assert.equal(broken.gateHits.at(-1).hp, 0);
assert.equal(fell.hour, broken.gateHits.at(-1).hour);
assert.equal(fell.x, 106);
assert(deregistered.hour > fell.hour);
assert.equal(deregistered.registered, 3);
assert.equal(continuedAfterCollapse.sourceCheckpointSHA256, afterSave.sha256);
assert.equal(continuedAfterCollapse.initial.registeredRegularGates, 3);

const waveRoster = row => Object.fromEntries(row.split(',').map(entry => {
  const [name, n] = entry.split(':');
  return [{Squid:'floater', ToughTroll:'tough', TrollWeak:'greed'}[name], Number(n)];
}));
const spawned = wave => Object.fromEntries(Object.entries(wave.batches.at(-1).group).filter(([, n]) => n > 0));
assert.deepEqual(queues.map(e => e.x), [106, -146, 166]);
s.shots = []; s.waves = []; s.enemies = []; s.people = [];
s.day = fell.day + 1; s.time = fell.hour / 24; s.raidDay = s.day; s.raidSchedule = [];
for (const x of [-198, -146, 166]) {
  const site = game.site('portal', at(x), 1, Math.sign(x));
  site.hp = site.maxHp = 100;
}
portal.hp = 1;
game.launch(firingX, (y - arrow.standingY) * U, portal, 'arrow', 1, -1, true);
const lastArrow = s.shots[0];
Object.assign(lastArrow, {vx:vx * U, vy:vy * U, gravityScale:flight.gravityScale});
for (let tick = 0; tick < 100 && !lastArrow.spent; tick++) game.shotTick(arrow.fixedStep);
assert.deepEqual(lastArrow.hitIds, [portal.id]);
assert.equal(portal.hp, 0);
assert.equal(portal.collapsePending, true);
assert.equal(s.destroyed, 0);
assert.equal(s.waves[0].x, at(queues[0].x));
assert.deepEqual(spawned(s.waves[0]), waveRoster(queues[0].roster));
assert.equal(s.waves[0].count, 32);
game.queueClassicWave('regular', fell.day + 1, -1);
assert.equal(s.waves.at(-1).x, at(queues[1].x));
assert.deepEqual(spawned(s.waves.at(-1)), waveRoster(queues[1].roster));
for (let tick = 0; tick < 3000 && portal.collapsePending; tick++) game.waveTick(1 / 30);
assert.equal(portal.collapsePending, false);
assert.equal(s.destroyed, 1);
assert.equal(s.finalBattle, false);
game.queueClassicWave('regular', fell.day + 1, 1);
assert.equal(s.waves.at(-1).x, at(queues[2].x));
assert.deepEqual(spawned(s.waves.at(-1)), waveRoster(queues[2].roster));
const uninterrupted = original.runs.find(r => r.trace === 'four-gates-y');
const easternHits = uninterrupted.gateHits.filter(hit => hit.x === fell.x);
assert.deepEqual(easternHits.map(hit => hit.hp), Array.from({length: 100}, (_, i) => 99 - i));
const earlyFall = uninterrupted.collapseSequences[0];
assert.equal(earlyFall[0].day, 14);
assert.equal(earlyFall[0].x, fell.x);
assert.equal(earlyFall.find(row => row.event === 'registered-gates-changed').registered, 3);
assert.equal(earlyFall.find(row => row.event === 'portal-queue' && row.x === fell.x).roster, queues[0].roster);
assert.equal(uninterrupted.daily.find(row => row.nativeDay === 15).last.registeredRegularGates, 3);
const nextMarch = original.runs.find(r => r.trace === 'four-gates-z');
const secondGateOrder = nextMarch.encounters[0].order;
assert.equal(secondGateOrder.day, 16);
assert.equal(secondGateOrder.x, first.order.x);
const outerApproach = nextMarch.nativeGateHealth.find(row => row.file?.startsWith('approach-166-day-16'));
assert(outerApproach.portals.includes('166.000:100:False'));
assert(!outerApproach.portals.includes('106.000:'));
const originalAdvance = nextMarch.squads.find(row => row.day === secondGateOrder.day && row.charging[0].archers === 4);
assert(originalAdvance);
s.time = secondGateOrder.hour / 24;
s.phase = 'day'; s.waves = []; s.enemies = []; s.people = []; s.parties = [];
const secondCaptain = game.person('knight', wall.x, 1);
for (let follower = 0; follower < originalAdvance.charging[0].archers; follower++) game.person('archer', wall.x, 1);
// Eight archers were present at payment. Four stayed outside the charge.
for (let guard = 0; guard < 4; guard++) game.person('archer', at(-12.5), -1);
game.plan();
s.player.coins = 4; s.player.x = flag.x;
for (let coin = 0; coin < 4; coin++) game.pay();
const nextTarget = s.sites.find(site => site.id === s.parties[0].portal);
assert.equal(nextTarget.x, at(166));
assert.equal(s.people.filter(person => person.role === 'archer' && person.party === secondCaptain.party).length, 4);
const nightRaid = original.runs.find(r => r.trace === 'four-gates-ad');
const nightOrder = nightRaid.encounters[0];
assert.equal(nightOrder.order.day, 18);
assert.equal(nightOrder.lastSquadBeforeFirstHit.charging[0].archers, 3);
assert.deepEqual(nightOrder.gateHits.map(hit => hit.hp), Array.from({length:64}, (_, i) => 99-i));
assert(nightOrder.gateHits.every(hit => hit.x === 166));
nextTarget.y = (y+dy)*U;
for (const hit of nightOrder.gateHits) {
  game.launch(nextTarget.x-dx*U, (y-arrow.standingY)*U, nextTarget, 'arrow', 1, -1, true);
  const projectile = s.shots.at(-1);
  Object.assign(projectile, {vx:vx*U, vy:vy*U, gravityScale:flight.gravityScale});
  for(let tick=0; tick<100 && !projectile.spent; tick++) game.shotTick(arrow.fixedStep);
  assert.equal(nextTarget.hp,hit.hp);
}
assert.equal(Game.load(game.save()).state.sites.find(site => site.id === nextTarget.id).hp, 36);
const continuedSiege = original.runs.find(r => r.trace === 'four-gates-ae');
const intermediate = nightRaid.nativeGateHealth.find(row => row.file?.includes('portal-166-hp-40'));
assert.equal(continuedSiege.sourceCheckpointSHA256, intermediate.sha256);
assert(continuedSiege.nativeGateHealth[0].portals.includes('166.000:40:False'));
assert.deepEqual(continuedSiege.gateHits.map(hit => hit.hp), [39,38,37,36,35,34]);
const resumedStrike = original.runs.find(r => r.trace === 'four-gates-af');
const lastSave = continuedSiege.nativeGateHealth.find(row => row.file?.includes('portal-166-hp-35'));
assert(lastSave.portals.includes('166.000:34:False'));
assert.equal(resumedStrike.sourceCheckpointSHA256, lastSave.sha256);
assert(resumedStrike.nativeGateHealth[0].portals.includes('166.000:34:False'));
console.log('通过骑士出征、三名途中护卫、首门倒塌与32只反扑，并核对剩三门存档及第二座门的64次连续中箭。');

const secondTrial=original.runs.find(r=>r.trace==='four-gates-an');
const firstSecondGateSave=nightRaid.nativeGateHealth.find(h=>h.file?.includes('166-hp-99'));
assert.equal(secondTrial.sourceCheckpointSHA256,firstSecondGateSave.sha256);
assert(secondTrial.nativeGateHealth[0].portals.includes('166.000:98:False'));
assert.deepEqual(secondTrial.gateHits.map(h=>[h.x,h.hp]),Array.from({length:71},(_,i)=>[166,97-i]));
const continuedSecond=original.runs.find(r=>r.trace==='four-gates-ao');
const save30=secondTrial.nativeGateHealth.find(h=>h.file?.includes('166-hp-30'));
assert.equal(continuedSecond.sourceCheckpointSHA256,save30.sha256);
assert(continuedSecond.nativeGateHealth[0].portals.includes('166.000:30:False'));
assert.deepEqual(continuedSecond.gateHits.map(h=>h.hp),[29,28]);
const checked28=original.runs.find(r=>r.trace==='four-gates-ap');
const save28=continuedSecond.nativeGateHealth.find(h=>h.file?.includes('166-hp-28'));
assert.equal(checked28.sourceCheckpointSHA256,save28.sha256);
assert(checked28.nativeGateHealth[0].portals.includes('166.000:28:False'));
console.log('原版远门从实读98点连续中71箭降到27点，另一续档实际读回28点。');

const finalVolley=original.runs.find(r=>r.trace==='four-gates-av');
const date18Save=nightRaid.nativeGateHealth.find(row=>row.file?.includes('quiet-night-rally-day-18'));
assert.equal(finalVolley.sourceCheckpointSHA256,date18Save.sha256);
assert(finalVolley.nativeGateHealth[0].portals.includes('166.000:100:False'));
const finalEncounter=finalVolley.encounters[0];
assert.equal(finalEncounter.order.day,18);
assert.deepEqual(finalEncounter.gateHits.map(h=>[h.x,h.hp]),Array.from({length:74},(_,i)=>[166,99-i]));
nextTarget.hp=100;
for (const hit of finalEncounter.gateHits) {
  game.launch(nextTarget.x-dx*U, (y-arrow.standingY)*U, nextTarget, 'arrow', 1, -1, true);
  const projectile = s.shots.at(-1);
  Object.assign(projectile, {vx:vx*U, vy:vy*U, gravityScale:flight.gravityScale});
  for(let tick=0; tick<100 && !projectile.spent; tick++) game.shotTick(arrow.fixedStep);
  assert.equal(nextTarget.hp,hit.hp);
}
assert.equal(Game.load(game.save()).state.sites.find(site => site.id === nextTarget.id).hp, 26);

console.log('原机第二座普通传送门从100到26的74箭由学习版实际命中，所有中间血量吻合。');

const reloadedVolley = original.runs.find(row => row.trace === 'four-gates-ay');
const savedVolley = finalVolley.nativeGateHealth.find(row => row.file?.includes('166-hp-26'));
assert.equal(savedVolley.sha256, reloadedVolley.sourceCheckpointSHA256);
assert.equal(reloadedVolley.initial.registeredRegularGates, 3);
assert(reloadedVolley.nativeGateHealth[0].portals.split(',').includes('166.000:26:False'));
assert.equal(nextTarget.hp, 26);
const reloadedStudy = Game.load(game.save());
assert.equal(reloadedStudy.state.sites.find(site => site.id === nextTarget.id).hp, 26);
console.log('原机另启进程读取同一存档后，第二座普通门仍为26点，与学习版读档一致。');
