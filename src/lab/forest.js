// The forest as a player goes it (isle-forest), for the bots: from the Hearth up the road, the riddle (cut the moss,
// wait for the fire to cross the pool on the dead tree), over the brook to the burning tree, the flame, through the
// thicket to the glade, the four torches from Old Antler's back, the three roots in his first part, then the fight as
// any other (the bot's own), and the bowl on his back. It reads what is seen: places, the board's pose, the marks.
import { body, distance, lowBlow, touches } from '../enemies.js';
import { edgeAt } from '../blows.js';
import { groundOf } from '../levels/ground.js';
import { directions } from './dodge.js';
import { KINDS, indexOf, placeOf, whole } from '../toys.js';
import { levelOf } from '../levels/index.js';
import { MUSHROOMS, RIDDLE } from '../levels/isle/forest/toys.js';
import { BACK } from '../levels/isle/forest/script.js';
import { BED, EDGES, EMBER, GLADE, RIM_WALLS, inBed } from '../levels/isle/forest/land.js';
import { ROOTS, STATIONS, TORCHES, onBoard, points } from '../levels/isle/forest/antler.js';
import { PLACES, sample } from '../levels/isle/forest/antlerPath.js';
import { ROAD_LINES, ROOMS } from '../levels/isle/forest/rooms.js';

const HEARTH_WAY = [[-20, -176], [-46, -200], [-72, -214]];
// The road of the story itself (rooms.js ROAD_LINES, one list): from the way in to the bank, over the brook north of
// the pool, and from the burning tree on to the glade.
const ROAD_IN_LINE = ROAD_LINES[0], AT_BANK = ROAD_IN_LINE.findIndex(([x, z]) => x === -128 && z === -203.5);
const ROAD = ROAD_IN_LINE.slice(1, AT_BANK + 1);
const OVER = ROAD_IN_LINE.slice(AT_BANK + 2, -1);
const TO_GLADE = ROAD_LINES[1];

/** The next point of a way not yet reached (within `near`), kept in memory under `key`. */
function along(memory, key, way, hero, near = 1.4) {
  let i = memory[key] ?? 0;
  while (i < way.length && Math.hypot(way[i][0] - hero.x, way[i][1] - hero.z) < near) i++;
  memory[key] = i;
  return i < way.length ? way[i] : null;
}
const toward = (hero, [x, z], speed = 1) => {
  const dx = x - hero.x, dz = z - hero.z, d = Math.hypot(dx, dz) || 1;
  return { x: dx / d * speed, z: dz / d * speed };
};
/** Stand at `spot`, face `at`, strike once each time the blade is free. */
function strikeFrom(run, memory, spot, at) {
  const { hero } = run;
  if (Math.hypot(spot[0] - hero.x, spot[1] - hero.z) > .45) return toward(hero, spot, .8);
  const dx = at[0] - hero.x, dz = at[1] - hero.z, d = Math.hypot(dx, dz) || 1;
  const free = hero.state === 'move' && !run.buttons.strike && run.tick - (memory.struck ?? -99) > 24;
  if (free) memory.struck = run.tick;
  return { x: dx / d * .05, z: dz / d * .05, strike: free };
}

/**
 * A walk in the forest steered round what a person sees and keeps off: burning grass and the grass beside it that
 * will catch next (unless burnt out already), and once Old Antler fights on the ground, the mushrooms of his stations
 * (one throws the hero 13 m up, onto his back or onto the grass). A search over the fire's own 2 m cells to where the
 * walk was going; with no way through, the hero waits (a fire burns out in five seconds).
 */
