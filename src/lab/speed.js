import { BOTS, LAB_BOTS, newMemory } from './bots.js';
import { WHOLE } from './stair.js';
import { whenPassed } from '../metrics/card.js';
import { cardName } from '../metrics/device.js';
import { WHY, reason } from '../metrics/frames.js';
import { addEnemy } from '../enemies.js';
import { floor } from '../levels/ground.js';
import { LEVELS } from '../levels/index.js';
import { FIRES } from '../story.js';
import { freshShaders } from './fresh.js';
import { CELL, apply, indexOf, light, rest, worldOf } from '../toys.js';

// Limits apply after the first second of each place, where the new picture settles.
const LIMITS = [
  { verdict: 'Steady', fps: 29, missed: .02, longest: 50, slow: false },
  { verdict: 'Almost steady', fps: 24, missed: .05, longest: 100, slow: true },
  { verdict: 'Not steady', fps: 0, missed: Infinity, longest: Infinity, slow: true }
];
// The route is a first launch: the vigil, its fall into the water, the shore, then the meadow.
// A part with `until` ends at a game state or story step. `after: 'water'` goes on from the
// part before and measures from the end of the dark water: behind the veil the next place is built, and no picture is
// shown, so that time is reported apart (the veil's bubbles move on the compositor).
const ROUTE = { v: 5, parts: [
  { level: 'vigil', step: 'bridge', seed: 7, seconds: 60, until: { step: 'horde' }, bot: 'walker', name: 'Vigil bridge' },
  { level: 'vigil', carry: true, seconds: 120, until: { wave: 3 }, bot: 'walker', name: 'Vigil waves 1 and 2' },
  { level: 'vigil', carry: true, seconds: 60, until: { step: 'colossus' }, bot: 'walker', name: 'Vigil third wave' },
  { level: 'vigil', carry: true, seconds: 85, until: { step: 'king' }, bot: 'walker', name: 'The guardian' },
  { level: 'vigil', carry: true, seconds: 140, until: { step: 'fall' }, bot: 'careful', name: 'The King' },
  { level: 'vigil', carry: true, seconds: 60, until: 'water', bot: 'idle', name: 'The fall' },
  { level: 'meadow', after: 'water', seconds: 60, until: 'menu', bot: 'idle', name: 'The shore' },
  { level: 'meadow', from: 'shore', seed: 7, seconds: 8, bot: 'walker', name: 'Meadow from the cove' },
  { level: 'meadow', step: 'grass', seed: 7, seconds: 11, bot: 'walker', name: 'Meadow grass' },
  { level: 'meadow', step: 'court', seed: 7, seconds: 30, untilClear: true, bot: 'walker', name: 'Court fight' },
  { level: 'meadow', step: 'warden', seed: 7, seconds: 16, bot: 'careful', name: 'The Warden' }
] };

// ?lab=bench&route=horde: the vigil's crowd. The crowd's
// third wave is measured whole, 24 shades standing: it fails if the waves before it do not lead there in time.
const HORDE = { v: 'horde-2', parts: [
  { level: 'vigil', step: 'horde', seed: 7, seconds: 120, until: { wave: 3 }, bot: 'walker', name: 'Vigil waves 1 and 2' },
  { level: 'vigil', carry: true, seconds: 20, bot: 'idle', name: 'Vigil third wave' }
] };
// ?lab=bench&route=border: the flight from the yard's tower over the sea to the Hearth, across the border of two parts.
// The picture streams the Hearth on the way: the longest gap, the draws, the triangles and the memory held are kept.
const BORDER = { v: 'border-1', parts: [
  { level: 'yard', from: 'tower', seed: 7, seconds: 40, bot: 'flier', name: 'Border flight', counts: true }
] };
// ?lab=bench&route=yard: the worst case of the yard's toys (task 1.6): 48 cells burning, a tree falling, five gourds
// going off, eight foes awake in the fire. The fire is lit again whenever it runs low, so it lasts the whole part.
const YARD = { v: 'yard-1', parts: [
  { level: 'yard', seed: 7, seconds: 20, bot: 'yardFire', prepare: 'yard', name: 'Yard worst case', counts: true }
] };
// ?lab=bench&route=strike: what a chain of strikes costs the picture. Tavi stands in the meadow's bowl on the crag's
// top and strikes a chain of three every second for 20 s: first with the shard and its blade of light, then with
// Halden's whole sword of plain steel (all four fires), so the light's own cost shows as the difference.
const STRIKE = { v: 'strike-1', parts: [
  { level: 'isle', seed: 7, seconds: 20, bot: 'chain', prepare: 'bowlLight', name: 'Chain, blade of light', counts: true },
  { level: 'isle', seed: 7, seconds: 20, bot: 'chain', prepare: 'bowlSteel', name: 'Chain, plain steel', counts: true }
] };
// ?lab=bench&route=isle: the isle's own places of the hour as a player meets them, each from a set-up: the meadow's
// grass walk, the court's fight, the stair from the breach to the bowl, the first fire's sunrise film, the first
// flight to the Hearth, the Hearth's square (isle-meadow's bench, four-fires).
const ISLE = { v: 1, parts: [
  { level: 'isle', step: 'grass', seed: 7, seconds: 20, bot: 'walker', name: 'Isle grass walk' },
  { level: 'isle', step: 'court', seed: 7, seconds: 30, untilClear: true, bot: 'walker', name: 'Isle court fight' },
  { level: 'isle', seed: 7, seconds: 35, bot: 'stair', prepare: 'stairFoot', name: 'Stair to the bowl', counts: true },
  { level: 'isle', seed: 7, seconds: 22, bot: 'idle', prepare: 'bowlFilm', name: 'Sunrise film', counts: true },
  { level: 'isle', seed: 7, seconds: 30, bot: 'glider', prepare: 'flight', name: 'First flight', counts: true },
  { level: 'isle', seed: 7, seconds: 15, bot: 'idle', prepare: 'hearth', name: 'Hearth square', counts: true }
] };
export const ROUTES = { first: ROUTE, horde: HORDE, border: BORDER, yard: YARD, strike: STRIKE, isle: ISLE };

