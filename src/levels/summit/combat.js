import { doors, wall } from '../isle/make.js';
import { aid, arrive, bridgeWalls, progress } from './bridge.js';
import { teacherAnswer, partBodies } from './teacher.js';
import { at } from './route.js';
import { advance, prettier } from './choice.js';

const barriers = {
  king: [-14, 18], halden: [-65, -51]
};
const bars = Object.fromEntries(Object.entries(barriers).map(([name, limits]) =>
  [name, limits.map(z => wall(-16, 16, z - .15, z + .15, { low: -2, high: 36, name: 'seal' }))]));
export const gates = run => run.stepName === 'wave1' || run.stepName === 'wave2' ? bridgeWalls(run) : bars[run.stepName] ?? [];

function group(run, events, second) {
  const count = second ? 22 : 12, soldiers = second ? 4 : 2;
  const z = second ? 35 : 66;
  for (let i = 0; i < count; i++) {
    const at = { x: (i % 4 - 1.5) * 1.6, z: z - Math.floor(i / 4) * 2, y: 0 };
    doors.addEnemy(run, i < soldiers ? 'soldier' : 'husk', at, 'move', events);
  }
}
export function setup(run, events) {
  const s = run.story, name = run.stepName;
  s.started = false;
  if (name === 'wave1' || name === 'wave2') {
    run.tale.anchor = { part: run.part, x: 0, z: at[name], y: 0, fx: 0, fz: -1 };
  }
  s.assists = {};
  if (name === 'king' || name === 'halden') {
    const e = doors.addGuardian(run, name, { x: 0, z: name === 'king' ? 0 : -60, y: name === 'king' ? 0 : 18 }, events);
    e.calm = run.tick + 60;
    run.tale.entry = { ...run.hero.safe, part: run.part, fx: 0, fz: -1 };
    if (s.offer) { run.tale.offer = { guard: name, until: run.tale.clock + s.offer }; s.offer = 0; }
    if (run.tale.fights[name]?.help) run.help = true;
  }
}
function wave(run, events, second) {
  const s = run.story, z = run.hero.z, friends = run.friends;
  if (!second && z <= 87) aid(run, events, 'antler');
  if (!s.started) {
    if (z > (second ? 45 : 75)) return;
    group(run, events, second);
    s.started = true;
    if (second) aid(run, events, 'listener');
    if (!second && friends.odd === 'helped') {
      aid(run, events, 'odd', run.enemies.filter(e => e.type === 'soldier'));
      for (const e of run.enemies) if (e.type === 'soldier') Object.assign(e, { state: 'dizzy', stateTicks: 360 });
    }
    if (!second && friends.pip === 'helped') aid(run, events, 'pip', run.enemies.slice(-5));
  }
  arrive(run, events);
  const alive = run.enemies.filter(e => e.hp > 0);
  if (second && friends.mirel === 'helped' && run.stepTick >= 180) aid(run, events, 'mirel', alive.slice(-4));
  const near = alive.filter(e => Math.hypot(e.x - run.hero.x, e.z - z) < 5);
  if (near.length >= 4) aid(run, events, 'tide', near.slice(0, 4));
  if (alive.length || run.marks.length || z > (second ? 31 : 59)) return;
  const passage = second ? 'watcher' : friends.nib === 'gone' ? 'latch' : 'door';
  aid(run, events, passage);
  if (second && friends.dorn === 'helped') aid(run, events, 'dorn');
  if (progress(run, passage) < 1 || z > (second ? 17 : 50) || run.hero.air || run.hero.state === 'fallen') return;
  run.enemies = [];
  advance(run, second ? 'king' : 'wave2', events);
  setup(run, events);
  if (second) events.push({ type: 'say', line: 'kingDown', always: true });
}
// Choices stop gravity. A last blow can win in mid-air, or a body can
// push the hero off the slab before the next tick starts his fall.
function landForChoice(run, boss, next, land) {
  const h = run.hero;
  if (!h.air && h.state !== 'fallen' && land(h.x, h.z) === h.y) return;
  const [back, front] = bars[run.stepName], radius = run.tuning.hero.radius;
  const z = at[next], y = land(0, z);
  const clear = p => Math.hypot(p.x - boss.x, p.z - boss.z) >= boss.radius + radius;
  const safe = h.safe;
  const here = safe?.support === 0 && safe.y === y && land(safe.x, safe.z) === y &&
    safe.z > back.z + back.hz + radius && safe.z < front.z - front.hz - radius && clear(safe);
  // The normal Continue point may itself be occupied by the kneeling boss.
  const point = here ? safe : { x: 0, z, y, support: 0 };
  if (!clear(point)) point.x = boss.x > 0 ? -3 : 3;
  Object.assign(h, { x: point.x, y, z: point.z, px: point.x, py: y, pz: point.z, safe: point, on: 0, top: y,
    vx: 0, vy: 0, vz: 0, ramp: 0, haste: 0, roll: false, air: 0, leap: false, airDash: false, juggle: null, airCount: 0,
    cloak: 0, glideSpeed: 0, folded: false, cloakAuto: false, warp: run.tick });
  delete h.closedAt;
  delete h.autoPress;
}

export function fight(run, events, land) {
  const e = run.enemies.find(e => e.guardian);
  if (e?.guard === 'halden') partBodies(run, e);
  if (e?.guard === 'king' && (e.state !== 'tell' || run.status !== 'play')) e.airy = false;
  if (run.status !== 'play') return;
  const name = run.stepName;
  if (name === 'wave1' || name === 'wave2') return wave(run, events, name === 'wave2');
  if (name === 'ascent' && run.hero.z <= -52 && !run.hero.air) {
    advance(run, 'halden', events);
    setup(run, events);
    return;
  }
  if (name !== 'king' && name !== 'halden') return;
  if (e?.guard === 'halden') {
    teacherAnswer(run, e, events);
    // Only a first counter close to victory can still be speaking at
    // the crown. The deadline belongs to this attempt, on its combat clock.
    if (!run.story.prettier && events.some(a => a.type === 'counter')) {
      run.story.prettier = true;
      e.prettierUntil = run.tick + prettier;
      events.push({ type: 'say', line: 'teacherPrettier', always: true });
    }
    if (run.tick >= e.prettierUntil) delete e.prettierUntil;
  }
  if (name === 'halden' && !run.story.again && events.some(a => a.type === 'hit')) {
    run.story.again = true;
    events.push({ type: 'say', line: 'teacherAgain', always: true });
  }
  if (e?.state === 'awake' && !run.marks.length) {
    const next = name === 'king' ? 'lantern' : 'let';
    if (e.prettierUntil > run.tick) {
      run.story.speech = e.prettierUntil - run.tick;
      delete e.prettierUntil;
    }
    landForChoice(run, e, next, land);
    advance(run, next, events);
    // Choice ticks bypass the combat clock, including its hit-stop countdown.
    run.freeze = 0;
    Object.assign(run.hero, { state: 'move', stateTick: 0, move: null, finishId: null });
  }
}
export function intercept(run, hit, events) {
  if (run.friends.nib === 'gone' || run.story.nib || !['king', 'halden'].includes(run.stepName) || hit.way !== 'blow') return false;
  run.story.nib = true;
  run.hero.immune = run.tuning.hero.immune;
  events.push({ type: 'aid', name: 'nib', x: run.hero.x, z: run.hero.z, y: run.hero.y }, { type: 'save', why: 'nib' });
  return true;
}