const HOLES = new Map();
export function aside(run, order) {
  const { hero } = run, { x = 0, z = 0 } = order, d = Math.hypot(x, z);
  if (run.level !== 'isle' || run.part !== 'forest' || !d || hero.air) return order;
  const antler = run.enemies.find(e => e.guard === 'antler');
  // His empty bed once he is up: 4.4 m deep, walled but for the ramp at its east end. Down in it, out up the ramp; on
  // the ground, round it (a way across goes in and cannot climb out the far side).
  const bedOpen = antler && run.story?.antler?.mode === 'fight';
  if (bedOpen && inBed(hero.x, hero.z)) {
    const rx = BED.x1 + 2 - hero.x, rz = (BED.z0 + BED.z1) / 2 - hero.z, rd = Math.hypot(rx, rz) || 1;
    return { ...order, x: rx / rd * d, z: rz / rd * d };
  }
  const cells = cellsOf(run), spent = run.world?.cells.spent ?? {};
  const shrooms = antler && antler.part > 0 ? STATIONS.map(st => st.mushroom) : [];
  const nearShroom = shrooms.some(m => Math.hypot(m.x - hero.x, m.z - hero.z) < 8);
  const nearBed = bedOpen && Math.hypot(hero.x - (BED.x0 + BED.x1) / 2, hero.z - (BED.z0 + BED.z1) / 2) < 22;
  if (!nearShroom && !nearBed && !cells.some(b => Math.hypot((b.i + .5) * CELL - hero.x, (b.j + .5) * CELL - hero.z) < 24)) return order;
  const fire = new Set(cells.map(b => `${b.i},${b.j}`));
  const ground = groundOf(run);
  const blocked = (i, j) => {
    const k = `${i},${j}`, cx = (i + .5) * CELL, cz = (j + .5) * CELL;
    if (fire.has(k)) return true;
    if (!spent[k] && [[1, 0], [-1, 0], [0, 1], [0, -1]].some(([di, dj]) => fire.has(`${i + di},${j + dj}`))) return true;
    if (shrooms.some(m => Math.hypot(m.x - cx, m.z - cz) < 1.1 + run.tuning.hero.radius + 1)) return true;
    if (bedOpen && [[0, 0], [1, 1], [1, -1], [-1, 1], [-1, -1]].some(([a, b]) => inBed(cx + a, cz + b))) return true;
    // The land does not change under the fight: its holes are asked once a cell.
    if (!HOLES.has(k)) HOLES.set(k, ground.hole(cx, cz, run));
    return HOLES.get(k);
  };
  // Where the walk goes: 12 m along it at most (the foe it walks to, or the next point of its way).
  const ux = x / d, uz = z / d, goal = { i: Math.floor((hero.x + ux * 12) / CELL), j: Math.floor((hero.z + uz * 12) / CELL) };
  const start = { i: Math.floor(hero.x / CELL), j: Math.floor(hero.z / CELL) };
  // The straight way is good when its cells are clear.
  let straight = true;
  for (let t = .5; t <= 6 && straight; t += .5) if (blocked(Math.floor((hero.x + ux * t) / CELL), Math.floor((hero.z + uz * t) / CELL))) straight = false;
  if (straight) return order;
  const key = (i, j) => `${i},${j}`, from = new Map([[key(start.i, start.j), null]]), queue = [start];
  let found = null, best = null, bestGap = Infinity;
  while (queue.length && !found) {
    const c = queue.shift();
    const gap = Math.hypot(c.i - goal.i, c.j - goal.j);
    if (gap < bestGap) { bestGap = gap; best = c; }
    if (gap <= 1) { found = c; break; }
    for (const [di, dj] of [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [1, -1], [-1, 1], [-1, -1]]) {
      const n = { i: c.i + di, j: c.j + dj }, k = key(n.i, n.j);
      if (from.has(k) || Math.abs(n.i - start.i) > 12 || Math.abs(n.j - start.j) > 12 || blocked(n.i, n.j)) continue;
      // A diagonal step needs both sides open: no corner cut through a flame.
      if (di && dj && (blocked(c.i + di, c.j) || blocked(c.i, c.j + dj))) continue;
      from.set(k, c);
      queue.push(n);
    }
  }
  // No way to it: closer is no good unless the search found ground nearer than here.
  const end = found ?? (best && bestGap < Math.hypot(start.i - goal.i, start.j - goal.j) - 1 ? best : null);
  if (!end) return { ...order, x: 0, z: 0 };
  let step = end;
  while (from.get(key(step.i, step.j)) && (from.get(key(step.i, step.j)).i !== start.i || from.get(key(step.i, step.j)).j !== start.j)) step = from.get(key(step.i, step.j));
  const tx = (step.i + .5) * CELL - hero.x, tz = (step.j + .5) * CELL - hero.z, td = Math.hypot(tx, tz) || 1;
  return { ...order, x: tx / td * d, z: tz / td * d };
}