/** In the meadow's bowl on the crag's top, facing north, nothing awake: the fires lit are `lit`. */
function inBowl(run, lit) {
  const bowl = LEVELS.isle.parts.find(p => p.name === 'meadow').anchors.find(p => p.y === 46);
  const under = floor(run, bowl.x, bowl.z, 99), y = under?.y ?? bowl.y;
  run.enemies = [];
  run.lit = lit;
  if (run.tale) run.tale.phase = 'isle';
  Object.assign(run.story, { bowl: lit.length ? 'lit' : 'cold', jumpTold: true, flown: true });
  run.stepName = 'free';
  Object.assign(run.hero, { x: bowl.x, z: bowl.z, y, px: bowl.x, pz: bowl.z, py: y, top: y, on: under?.id ?? 0, air: 0, vy: 0,
    fx: 0, fz: -1, hearts: 999, maxHearts: 999, state: 'move', stateTick: 0, move: null,
    safe: { x: bowl.x, z: bowl.z, y, support: under?.id ?? 0 } });
}

/** Every cell of the yard's east field at once, each from where it stands. */
function lightField(run) {
  const index = indexOf(LEVELS.yard);
  for (let x = 15; x < 22; x += 2) for (let z = -19; z < 14; z += 2) light(run, index, Math.floor(x / CELL), Math.floor(z / CELL), { by: 'hero', ox: x, oz: z }, []);
}

/** Set-ups a part names with `prepare`, run once its run starts. */
const PREPARE = {
  bowlLight: run => inBowl(run, []),
  // At the stair's foot on the ledge out of the breach, after the Watcher: the breach open, nobody awake.
  stairFoot(run) {
    const [x, z] = WHOLE[0], under = floor(run, x, z, 99), y = under?.y ?? 1.6;
    run.enemies = [];
    if (run.tale) run.tale.phase = 'isle';
    run.stepName = 'free';
    Object.assign(run.gates, { breach: 'open', heap: 'open' });
    Object.assign(run.hero, { x, z, y, px: x, pz: z, py: y, top: y, on: under?.id ?? 0, air: 0, vy: 0, fx: -1, fz: 0,
      hearts: 999, maxHearts: 999, state: 'move', stateTick: 0, safe: { x, z, y, support: under?.id ?? 0 } });
    run.story.stairBench = 0;
  },
  // At the cold bowl with Flick's words said: the fire takes on the next tick and its film plays.
  bowlFilm(run) {
    inBowl(run, []);
    Object.assign(run.story, { bowl: 'words', bowlTick: 1e6 });
  },
  // On the crag's top after the memory, facing the Hearth, the first flight not yet flown.
  flight(run) {
    inBowl(run, ['meadow']);
    const { hero } = run, d = Math.hypot(hero.x, 180 + hero.z);
    Object.assign(run.story, { bowl: 'lit', jumpTold: true, flown: false });
    if (run.tale) run.tale.memory = 0;
    run.arts = { ...(run.arts ?? {}), counter: true };
    Object.assign(hero, { fx: -hero.x / d, fz: (-180 - hero.z) / d });
  },
  // On the Hearth's square after the first fire.
  hearth(run) {
    const x = 0, z = -170, under = floor(run, x, z, 99), y = under?.y ?? 2;
    run.enemies = [];
    run.lit = ['meadow'];
    if (run.tale) run.tale.phase = 'isle';
    Object.assign(run.hero, { x, z, y, px: x, pz: z, py: y, top: y, on: under?.id ?? 0, air: 0, vy: 0, fx: 0, fz: -1,
      hearts: 999, maxHearts: 999, state: 'move', stateTick: 0, safe: { x, z, y, support: under?.id ?? 0 } });
  },
  bowlSteel: run => inBowl(run, [...FIRES]),
  yard(run) {
    worldOf(run);
    const index = indexOf(LEVELS.yard), under = floor(run, 24, -6, 99);
    Object.assign(run.hero, { x: 24, z: -6, y: under.y, px: 24, pz: -6, py: under.y, fx: -1, fz: 0, hearts: 999, maxHearts: 999 });
    for (let n = 0; n < 8; n++) addEnemy(run, 'blob', { x: 15 + n % 3 * 2.5, z: -18 + n * 3 }, 'move', []).hp = 1e6;
    lightField(run);
    apply(run, index.byId.get(9101), 'hammer', { by: 'hero', x: 17, z: -12 }, []);
    apply(run, index.byId.get(9140), 'sword', { by: 'hero', x: -31, z: 22.5, ox: -30, oz: 22.5 }, []);
  }
};

/** Drivers of the lab routes that no fight needs: the flier steps off the tower, glides north and drops on the Hearth. */
const DRIVERS = {
  glider: LAB_BOTS.glider,
  // Up the rock's stair along its middle (lab/stair.js WHOLE), point by point; at the top it stands.
  stair(run) {
    const { hero, story } = run;
    let i = story.stairBench ?? 0;
    while (i < WHOLE.length && Math.hypot(WHOLE[i][0] - hero.x, WHOLE[i][1] - hero.z) < 1.2) i++;
    story.stairBench = i;
    if (i >= WHOLE.length) return { x: 0, z: 0, choose: 0 };
    const dx = WHOLE[i][0] - hero.x, dz = WHOLE[i][1] - hero.z, d = Math.hypot(dx, dz) || 1;
    return { x: dx / d, z: dz / d, choose: 0 };
  },
  // Stands by the burning field; when the fire runs low it grows the grass again and lights all of it.
  yardFire(run) {
    if (run.world && run.world.cells.burning.length < 40) {
      rest(run);
      lightField(run);
    }
    return { x: 0, z: 0, choose: 0 };
  },
  // A chain of three strikes every second, standing still: a press on ticks 0, 18 and 36 of each 60.
  chain(run) {
    const t = run.tick % 60;
    return { x: 0, z: 0, strike: t === 0 || t === 18 || t === 36, choose: 0 };
  },
  flier(run) {
    const { hero } = run, over = Math.hypot(hero.x, hero.z + 180) < 12;
    return { x: 0, z: over ? 0 : -1, jumpHeld: !over, choose: 0 };
  }
};