const CELL = 2;
/** The cells of smouldering embers (the riddle's): they warm and never burn anyone, so nobody runs from them. */
let EMBER_CELLS = null;
const embersOf = run => EMBER_CELLS ??= new Set((indexOf(levelOf(run))?.things ?? []).filter(t => KINDS[t.kind]?.smoulder)
  .map(t => `${Math.floor(t.x / CELL)},${Math.floor(t.z / CELL)}`));
/** The burning cells that burn. */
/**
 * The burning cells that burn, and as cells too the things that burn (a tree, a bush: they hurt whoever comes within
 * their reach), each the cells its body covers; one that burns has burnt longer than its warning.
 */
function cellsOf(run) {
  const cells = (run.world?.cells.burning ?? []).filter(b => !embersOf(run).has(b.k));
  const index = indexOf(levelOf(run));
  for (const [id, st] of Object.entries(run.world?.toys ?? {})) {
    if (!((st.burn ?? 0) > run.tick)) continue;
    const thing = index?.byId.get(Number(id));
    if (!thing) continue;
    const at = placeOf(run, thing), r = (KINDS[thing.kind]?.r ?? 1) + .6;
    for (let i = Math.floor((at.x - r) / CELL); i <= Math.floor((at.x + r) / CELL); i++) for (let j = Math.floor((at.z - r) / CELL); j <= Math.floor((at.z + r) / CELL); j++) {
      const k = `${i},${j}`;
      if (Math.hypot((i + .5) * CELL - at.x, (j + .5) * CELL - at.z) < r + CELL * .7 && !cells.some(b => b.k === k)) cells.push({ k, i, j, at: run.tick - 99, seen: run.tick - 99 });
    }
  }
  return cells;
}
/** Whether a body at (x, z) stands in a burning cell (with the hero's radius round it). */
const inFire = (run, x, z) => cellsOf(run).some(b => Math.abs((b.i + .5) * CELL - x) < CELL / 2 + run.tuning.hero.radius &&
  Math.abs((b.j + .5) * CELL - z) < CELL / 2 + run.tuning.hero.radius);
/** How far (x, z) is from the nearest burning cell's middle. */
const fireGap = (run, x, z) => Math.min(Infinity, ...cellsOf(run).map(b => Math.hypot((b.i + .5) * CELL - x, (b.j + .5) * CELL - z)));

/**
 * The way out of burning grass, as a person sees it: a place the fire will not take in a moment (burnt out already,
 * or 3 m from any flame), the nearest of those along sixteen ways, past no body (Old Antler's flank holds one fast),
 * over no drop, out of the warnings on the ground; a flame crossed costs as much as a long way round, since one
 * that has burnt half a second hurts. The place is kept while it stays good: a person runs the way he chose.
 */
function outOfFire(run, memory) {
  const { hero } = run, spent = run.world?.cells.spent ?? {}, ground = groundOf(run), r = run.tuning.hero.radius;
  const fresh = (x, z) => cellsOf(run).every(b => !(Math.abs((b.i + .5) * CELL - x) < CELL / 2 + r && Math.abs((b.j + .5) * CELL - z) < CELL / 2 + r) ||
    run.tick - (b.seen ?? b.at) < 12);
  const bodies = run.enemies.filter(e => body(e) && e.hp > 0).map(e => ({ x: e.x, z: e.z, r: e.radius + r + .1 }));
  const marks = run.marks.filter(m => !m.done && !lowBlow(m));
  const burnt = (x, z) => spent[`${Math.floor(x / CELL)},${Math.floor(z / CELL)}`] && !inFire(run, x, z);
  const good = (x, z) => !inFire(run, x, z) && (burnt(x, z) || fireGap(run, x, z) >= 4.5);
  const kept = memory.fire;
  if (kept && run.tick - kept.at < 90 && !inFire(run, kept.x, kept.z) && fireGap(run, kept.x, kept.z) >= 3.5 && Math.hypot(kept.x - hero.x, kept.z - hero.z) > .4) {
    const dx = kept.x - hero.x, dz = kept.z - hero.z, d = Math.hypot(dx, dz);
    if (fresh(hero.x + dx / d * .6, hero.z + dz / d * .6)) return { x: dx / d, z: dz / d };
  }
  const before = kept && { x: kept.ux, z: kept.uz };
  delete memory.fire;
  if (!inFire(run, hero.x, hero.z) && fireGap(run, hero.x, hero.z) >= 2.4) return null;
  let best = null;
  for (const { x: ux, z: uz } of directions) {
    let crossed = 0;
    for (let t = .5; t <= 12; t += .5) {
      const x = hero.x + ux * t, z = hero.z + uz * t;
      if (bodies.some(b => Math.hypot(b.x - x, b.z - z) < b.r) || ground.hole(x, z, run) || edgeAt(run, { x, z }, hero.y)) break;
      if (inFire(run, x, z)) { if (!fresh(x, z)) crossed++; continue; }
      if (!good(x, z)) continue;
      // A person does not turn about on the way he chose: going back costs more.
      const back = before && ux * before.x + uz * before.z < 0 ? 0 : 0;
      const cost = t + crossed * 6 + back + (marks.some(m => touches(m, { x, z }, r)) ? 4 : 0);
      if (!best || cost < best.cost) best = { cost, x, z, ux, uz };
      break;
    }
  }
  if (!best) return null;
  memory.fire = { at: run.tick, x: best.x, z: best.z, ux: best.ux, uz: best.uz };
  return { x: best.ux, z: best.uz };
}

/** Whether the next violet mark on the hero is a low one a jump clears, landing soon. */
function jumpOver(run) {
  const { hero } = run;
  return run.marks.some(m => m.jump && !m.done && m.due - run.tick <= 8 && m.due - run.tick >= 3 && Math.hypot(m.x - hero.x, m.z - hero.z) < (m.r || m.length || 6) + 1);
}

/**
 * The forest's order for this tick, or null when the bot's own way (its fight, its walk) is right. `style` is the
 * bot's ('careful' for the walker).
 */