/** A part's `until`: a game state, a story step, or a wave of the vigil's crowd. */
export function reachedEnd(until, state, run) {
  if (typeof until === 'string') return until === state;
  if (until?.wave) return run?.level === 'vigil' && run.stepName === 'horde' && run.story.wave >= until.wave;
  return !!until && until.step === run?.stepName;
}

// A court part runs until its fight is over (bounded by its seconds), so every enemy of it is measured.
export function courtDone(part, run) {
  if (!part.untilClear) return false;
  if (run.stepName !== part.step) return true;
  // The court has a quiet gap between waves; only the last wave counts.
  const lastWave = run.story.chests.big !== 'hidden';
  return lastWave && run.enemies.every(enemy => !enemy.hp);
}

const CSS = `
#speed { position: absolute; inset: 0; z-index: 8; color: var(--stone); overflow: auto;
  overscroll-behavior: contain; touch-action: pan-y; background: #211b2dcf;
  padding: var(--top) var(--right) var(--bottom) var(--left); display: grid; place-items: safe center; }
#speed[data-running] { background: none; padding: 0; }
#speed article { width: min(100%, 42rem); min-width: 0; overflow-wrap: anywhere; }
#speed h1 { color: var(--stone); font-size: clamp(2.2rem, 7vw, 4rem); }
#speed h1:focus { outline: none; }
#speed p { margin-top: .65rem; }
#speed .measure { min-height: 60px; margin-top: 1.2rem; font-size: 1.35rem; }
#speed .safe, #speed .details { color: var(--stone-low); }
#speed .metrics { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: .7rem 1rem; margin: 1rem 0; border-block: 1px solid #efe3cb55; padding-block: .9rem; }
#speed .metrics div { display: flex; flex-direction: column-reverse; justify-content: flex-end; }
#speed .metrics dd { color: var(--amber); font-size: clamp(1.55rem, 4.5vw, 2.25rem); font-weight: 700; line-height: 1.05; }
#speed .metrics dt, #speed .details { font-size: 1rem; }
#speed .actions { display: flex; flex-wrap: wrap; gap: .5rem; margin-top: 1rem; }
#speed .actions button { min-height: 44px; padding: .35rem 1rem; }
#speed .preparing { font-size: 1.35rem; }
#speed .line { position: absolute; inset: auto 0 env(safe-area-inset-bottom) 0; width: 100%; height: 3px;
  background: var(--amber); transform: scaleX(var(--speed-done, 0)); transform-origin: left; }
#speed textarea { display: block; width: 100%; margin-top: .5rem; font: inherit; color: var(--ink);
  background: var(--stone); user-select: text; -webkit-user-select: text; }
/* The game's own screens (the pause the test ends in) stay under the result. */
body[data-speed="report"] #game > :not(#speed):not(#world) { visibility: hidden; }
@media (max-width: 32rem) { #speed .metrics { grid-template-columns: repeat(2, minmax(0, 1fr)); } }
@media (prefers-reduced-motion: reduce) { #speed *, #speed *::before, #speed *::after { transition: none; animation: none; } }
`;

const round = n => Math.round(n * 100) / 100;
const pct = n => `${round(n * 100)}%`;
const ms = n => `${round(n)} ms`;
const sorted = values => values.sort((a, b) => a - b);
const percentile = (values, p) => round(values[Math.ceil(values.length * p) - 1] ?? 0);

// ?lab=bench&card is the card test: two still places, each drawn in several ways for three seconds. What a way saves
// says what the card, or the browser, spends its time on.
const CARD = [ROUTE.parts[0], ROUTE.parts[7]];
const CARD_MS = 3000;
const frames = n => new Promise(resolve => { const tick = () => --n > 0 ? requestAnimationFrame(tick) : resolve(); requestAnimationFrame(tick); });

/** Draws on every frame for `ms` and says how evenly the frames came. The first ten gaps settle the way. */
function paced(draw, ms, slot) {
  return new Promise(resolve => {
    const gaps = [], cpu = [];
    let first = null, last = null;
    const tick = now => {
      const start = performance.now();
      draw();
      cpu.push(performance.now() - start);
      if (first === null) first = now;
      else gaps.push(now - last);
      last = now;
      if (now - first < ms) return requestAnimationFrame(tick);
      const kept = gaps.slice(10), counts = kept.map(gap => Math.max(1, Math.round(gap / slot)));
      const missed = counts.reduce((sum, n) => sum + n - 1, 0), slots = counts.reduce((sum, n) => sum + n, 0);
      const time = kept.reduce((sum, gap) => sum + gap, 0);
      resolve({ fps: round(kept.length * 1000 / time), missedShare: missed / slots, p95: percentile(sorted(kept), .95),
        longest: round(Math.max(...kept)), cpuP50: percentile(sorted(cpu.slice(10)), .5) });
    };
    requestAnimationFrame(tick);
  });
}

function timing() {
  return { gaps: [], cpu: [], render: [], card: [], shadow: [], world: [], post: [], drawn: 0, missed: 0, elapsed: 0, longest: 0, why: WHY.map(() => 0) };
}

function summarize({ gaps, cpu, render, card, shadow, world, post, drawn, missed, elapsed, longest, why }) {
  for (const list of [gaps, cpu, render, card, shadow, world, post]) sorted(list);
  return { drawn, missed, missedShare: missed / (drawn + missed || 1), fps: elapsed ? round(drawn * 1000 / elapsed) : 0,
    longest: round(longest), p50: percentile(gaps, .5), p95: percentile(gaps, .95), p99: percentile(gaps, .99),
    cpuP50: percentile(cpu, .5), cpuP95: percentile(cpu, .95), renderP50: percentile(render, .5), renderP95: percentile(render, .95),
    cardP50: percentile(card, .5), cardP95: percentile(card, .95), shadowP50: percentile(shadow, .5), worldP50: percentile(world, .5),
    worldP95: percentile(world, .95), postP50: percentile(post, .5), why: Object.fromEntries(WHY.map((name, k) => [name, why[k]])) };
}

const rating = part => LIMITS.findIndex(limit => part.fps >= limit.fps && part.missedShare <= limit.missed &&
  part.longest <= limit.longest && (!part.slow || limit.slow));

function collect(total, part) {
  for (const key of ['drawn', 'missed', 'elapsed']) total[key] += part[key];
  part.why.forEach((n, k) => { total.why[k] += n; });
  total.longest = Math.max(total.longest, part.longest);
  total.gaps.push(...part.gaps);
  total.cpu.push(...part.cpu);
  for (const key of ['render', 'card', 'shadow', 'world', 'post']) total[key].push(...part[key]);
}

export function samples(part) {
  // Fixed storage keeps the observer out of the allocator while rendering.
  const size = Math.min(part.seconds, 60) * 1024;          // a minute at 240 Hz fits; a slow device draws far fewer
  return { part, stamps: new Float64Array(size), cpu: new Float32Array(size), wait: new Float32Array(size),
    render: new Float32Array(size).fill(-1), card: new Float32Array(size).fill(-1),
    shadow: new Float32Array(size).fill(-1), world: new Float32Array(size).fill(-1), post: new Float32Array(size).fill(-1),
    slots: new Float32Array(size), count: 0, shown: false, firstPictureMs: null, picture: null, screenHz: 0, slow: false,
    scale: 1, detail: 1, most: part.counts ? { calls: 0, triangles: 0, bytes: 0, measuredAt: 0 } : null };
}

export function readPart(record) {
  const change = timing(), steady = timing();
  const boundary = record.start + 1000;
  change.elapsed = Math.min(record.end, boundary) - record.start;
  steady.elapsed = Math.max(0, record.end - boundary);
  function gapAt(start, end, missed, why = WHY.length - 1) {
    const gap = end - start;
    if (gap <= 0) return;
    const after = Math.max(0, end - Math.max(start, boundary));
    const steadyMisses = Math.round(missed * after / gap);
    steady.missed += steadyMisses;
    change.missed += missed - steadyMisses;
    steady.why[why] += steadyMisses;
    change.why[why] += missed - steadyMisses;
    steady.longest = Math.max(steady.longest, after);
    change.longest = Math.max(change.longest, gap - after);
  }
  let last = NaN, debt = 0, lastSlot = 0, lastCpu = 0, lastRender = 0, lastCard = 0, passed = 0;
  // The long pictures themselves: when in the part (s from its start), how long (ms) and why; the five longest.
  const long = [];
  for (let i = 0; i < record.count; i++) {
    const stamp = record.stamps[i], slot = record.slots[i];
    const bucket = stamp < boundary ? change : steady;
    if (record.cpu[i] >= 0) bucket.cpu.push(record.cpu[i]);
    if (record.render[i] >= 0) bucket.render.push(record.render[i]);
    for (const key of ['card', 'shadow', 'world', 'post']) if (record[key][i] >= 0) bucket[key].push(record[key][i]);
    if (!slot) { if (record.cpu[i] >= 0) passed++; continue; }       // a callback the pace drew nothing in
    bucket.drawn++;
    const gap = stamp - last;
    if (Number.isFinite(gap)) {
      // Charge only whole drawing slots and carry sub-slot jitter across callbacks.
      if (Math.abs(lastSlot - slot) > slot * .1) debt = 0;
      debt += gap / lastSlot - 1;
      const missed = Math.max(0, Math.round(debt));
      debt = Math.max(-.5, debt - missed);
      (last < boundary ? change : steady).gaps.push(gap);
      const why = reason(lastSlot, record.screenHz || 60, passed, lastCpu, record.wait[i], lastRender, lastCard, slot);
      gapAt(last, stamp, missed, why);
      if (gap > 50) long.push({ at: Math.round(last - record.start) / 1000, ms: Math.round(gap * 10) / 10, why: WHY[why], game: Math.round(lastCpu * 10) / 10 });
    } else {
      gapAt(record.start, stamp, Math.max(0, Math.round((stamp - record.start) / slot) - 1));
    }
    last = stamp;
    lastSlot = slot;
    lastCpu = record.cpu[i];
    lastRender = Math.max(0, record.render[i]);
    lastCard = Math.max(0, record.card[i]);
    passed = 0;
  }
  // Time before the first picture and after the last also costs drawing slots.
  const start = Number.isFinite(last) ? last : record.start;
  const tail = (record.end - start) / (lastSlot || record.startSlot);
  gapAt(start, record.end, Math.max(0, Math.floor(tail + debt)));
  return { change, steady, long: long.sort((a, b) => b.ms - a.ms).slice(0, 5) };
}

function browserName(ua, automated) {
  const names = { CriOS: 'Chrome', FxiOS: 'Firefox', EdgiOS: 'Edge', EdgA: 'Edge', Edg: 'Edge', OPR: 'Opera', SamsungBrowser: 'Samsung Internet' };
  const build = /\b(CriOS|FxiOS|EdgiOS|EdgA|Edg|OPR|SamsungBrowser)\/([\d.]+)/.exec(ua) ?? /\b(Firefox|Chrome|Chromium)\/([\d.]+)/.exec(ua.replace('HeadlessChrome', 'Chrome'));
  if (build) return `${names[build[1]] ?? build[1]} ${build[2]}`;
  const version = /\bVersion\/([\d.]+)/.exec(ua)?.[1];
  if (ua.includes('AppleWebKit')) return automated ? 'Automated WebKit (browser unknown)' : version ? `Safari ${version}` : 'WebKit';
  return 'Unknown browser';
}