export function forestOrder(run, memory, style = 'careful', walks = true) {
  if (run.level !== 'isle' || run.status !== 'play') return null;
  const { hero } = run;
  if (run.part === 'hearth') {
    const next = along(memory, 'hearth', HEARTH_WAY, hero, 2);
    return toward(hero, next ?? ROAD[0]);
  }
  if (run.part !== 'forest') return null;
  // Out of a fire first: away from the burning cells round him (a person sees the flames).
  const burning = cellsOf(run).filter(b => Math.hypot((b.i + .5) * 2 - hero.x, (b.j + .5) * 2 - hero.z) < 3.2);
  if (burning.length && !hero.air && hero.on !== 'antler') {
    const out = outOfFire(run, memory);
    if (out) return { ...out, run: true };
    // In it with no clear way: away from its middle.
    if (inFire(run, hero.x, hero.z)) {
      const cx = burning.reduce((t, b) => t + (b.i + .5) * 2, 0) / burning.length, cz = burning.reduce((t, b) => t + (b.j + .5) * 2, 0) / burning.length;
      const dx = hero.x - cx, dz = hero.z - cz, d = Math.hypot(dx, dz) || 1;
      return { x: dx / d, z: dz / d, run: true };
    }
  }
  const s = run.story, a = s.antler;
  const antler = run.enemies.find(e => e.guard === 'antler');
  // His first part: on his back, the roots; a low blow jumped.
  // A masher does not think of roots: it strikes where it stands (the bot's own way).
  if (antler && antler.part === 0 && a.mode === 'fight' && style !== 'masher') {
    const sm = sample(a.clip, (run.tick - a.since) / 60), pts = points(a, sm), c = s.board.pose;
    if (hero.on !== 'antler') {
      // Fallen off: to the mushroom under his left flank, which throws one back up.
      const st = STATIONS.reduce((b, x) => Math.hypot(x.root.x - antler.x, x.root.z - antler.z) < Math.hypot(b.root.x - antler.x, b.root.z - antler.z) ? x : b);
      // A mushroom one walks onto only hops: near it, jump onto it.
      const near = Math.hypot(st.mushroom.x - hero.x, st.mushroom.z - hero.z) < 2.2;
      return { ...toward(hero, [st.mushroom.x, st.mushroom.z]), jump: near && !hero.air };
    }
    if ((style === 'careful' || style === 'skilled') && jumpOver(run)) return { jump: !hero.air };
    const name = ROOTS.find(r => s.roots[r] < BACK.burns);
    if (!name) return {};
    const p = pts.roots[name], dx = c.x - p.x, dz = c.z - p.z, d = Math.hypot(dx, dz) || 1;
    // A borrowed flame from a lit torch if the blade is cold.
    if (!run.powers.flame && !(hero.litUntil > run.tick)) {
      const t = pts.torches.FL, tx = c.x - t.x, tz = c.z - t.z, td = Math.hypot(tx, tz) || 1;
      return strikeFrom(run, memory, [t.x + tx / td * 1.5, t.z + tz / td * 1.5], [t.x, t.z]);
    }
    return strikeFrom(run, memory, [p.x + dx / d * 1.3, p.z + dz / d * 1.3], [p.x, p.z]);
  }
  if (!walks || run.enemies.some(e => e.hp > 0 && e.state !== 'dead' && !e.pretends && distance(e, hero) < 12)) return null;
  // The way in.
  if (!s.ring && s.flame === 'waiting') {
    const next = along(memory, 'road', ROAD, hero);
    if (next) return toward(hero, next);
    const moss = RIDDLE.moss.find(m => whole(run, m));
    // From the road's side of the tuft (-z): its other side is the lip over the water. The torch stays out of the arc.
    if (moss) return strikeFrom(run, memory, [moss.x, moss.z - 2.4], [moss.x, moss.z]);
    // Wait out of the fire on the road while it crosses the water on the dead tree.
    return toward(hero, [-124, -203], Math.hypot(-124 - hero.x, -203 - hero.z) > .6 ? 1 : 0);
  }
  if (s.flame === 'waiting') {
    const next = along(memory, 'over', OVER, hero);
    return next ? toward(hero, next) : toward(hero, [EMBER.x + 2.6, EMBER.z]);
  }
  if (s.flame === 'scene') return {};
  if (a.mode === 'sleep') {
    const next = along(memory, 'glade', TO_GLADE, hero, 2);
    if (next) return toward(hero, next);
    const sm = sample(a.clip, (run.tick - a.since) / 60), pts = points(a, sm), c = s.board.pose;
    const i = s.torches.findIndex(lit => !lit);
    if (i < 0) return toward(hero, [c.x, c.z]);
    const t = pts.torches[TORCHES[i]], dx = c.x - t.x, dz = c.z - t.z, d = Math.hypot(dx, dz) || 1;
    return strikeFrom(run, memory, [t.x + dx / d * 1.6, t.z + dz / d * 1.6], [t.x, t.z]);
  }
  if (a.mode === 'wake' || a.mode === 'healed' || a.mode === 'home' || a.mode === 'lying') return {};
  if (a.mode === 'rest' && !run.lit?.includes('forest')) {
    const bowl = onBoard(a.root, sample('Rest', 0), PLACES.bowl);
    if (Math.hypot(bowl.x - hero.x, bowl.z - hero.z) > 1.2) return toward(hero, [bowl.x, bowl.z], .8);
    return { power: run.tick % 20 === 0, powerHeld: run.tick % 20 < 10 };
  }
  void GLADE;
  return null;
}

// ---------------------------------------------------------------- the wanderer

/**
 * The wanderer (check.py forest's eye test, the driver's order after the third blind player): not the walker on the
 * road, but someone who goes into every room and up the way above and looks round: from the hall the dim way to the
 * felling, Pip, the well, the Elder's brook, into the glade, back by the road to the thicket, the burning tree, over the
 * brook to the bank and the hall; then up the fork mushroom to the decks, across them and down the root ridge into the
 * glade. In each room a few steps to points of its own. Stuck for 3 s, it goes on to the next point.
 */
const roomPoints = (r, n, salt) => [[r.x, r.z], ...Array.from({ length: n }, (_, i) => {
  const a = (i * 2.4 + salt) % (2 * Math.PI), k = .45 + .3 * ((i * 7 + salt) % 3) / 2;
  return [r.x + Math.cos(a) * r.r * k, r.z + Math.sin(a) * r.r * k];
})];
const R = ROOMS;
const TOUR = [
  ...roomPoints(R.hall, 3, 1), [-118, -235], [-124, -237], [-129, -237.5], ...roomPoints(R.felling, 3, 2), [-131, -240], [-124, -245], ...roomPoints(R.pip, 1, 3),
  [-124, -253], [-127, -255], ...roomPoints(R.well, 2, 4), [-136, -265], [-145, -268], ...roomPoints(R.elder, 3, 5), [-166, -256], [-176, -256], [-184, -256],
  ...roomPoints(R.glade, 5, 6), [-172, -222], [-171, -217], [-168, -210], [-168, -198], [-167, -188], ...roomPoints(R.thicket, 2, 7),
  [-183, -182], [-195, -181], [-207, -177], [R.beach.x, R.beach.z], [-207, -177], [-195, -181], [-183, -182], [-164, -196], ...roomPoints(R.ember, 2, 9),
  [-157, -197], [-152, -184], [-148, -178], [-141, -178], [-137, -184], [-131, -190], ...roomPoints(R.bank, 2, 10), [-128, -203.5], [-114, -204],
  ...roomPoints(R.hall, 2, 11),
  // The way above: the fork mushroom (jumped onto), T1, the bridge, T2, the gap to T3, the ridge down.
  { at: [-118, -215.8], jump: true, up: 24 }, [-120, -210],
  // T1's brazier lights the blade; the thorns on the bridge burn from it.
  { at: [-121.6, -209.6], strike: [-123, -209.5] }, { at: [-125, -210], strike: [-126.5, -210] }, { at: [-126.6, -210], strike: [-128, -210] },
  [-132, -210], [-139, -210], [-141, -210], { at: [-154, -210], jump: true, gap: true, edge: -145.3 },
  [-155, -210], [-158, -216], [-158, -230], [-158, -240], [-167, -238], ...roomPoints(R.glade, 2, 12)
].map(p => Array.isArray(p) ? { at: p } : p)
  // Not onto the Elder's mushrooms on the way: they throw one up his shelves (a way of its own, not the wanderer's).
  .filter(p => p.jump || !Object.values(MUSHROOMS).some(m => m.id !== MUSHROOMS.hall.id && Math.hypot(m.x - p.at[0], m.z - p.at[1]) < 4));