export function createLab(game) {
  const params = new URLSearchParams(location.search);
  const api = window.__speed = { state: 'loading', result: null };
  // ?lab=bench&fresh: every shader new to the graphics driver's cache too, as on a new build's first launch. The lab
  // opens before the first place loads, so this comes before the renderer compiles anything.
  const fresh = params.has('fresh') ? freshShaders() : null;
  const canvas = document.getElementById('world');
  const title = document.getElementById('menu');       // the main menu, hidden under the panel
  const style = document.createElement('style');
  // ?lab=bench&bare measures without the layer over the picture: hearts, buttons, hints, labels.
  const bare = params.has('bare');
  style.textContent = CSS + (bare ? '#hud, #label, #stick, .hint { display: none !important; }' : '');
  document.head.append(style);
  const panel = document.createElement('section');
  panel.id = 'speed';
  panel.hidden = true;
  panel.setAttribute('aria-label', 'Ruin Isle speed test');
  panel.innerHTML = `<article id="speed-intro">
    <h1>Ruin Isle speed test</h1>
    <p id="speed-duration"></p>
    <button class="main measure" type="button">Measure speed</button>
    <p class="safe">Your save is not touched.</p>
  </article>
  <p class="preparing" role="status" hidden>Preparing sound</p>
  <div class="line" hidden role="progressbar" aria-label="Measuring speed"></div>
  <article id="speed-report" hidden>
    <h1 tabindex="-1" aria-live="polite"></h1>
    <dl class="metrics"></dl>
    <p class="summary"></p>
    <p class="details timing"></p>
    <p class="details device"></p>
    <div class="actions">
      <button class="plain" type="button" data-action="copy">Copy</button>
      <button class="plain" type="button" data-action="share">Share</button>
      <button class="plain" type="button" data-action="save">Save file</button>
      <button class="main" type="button" data-action="again">Again</button>
    </div>
    <p class="away" role="status"></p>
    <textarea rows="4" readonly hidden aria-label="Speed test result"></textarea>
  </article>`;
  canvas.parentNode.append(panel);
  const get = selector => panel.querySelector(selector);
  const intro = get('#speed-intro'), report = get('#speed-report'), heading = report.querySelector('h1');
  const measure = get('.measure'), line = get('.line'), metrics = get('.metrics'), summary = get('.summary');
  const timingLine = get('.timing'), details = get('.device'), preparing = get('.preparing');
  const copy = get('[data-action="copy"]'), share = get('[data-action="share"]'), save = get('[data-action="save"]');
  const status = get('.away'), selection = get('textarea');
  let chosen = ROUTE, route, skipped, totalSeconds, records, position, current, memory, bot, startAt, progressAt, raf;
  const water = { longest: 0, seconds: 0, last: 0 };
  const cardMode = params.has('card');
  let holding = false, stopped = null;
  let cold = null, card = 'hidden', text, drawnAt = -1, cost = 0, slot = 0, soundMs = 0, attempt = 0, soundAtStart;
  // With ?lab=bench&why each picture also measures what follows it: a message after the frame tells when the browser's
  // own work on it ended, and a fence tells when the card finished it.
  const why = params.has('why'), after = [], channel = why ? new MessageChannel() : null;
  let wait = 0, sync = null, submitted = 0, marks = null, passes = null;
  if (channel) channel.port1.onmessage = () => {
    const job = after.shift();
    if (!job) return;
    job.record.render[job.i] = performance.now() - job.ended;
    settle(job);
  };

  function ready() {
    if (api.state !== 'loading') return;           // a later place loading during a run is not a new start
    cold = performance.now();
    card = cardName(canvas.getContext('webgl2')) ?? 'hidden';
    chosen = Object.hasOwn(ROUTES, params.get('route') ?? '') ? ROUTES[params.get('route')] : ROUTE;
    route = chosen.parts;
    skipped = [];
    // ?lab=bench&short is the smoke route: eight seconds on the vigil bridge.
    if (params.has('short')) route = [{ ...route[0], seconds: 8, until: undefined }];
    totalSeconds = route.reduce((sum, part) => sum + part.seconds, 0);
    get('#speed-duration').textContent = cardMode
      ? `The game draws two still places in ${game.view.ways.length} ways and measures each, for about ${Math.ceil(CARD.length * (game.view.ways.length * (CARD_MS + 700) + 4000) / 1000)} seconds.`
      : `The game plays itself and measures how smoothly it runs for up to ${totalSeconds} seconds.`;
    if (cardMode) measure.textContent = 'Test the card';
    title.hidden = true;
    panel.hidden = false;
    api.state = 'ready';
    if (params.has('auto')) begin();
    else measure.focus({ preventScroll: true });
  }

  async function start() {
    if (api.state === 'running') return;
    const currentAttempt = ++attempt;
    game.unlock();
    report.hidden = selection.hidden = true;
    intro.hidden = true;
    status.textContent = '';
    api.result = null;
    bot = null;
    api.state = 'running';
    // Sound is measured too, but not while its buffers are still being rendered: a player hears none of that time either.
    const since = performance.now();
    preparing.hidden = false;
    await game.settled?.();
    if (currentAttempt !== attempt || api.state !== 'running') return;
    preparing.hidden = true;
    soundMs = performance.now() - since;
    soundAtStart = game.sound;
    panel.dataset.running = '';
    line.style.setProperty('--speed-done', 0);
    line.hidden = false;
    delete document.body.dataset.speed;
    if (document.hidden || !document.hasFocus()) return finish('The page was out of focus.');
    records = route.map(samples);
    Object.assign(water, { longest: 0, seconds: 0, last: 0 });
    position = 0;
    startAt = progressAt = performance.now();
    startPart(startAt);
    raf = requestAnimationFrame(frame);
  }

  function begin() { return cardMode ? cardTest() : start(); }

  async function cardTest() {
    if (api.state === 'running') return;
    const currentAttempt = ++attempt;
    report.hidden = selection.hidden = intro.hidden = true;
    status.textContent = '';
    api.result = null;
    api.state = 'running';
    stopped = null;
    panel.dataset.running = '';
    line.style.setProperty('--speed-done', 0);
    line.hidden = false;
    delete document.body.dataset.speed;
    const rows = [], total = CARD.length * game.view.ways.length;
    const check = () => {
      if (currentAttempt !== attempt) throw new Error('A new test started.');
      if (stopped) throw new Error(stopped);
    };
    try {
      if (document.hidden || !document.hasFocus()) throw new Error('The page was out of focus.');
      for (const part of CARD) {
        game.start(part);
        const since = performance.now();
        while (!['playing', 'prologue'].includes(game.state)) {
          if (performance.now() - since > 60000) throw new Error(`${part.name} did not load within a minute.`);
          await frames(1);
          check();
        }
        await frames(90);                    // the camera and the pace settle in the place
        check();
        holding = true;
        const slot = 1000 / game.pace.rate;
        for (const name of game.view.ways) {
          const way = game.view.way(name);
          try {
            const rhythm = await paced(way.draw, CARD_MS, slot);
            check();
            const cost = await way.cost(() => frames(1));
            check();
            rows.push({ place: part.name, way: name, ...rhythm, card: round(cost), calls: way.calls, size: way.size });
          } finally {
            way.done();
          }
          line.style.setProperty('--speed-done', rows.length / total);
        }
        holding = false;
      }
      finishCard(rows);
    } catch (error) {
      if (currentAttempt === attempt) finishCard(rows, error.message);
    } finally {
      holding = false;
    }
  }

  function finishCard(rows, error = null) {
    const device = window.__speedDevice;
    const browser = device?.browser ?? browserName(navigator.userAgent, navigator.webdriver);
    api.result = { valid: !error, error, card, browser, mode: 'card', rows,
      screen: { width: screen.width, height: screen.height }, viewport: { width: innerWidth, height: innerHeight },
      ratio: devicePixelRatio, automated: !!navigator.webdriver || !!device, emulated: !!device?.emulated, screenHz: game.pace.rate };
    api.state = 'done';
    game.stop();
    delete panel.dataset.running;
    line.hidden = intro.hidden = true;
    panel.hidden = report.hidden = false;
    document.body.dataset.speed = 'report';
    heading.textContent = error ? 'Card test did not finish' : 'Card test';
    metrics.hidden = true;
    metrics.replaceChildren();
    const lines = [];
    for (const part of CARD) {
      const mine = rows.filter(row => row.place === part.name);
      if (!mine.length) continue;
      const { w, h, tier } = mine[0].size;
      lines.push(`${part.name} · ${w} × ${h} · tier ${tier}`,
        ...mine.map(row => `${row.way} · ${row.fps} fps · ${pct(row.missedShare)} missed · gap p95 ${ms(row.p95)} · longest ${ms(row.longest)} · js ${ms(row.cpuP50)} · card ${ms(row.card)} · ${row.calls} draws`));
    }
    summary.textContent = error ? `${error} Use Again to retry.` : 'Copy this and send it on.';
    timingLine.hidden = false;
    timingLine.textContent = lines.join(' | ');
    details.textContent = [card, browser, `${screen.width} × ${screen.height} screen @${devicePixelRatio}`,
      `${innerWidth} × ${innerHeight} viewport`, `${game.pace.rate} Hz`, device?.emulated && 'Emulated size, not a phone',
      api.result.automated && 'Automated', device?.webkit && 'Playwright WebKit is not Safari'].filter(Boolean).join(' · ');
    text = [heading.textContent, details.textContent, ...lines].join('\n');
    copy.hidden = !rows.length;
    share.hidden = !rows.length || typeof navigator.share !== 'function';
    save.hidden = !rows.length || !matchMedia('(any-pointer: fine)').matches;
    heading.focus({ preventScroll: true });
  }

  function restartPart() {
    memory = newMemory(current.part.seed);
    current.prepared = null;
    if (!current.part.after && !current.part.carry) game.start(current.part);
    prepare();
  }

  // A part's set-up runs on its own run: at once in the same place, after the load in another.
  function prepare() {
    if (!current.part.prepare || current.prepared === game.run || game.state !== 'playing' || game.run?.level !== current.part.level) return;
    current.prepared = game.run;
    PREPARE[current.part.prepare](game.run);
    game.view?.reset?.(game.run);
  }

  function startPart(now) {
    current = records[position];
    current.start = now;
    // The water begins on the frame that ended the part before: count from there.
    if (current.part.after) water.last = now;
    game.pace.place();
    current.startSlot = game.pace.every * 1000 / game.pace.rate;
    bot = BOTS[current.part.bot] ?? DRIVERS[current.part.bot];
    restartPart();
  }

  function frame(now) {
    // Offers and the end screen are handled by the route itself.
    const offer = game.state === 'choosing' && game.run.status === 'choosing';
    const won = game.state === 'result' && game.run.status === 'won';
    // While a part plays by itself, the game crosses its own screens: the water, the shore, the menu.
    const crossing = current.part.until && ['prologue', 'water', 'shore', 'menu'].includes(game.state);
    if (current.part.after && !current.shown) {
      // Behind the veil: keep the pauses apart, up to and including the first picture after it.
      water.longest = Math.max(water.longest, now - water.last);
      water.seconds += (now - water.last) / 1000;
      water.last = now;
      current.start = now;
      if (water.seconds > 60) return finish('The next place did not load within a minute.');
      if (current.part.after !== game.state) current.shown = true;
      raf = requestAnimationFrame(frame);
      return;
    }
    if (game.state === 'loading' && current.count === 0) {
      // A part in another place loads it first (Again after the water): its clock starts with the first picture.
      current.start = now;
      raf = requestAnimationFrame(frame);
      return;
    }
    if (game.state !== 'playing' && game.state !== 'prologue' && !offer && !won && !crossing) return finish('The game was paused during the test.');
    prepare();
    if (current.count === current.stamps.length) return finish('The frame sample buffer filled up.');
    const i = current.count++;
    // Main registers its next callback first, so both observers share this stamp.
    const sampled = drawnAt === now;
    current.stamps[i] = now;
    current.cpu[i] = sampled ? cost : -1;
    current.wait[i] = sampled ? wait : 0;
    current.slots[i] = sampled ? slot : 0;
    if (sampled && slot && current.firstPictureMs === null) current.firstPictureMs = round(Math.max(0, now - current.start));
    current.slow ||= game.pace.slow;
    current.scale = Math.min(current.scale, game.pace.scale);       // the lowest the pace went in this part
    current.detail = Math.min(current.detail, game.pace.detail);
    if (current.most && sampled) {
      // The most the picture ever held in this part: draws and triangles of each drawn frame, memory twice a second.
      const { calls, triangles } = game.view.frame, most = current.most;
      most.calls = Math.max(most.calls, calls);
      most.triangles = Math.max(most.triangles, triangles);
      if (now - most.measuredAt > 500) {
        const { targets, textures, buffers } = game.view.measure();
        most.bytes = Math.max(most.bytes, targets + textures + buffers);
        most.measuredAt = now;
      }
    }
    const until = current.part.until;
    const reached = reachedEnd(until, game.state, game.run);
    const late = now >= current.start + current.part.seconds * 1000;
    if (late && until && !reached) return finish(`${current.part.name} did not reach its end in time.`);
    if (late || reached || courtDone(current.part, game.run)) {
      current.end = now;
      // `pixels` is the drawn picture's side against the canvas's CSS size.
      const { level, pixels } = game.view.frame;
      current.picture = { width: Math.round(canvas.clientWidth * pixels), height: Math.round(canvas.clientHeight * pixels), tier: level };
      current.screenHz = game.pace.rate;
      if (++position === records.length) return finish();
      startPart(now);
    } else if (game.canPick()) {
      const { choose } = bot(game.run, memory);
      game.pick(choose);
    } else if (won) restartPart();
    if (now - progressAt >= 500) {
      line.style.setProperty('--speed-done', Math.min(1, (now - startAt) / (totalSeconds * 1000)));
      progressAt = now;
    }
    raf = requestAnimationFrame(frame);
    if (why) mark();
    if (why && sampled && sync) {
      after.push({ record: current, i, ended: performance.now(), sync, submitted });
      sync = null;
      channel.port2.postMessage(0);
    }
  }

  function picture(now, drawn, cpu, before = 0) {
    drawnAt = now;
    cost = cpu;
    wait = before;
    if (why && drawn) {
      const gl = game.view.renderer.getContext();
      if (sync) for (const mark of sync) gl.deleteSync(mark);
      sync = [...(passes ?? []), gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0)];
      passes = null;
      submitted = performance.now();
    }
    slot = drawn ? game.pace.every * 1000 / game.pace.rate : 0;
  }

  /** Fences in the world's picture: before it, after its shadows, after the world itself; the chain of glow and
   * grade follows. The card runs them in order, so the time between two is what lies between them. */
  function mark() {
    if (marks) return;
    const renderer = game.view.renderer, gl = renderer.getContext(), render = renderer.render, shadows = renderer.shadowMap.render;
    let inside = false;
    // Each fence is sent at once: a browser keeps a whole picture in one batch, and its fences would all come back together.
    const fence = () => { passes?.push(gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0)); gl.flush(); };
    renderer.render = function (scene, camera) {
      if (scene !== game.view.scene || inside || api.state !== 'running') return render.call(this, scene, camera);
      if (passes) for (const pass of passes) gl.deleteSync(pass);
      passes = [];
      fence();
      inside = true;
      try {
        return render.call(this, scene, camera);
      } finally {
        inside = false;
        if (passes.length === 1) fence();                  // no shadows were drawn: the world started at once
        fence();
      }
    };
    renderer.shadowMap.render = function (...args) {
      const result = shadows.apply(this, args);
      if (inside) fence();
      return result;
    };
    marks = true;
  }

  /** When the card finished each part of a picture. */
  function settle({ record, i, sync, submitted }) {
    whenPassed(game.view.renderer.getContext(), sync, submitted, (times, now) => {
      record.card[i] = now - submitted;
      if (times.length !== 4) return;
      record.shadow[i] = times[1] - times[0];
      record.world[i] = times[2] - times[1];
      record.post[i] = times[3] - times[2];
    });
  }

  function numbers() {
    const steady = timing(), change = timing();
    const parts = records.map(record => {
      const data = readPart(record);
      collect(steady, data.steady);
      collect(change, data.change);
      const part = { ...record.part, ...summarize(data.steady), afterChange: summarize(data.change),
        elapsedSeconds: round((record.end - record.start) / 1000),
        picture: record.picture, screenHz: record.screenHz, slow: record.slow, firstPictureMs: record.firstPictureMs,
        scale: round(record.scale), detail: round(record.detail), long: data.long,
        ...(record.most ? { calls: record.most.calls, triangles: record.most.triangles, megabytes: round(record.most.bytes / 2 ** 20) } : {}) };
      return { ...part, verdict: LIMITS[rating(part)].verdict };
    });
    const worst = [...parts].sort((a, b) => rating(b) - rating(a) || b.missedShare - a.missedShare || b.longest - a.longest || b.p95 - a.p95)[0];
    const stats = summarize(steady), slow = parts.some(part => part.slow);
    const { verdict } = worst;
    return { verdict, ...stats, afterChange: summarize(change), picture: worst.picture, screenHz: worst.screenHz,
      worst: worst.name, slow, parts };
  }

  function finish(error) {
    cancelAnimationFrame(raf);
    bot = null;
    preparing.hidden = true;
    const wasRunning = api.state === 'running';
    if (!error && records.some(record => record.firstPictureMs === null)) error = 'No usable pictures were measured.';
    // A press during an automatic run opens sound halfway: such a run measured neither case.
    if (!error && game.sound !== soundAtStart) error = 'Sound changed during the measurement.';
    const device = window.__speedDevice;
    const browser = device?.browser ?? browserName(navigator.userAgent, navigator.webdriver);
    const webkit = device?.webkit;
    const result = { valid: !error, error: error ?? null, ...(!error && numbers()), coldMs: cold === null ? null : round(cold), soundMs: soundAtStart === 'running' ? round(soundMs) : 0, sound: soundAtStart === 'running' ? 'on' : 'off',
      card, browser, screen: { width: screen.width, height: screen.height }, viewport: { width: innerWidth, height: innerHeight },
      ratio: devicePixelRatio, automated: !!navigator.webdriver || !!device, emulated: !!device?.emulated,
      gameVersion: document.querySelector('meta[name="game-version"]')?.content ?? null, routeVersion: chosen.v,
      water: { seconds: round(water.seconds), longest: round(water.longest) },
      // ?lab=bench&fresh: how many shaders were made new to the driver, and how many it could not change.
      fresh: fresh ? { ...fresh } : null,
      skipped: (skipped ?? []).map(part => part.name) };
    api.result = result;
    api.state = 'done';
    if (wasRunning) game.stop();
    delete panel.dataset.running;
    line.hidden = intro.hidden = true;
    panel.hidden = report.hidden = false;
    document.body.dataset.speed = 'report';
    heading.textContent = error ? 'Result does not count' : result.verdict;
    const size = result.picture;
    const values = error ? [] : [[result.fps, 'pictures / second'], [pct(result.missedShare), 'missed pictures'],
      [ms(result.longest), 'longest pause'], [`${size.width} × ${size.height}`, `picture · tier ${size.tier}`],
      [result.slow ? 'On' : 'Off', 'slow mode used'], [`${round(result.coldMs / 1000)} s`, 'until playable'], result.sound === 'on' ? [`${round(result.soundMs / 1000)} s`, 'preparing sound'] : ['Off', 'sound']];
    metrics.replaceChildren(...values.map(([value, label]) => {
      const cell = document.createElement('div'), dt = document.createElement('dt'), dd = document.createElement('dd');
      dt.textContent = label;
      dd.textContent = value;
      cell.append(dt, dd);
      return cell;
    }));
    metrics.hidden = !!error;
    summary.textContent = error ? `${error} Use Again to retry.` : `Worst place · ${result.worst}. After a change of place · ${pct(result.afterChange.missedShare)} missed, ${ms(result.afterChange.longest)} longest pause. Behind the dark water · ${round(result.water.seconds)} s, ${ms(result.water.longest)} longest pause. ${result.parts.map(part => `${part.name} · ${part.verdict}`).join('. ')}.`;
    timingLine.hidden = !!error;
    timingLine.textContent = error ? '' : `${result.missed} missed slots · Picture gaps p50 ${ms(result.p50)}, p95 ${ms(result.p95)}, p99 ${ms(result.p99)}`;
    details.textContent = [card, browser, `${screen.width} × ${screen.height} screen @${devicePixelRatio}`,
      `${innerWidth} × ${innerHeight} viewport`, result.screenHz && `${result.screenHz} Hz`,
      result.emulated && 'Emulated size, not a phone', result.automated && 'Automated', webkit && 'Playwright WebKit is not Safari',
      result.gameVersion && `Game ${result.gameVersion}`, `Route v${chosen.v}`,
      `sound ${result.sound}`, bare && 'no HUD',
      result.skipped.length && `Skipped (stage unavailable) · ${result.skipped.join(', ')}`].filter(Boolean).join(' · ');
    // Per place, for whoever reads a pasted result: what the main thread cost and how far the pace had to go.
    const places = error ? [] : result.parts.map(part => `${part.name} · ${part.fps} fps · ${pct(part.missedShare)} missed · gap p95 ${ms(part.p95)} · cpu p50 ${ms(part.cpuP50)}, p95 ${ms(part.cpuP95)} · pixels ${pct(part.scale)} · detail ${pct(part.detail)}${part.picture ? ` · tier ${part.picture.tier}` : ''}${part.slow ? ' · slow mode' : ''}${part.calls ? ` · most ${part.calls} draws, ${part.triangles} triangles, ${part.megabytes} MB` : ''}`);
    const reasons = part => `${WHY.map(name => `${name} ${part.why[name]}`).join(', ')} · after the frame p50 ${ms(part.renderP50)}, p95 ${ms(part.renderP95)} · card p50 ${ms(part.cardP50)}, p95 ${ms(part.cardP95)} · shadows p50 ${ms(part.shadowP50)} · world p50 ${ms(part.worldP50)}, p95 ${ms(part.worldP95)} · glow and grade p50 ${ms(part.postP50)}`;
    if (why && !error) places.push(`Missed, why · ${reasons(result)}`, ...result.parts.map(part => `${part.name} · ${reasons(part)}`));
    text = [heading.textContent, ...values.map(([value, label]) => `${label}: ${value}`), summary.textContent, timingLine.textContent, details.textContent, ...places].join('\n');
    copy.hidden = !!error;
    share.hidden = !!error || typeof navigator.share !== 'function';
    save.hidden = !!error || !matchMedia('(any-pointer: fine)').matches;
    heading.focus({ preventScroll: true });
  }

  // Keep the game's window shortcuts from swallowing native button activation.
  panel.addEventListener('keydown', event => event.stopPropagation());
  measure.addEventListener('click', begin);
  get('[data-action="again"]').addEventListener('click', () => {
    if (cold === null || canvas.getContext('webgl2')?.isContextLost()) location.reload();
    else begin();
  });
  copy.addEventListener('click', async () => {
    try {
      await navigator.clipboard.writeText(text);
      status.textContent = 'Copied.';
    } catch {
      selection.value = text;
      selection.hidden = false;
      selection.focus();
      selection.select();
    }
  });
  share.addEventListener('click', () => navigator.share({ text }).catch(error => {
    if (error.name !== 'AbortError') status.textContent = 'Could not share. Use Copy.';
  }));
  save.addEventListener('click', () => {
    const url = URL.createObjectURL(new Blob([JSON.stringify(api.result, null, 2)], { type: 'application/json' }));
    const link = document.createElement('a');
    link.href = url;
    link.download = 'ruin-isle-speed.json';
    link.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  });
  const interrupt = reason => {
    if (api.state !== 'running') return;
    if (cardMode) stopped ??= reason;
    else finish(reason);
  };
  window.addEventListener('blur', () => interrupt('The page lost focus.'));
  document.addEventListener('visibilitychange', () => { if (document.hidden) interrupt('The page was hidden.'); });
  window.addEventListener('orientationchange', () => interrupt('The screen turned.'));
  const portrait = matchMedia('(orientation: portrait)');
  portrait.addEventListener('change', () => interrupt('The screen turned.'));

  return { speed: true, get held() { return holding; }, get measuring() { return api.state === 'running' && !cardMode; }, ready, picture,
    failed: reason => { if (cardMode && api.state === 'running') stopped ??= reason; else finish(reason); },
    order: run => api.state === 'running' ? bot?.(run, memory) : undefined, stepped() {}, chose() {} };
}