export function wanderer(run, memory) {
  const { hero } = run;
  memory.wander ??= { i: 0, best: Infinity, since: run.tick, x: hero.x, z: hero.z };
  const w = memory.wander;
  // Put back elsewhere (a fall, a retry): on from the tour's nearest point there.
  if (Math.hypot(hero.x - w.x, hero.z - w.z) > 8) {
    let best = Infinity;
    TOUR.forEach((q, k) => { const e = Math.hypot(q.at[0] - hero.x, q.at[1] - hero.z); if (e < best) { best = e; w.i = k; } });
    w.since = run.tick; w.best = Infinity;
  }
  w.x = hero.x; w.z = hero.z;
  let p = TOUR[w.i % TOUR.length];
  const d = Math.hypot(p.at[0] - hero.x, p.at[1] - hero.z);
  // A jump point is passed once its jump is in the air; a plain one when reached.
  // A strike point: there, a few blows toward its thing (a brazier, thorns), then on.
  const done = p.gap ? w.jumped && !hero.air && hero.x < -151 : p.jump ? hero.y > p.up : p.strike ? d < 1 && (w.blows ?? 0) >= 4 : d < 1.3;
  w.start ??= run.tick;
  if (done || run.tick - w.since > (p.jump ? 360 : 180) || run.tick - w.start > 600) {
    w.i++; w.best = Infinity; w.since = w.start = run.tick; w.jumped = false; w.dashed = false; w.blows = 0;
    p = TOUR[w.i % TOUR.length];
  } else if (d < w.best - .3) { w.best = d; w.since = run.tick; }
  // A person's habit (my own hands, 28 Dec): now and then he walks into a wall for a second or two and then turns along
  // it. Every 10 s on the ground, away from a jump or a strike: into the nearest trunk, root or rim within 7 m for 1.5 s,
  // then 1.5 s along it.
  if (!p.jump && !p.strike && !hero.air) {
    const press = w.press;
    if (press && run.tick < press.until) {
      const along = run.tick > press.until - 90;
      return along ? { x: -press.dz, z: press.dx } : { x: press.dx, z: press.dz };
    }
    if (run.tick - (w.pressedAt ?? 0) > 600) {
      w.pressedAt = run.tick;
      let best = null;
      for (const c of [...EDGES.filter(e => !e.box && e.r && e.name !== 'elder'), ...RIM_WALLS]) {
        const gap = Math.hypot(c.x - hero.x, c.z - hero.z) - c.r;
        if (gap < 7 && (!best || gap < best.gap)) best = { gap, c };
      }
      if (best) {
        const dx = best.c.x - hero.x, dz = best.c.z - hero.z, n = Math.hypot(dx, dz) || 1;
        w.press = { dx: dx / n, dz: dz / n, until: run.tick + 180 };
        return { x: dx / n, z: dz / n };
      }
    }
  }
  if (p.strike && d < 1) {
    const fx = p.strike[0] - hero.x, fz = p.strike[1] - hero.z, f = Math.hypot(fx, fz) || 1, free = hero.state === 'move';
    if (free && run.tick % 20 === 0) w.blows = (w.blows ?? 0) + 1;
    return { x: fx / f * .05, z: fz / f * .05, strike: free && run.tick % 20 === 0 };
  }
  const out = toward(hero, p.at);
  // A jump point: onto the fork mushroom (jump from standing on it), over the gap (jump at its edge, running).
  // Over the gap: a run from the deck's far side, the jump at its edge, a dash in the air.
  if (p.gap) { out.run = true; if (w.jumped && hero.air > 12 && !w.dashed) { out.dash = true; w.dashed = true; } }
  if (p.jump && !hero.air && !w.jumped && (p.gap ? hero.x <= p.edge : d < .6)) { out.jump = true; w.jumped = true; }
  // On the mushroom: stand still and jump, and let its throw do the rest.
  if (p.jump && !p.gap && (d < .6 || hero.air)) { out.x = 0; out.z = 0; }
  return out;
}
