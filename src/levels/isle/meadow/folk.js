// The meadow's folk and beasts (story.md, "Жители и их просьбы"): Granny Odd and her hive, Nib the small shadow that
// will not fight, and the goat of the crag's path. All rules, no picture: the view reads `run.story.hive`, `.nib`,
// `.goat` and the folk's states in `run.friends`.
import { doors } from '../make.js';
import { distance, position, touches } from '../../../enemies.js';
import { GOAT_PATH } from './crag.js';

/** Granny Odd by her garden at the path's start; the hive the storm threw down by the waterfall's pool. */
export const GRANNY = { x: 6, z: 74, y: 7.3, fx: -.6, fz: .8 };
export const HIVE_HOME = { x: 7.6, z: 72.4 };
export const HIVE = { x: -30.6, z: -27.5, y: 1.3 };
/** Nib, crouched in the lee of the thicket west of the path, his hands over his head. */
export const NIB = { x: -21.5, z: 44, r: .45, low: 0, high: 9 };

export const FOLK_TUNING = {
  greet: 5, take: 1.3, give: 2.4,
  // Slower than a running hero: one who runs at once is stung once, one who stands is stung three times.
  bees: { ticks: 5 * 60, every: 100, speed: 4.2, reach: 1.6 },
  // Its warning: the head goes down, a hoof scrapes twice, its bell rings (.9 s); struck, it answers quicker.
  goat: { speed: 1.25, rest: 180, near: 1.35, tell: 54, reach: 1.7, quick: 20 },
  nib: { wave: 4.5 }
};

/** The folk's notes in the meadow's story, on its first meeting. */
export const folkStory = () => ({
  hive: { state: 'lying', x: HIVE.x, z: HIVE.z, y: HIVE.y, until: 0, sting: 0, bx: HIVE.x, bz: HIVE.z, by: HIVE.y + 1 },
  odd: { met: false },
  nib: { waved: false },
  goat: { s: 0, dir: 1, wait: 60, tell: 0, cool: 0 }
});

const awake = run => run.lit?.includes('meadow');

// ---------------------------------------------------------------- Granny Odd and the hive

/** The hive goes back by the pool, its bees on it: what a carry or a chase cut off by anything else comes to. */
function homeToPool(hero, hive) {
  if (hero) delete hero.burden;
  Object.assign(hive, { state: 'lying', x: HIVE.x, z: HIVE.z, y: HIVE.y, until: 0, sting: 0, bx: HIVE.x, bz: HIVE.z, by: HIVE.y + 1 });
}

/** A start or a reload in the meadow: a hive in his arms or a swarm out (times of another run) is back by the pool. */
export function folkSetup(run) {
  const hive = run.story.hive, goat = run.story.goat;
  delete run.hero.burden;
  if (hive && (hive.state === 'carried' || hive.state === 'angry')) homeToPool(null, hive);
  // A butt begun before the save is not finished unseen after it: the goat pauses, its warning comes anew.
  if (goat && goat.tell) Object.assign(goat, { tell: 0, angry: false, cool: Math.max(goat.cool ?? 0, 60) });
}

/** Leaving the meadow (a glide to the Hearth, a memory): the hive does not go with him. */
export function folkLeave(run) {
  const hive = run.story?.hive;
  delete run.hero.burden;
  if (hive && (hive.state === 'carried' || hive.state === 'angry')) homeToPool(null, hive);
}

function dropHive(run, hive, why, events) {
  const { hero } = run;
  delete hero.burden;
  // Down: no chase after the retry; the bees go home with the hive.
  if (run.status !== 'play') { homeToPool(hero, hive); events.push({ type: 'hive', state: 'calm', ...position(hive) }); return; }
  // Where it falls: at his feet on land; in the sea or the air it goes back to the pool's edge.
  const here = !hero.air && hero.y > -.5;
  Object.assign(hive, here ? { x: hero.x + hero.fx * .6, z: hero.z + hero.fz * .6, y: hero.y } : { x: HIVE.x, z: HIVE.z, y: HIVE.y });
  hive.state = 'angry';
  hive.until = run.tick + FOLK_TUNING.bees.ticks;
  hive.sting = run.tick + 40;
  Object.assign(hive, { bx: hive.x, bz: hive.z, by: hive.y + 1 });
  events.push({ type: 'hive', state: 'dropped', why, ...position(hive) }, { type: 'say', line: 'oddGently' });
}

function hiveStep(run, events) {
  const { hero } = run, story = run.story, hive = story.hive, t = FOLK_TUNING;
  if (!hive || hive.state === 'home') return;
  if (hive.state === 'lying' && awake(run) && run.friends?.odd === 'awake' && !hero.air && Math.abs(hero.y - hive.y) < 1.2 && distance(hero, hive) < t.take && hero.state === 'move') {
    hive.state = 'carried';
    hero.burden = .7;
    events.push({ type: 'hive', state: 'taken', ...position(hive) });
  }
  if (hive.state === 'carried') {
    Object.assign(hive, { x: hero.x, z: hero.z, y: hero.y });
    // Gently: a roll, a strike, a blow taken or a hard landing and the bees are out.
    const hurt = events.some(e => e.type === 'hurt');
    const hard = events.some(e => e.type === 'land' && (e.hard || e.height > 4));
    if (hero.state === 'dash' || hero.state === 'strike' || hurt || hard || run.status !== 'play' || hero.y < -.5) {
      dropHive(run, hive, hero.state === 'dash' ? 'roll' : hero.state === 'strike' ? 'strike' : hurt ? 'hurt' : 'fall', events);
      return;
    }
    if ((distance(hero, HIVE_HOME) < t.give || distance(hero, GRANNY) < t.give) && !hero.air && Math.abs(hero.y - GRANNY.y) < 1.5) {
      Object.assign(hive, { state: 'home', x: HIVE_HOME.x, z: HIVE_HOME.z, y: GRANNY.y });
      delete hero.burden;
      run.friends.odd = 'helped';
      events.push({ type: 'hive', state: 'home', ...position(hive) }, { type: 'say', line: 'oddHome', always: true }, { type: 'save', why: 'help' });
    }
    return;
  }
  if (hive.state === 'angry' && run.status !== 'play') {
    // Down or gone: the swarm goes home to the hive.
    hive.state = 'lying';
    Object.assign(hive, { bx: hive.x, bz: hive.z, by: hive.y + 1 });
  }
  if (hive.state === 'angry') {
    // The swarm chases him for six seconds; it stings now and then. Then it settles back on the hive.
    const b = t.bees, dx = hero.x - hive.bx, dz = hero.z - hive.bz, d = Math.hypot(dx, dz) || 1, step = Math.min(d, b.speed / 60);
    hive.bx += dx / d * step;
    hive.bz += dz / d * step;
    hive.by += (hero.y + 1.2 - hive.by) * .08;
    if (run.tick >= hive.sting && d < b.reach && Math.abs(hero.y + 1 - hive.by) < 2) {
      hive.sting = run.tick + b.every;
      doors.harm?.(run, hero, { amount: 1, way: 'blow', source: 'bees', weight: 'light', x: hive.bx, z: hive.bz }, events);
    }
    if (run.tick >= hive.until) {
      hive.state = 'lying';
      Object.assign(hive, { bx: hive.x, bz: hive.z, by: hive.y + 1 });
      events.push({ type: 'hive', state: 'calm', ...position(hive) });
    }
  }
}

function oddStep(run, events) {
  if (!awake(run) || !run.friends) return;
  // The fire woke her: she was a grey statue by her garden until it took.
  if (run.friends.odd === 'asleep') run.friends.odd = 'awake';
  const odd = run.story.odd;
  if (!odd.met && !run.film && distance(run.hero, GRANNY) < FOLK_TUNING.greet && Math.abs(run.hero.y - GRANNY.y) < 2) {
    odd.met = true;
    events.push({ type: 'say', line: 'oddBee', always: true });
  }
}

// ---------------------------------------------------------------- Nib

function nibStep(run, events) {
  const nib = run.story.nib, state = run.friends?.nib;
  if (!nib || state === 'gone' || nib.waved) return;
  if (distance(run.hero, NIB) < FOLK_TUNING.nib.wave && !run.hero.air) {
    nib.waved = true;
    if (run.friends.nib === 'asleep') run.friends.nib = 'awake';
    events.push({ type: 'nib', state: 'wave', ...position(NIB) });
  }
}

/** A blow of the hero: Nib does not fight back. Struck, he is gone for good, and Flick says only one thing. */
export function strikeNib(run, shape, events) {
  if (!run.friends || run.friends.nib === 'gone' || !touches(shape, NIB, NIB.r)) return false;
  run.friends.nib = 'gone';
  events.push({ type: 'nib', state: 'gone', ...position(NIB) }, { type: 'say', line: 'nibGone', always: true }, { type: 'save', why: 'nib' });
  return true;
}

// ---------------------------------------------------------------- the goat

const SEGMENTS = (() => {
  const out = [];
  let s = 0;
  for (let i = 1; i < GOAT_PATH.length; i++) {
    const [ax, az, ay] = GOAT_PATH[i - 1], [bx, bz, by] = GOAT_PATH[i], len = Math.hypot(bx - ax, bz - az);
    out.push({ ax, az, ay, bx, bz, by, s, len });
    s += len;
  }
  return { list: out, length: s };
})();

/** Where the goat stands `s` metres along its path, and which way the path runs there. */
export function goatAt(s) {
  const seg = SEGMENTS.list.find(g => s <= g.s + g.len) ?? SEGMENTS.list.at(-1), k = seg.len ? Math.max(0, Math.min(1, (s - seg.s) / seg.len)) : 0;
  const dx = seg.bx - seg.ax, dz = seg.bz - seg.az, d = Math.hypot(dx, dz) || 1;
  return { x: seg.ax + dx * k, z: seg.az + dz * k, y: seg.ay + (seg.by - seg.ay) * k, fx: dx / d, fz: dz / d };
}

/** Up and down the crag's path, resting at each end; who stands in its way is butted off. It cannot be hurt. */
function goatStep(run, events, level) {
  const goat = run.story.goat, t = FOLK_TUNING.goat, { hero } = run;
  if (!goat) return;
  const at = goatAt(goat.s), fx = at.fx * goat.dir, fz = at.fz * goat.dir;
  const dx = hero.x - at.x, dz = hero.z - at.z, d = Math.hypot(dx, dz), ahead = d > 1e-6 ? (dx * fx + dz * fz) / d : 1;
  const inWay = (d < t.near && ahead > .2 || goat.angry && d < t.reach) && Math.abs(hero.y - at.y) < 1.4 && run.status === 'play';
  if (goat.tell) {
    if (--goat.tell === 0) {
      if (d < t.reach && Math.abs(hero.y - at.y) < 1.6) {
        // Off the path, to the side where the ground falls away: the goat knows where the edge is.
        const px = -fz, pz = fx, low = side => level?.floor(hero.x + px * side * 2.2, hero.z + pz * side * 2.2, hero.y + 1, null)?.y ?? -99;
        const out = low(1) < low(-1) ? 1 : -1;
        doors.harm?.(run, hero, { amount: 0, way: 'blow', source: 'goat', weight: 'heavy', x: hero.x - px * out * 2, z: hero.z - pz * out * 2 }, events);
      }
      events.push({ type: 'goat', state: 'butt', ...position(at) });
      goat.cool = 90;
    }
    return;
  }
  if (goat.cool) goat.cool--;
  if (inWay && !goat.cool) {
    goat.tell = goat.angry ? t.quick : t.tell;
    goat.angry = false;
    events.push({ type: 'goat', state: 'tell', ...position(at) });
    // The first time, Flick sees it coming.
    if (!run.story.goatTold) { run.story.goatTold = true; events.push({ type: 'say', line: 'goatHead', always: true }); }
    return;
  }
  if (goat.wait) { goat.wait--; return; }
  // A body in its way that it will not butt yet: it waits for him to move.
  if (d < t.near && ahead > .2) return;
  goat.s += goat.dir * t.speed / 60;
  if (goat.s >= SEGMENTS.length || goat.s <= 0) {
    goat.s = Math.max(0, Math.min(SEGMENTS.length, goat.s));
    goat.dir = -goat.dir;
    goat.wait = t.rest;
  }
}

/** A blow on the goat does nothing to it; it lowers its head at once. */
export function strikeGoat(run, shape, events) {
  const goat = run.story.goat;
  if (!goat) return false;
  const at = goatAt(goat.s);
  if (!touches(shape, { ...at, low: at.y, high: at.y + 1.2 }, .55)) return false;
  // One shrug a swing: the blow touches it on every tick it is out.
  if (goat.swing !== run.stats.strikes) {
    goat.swing = run.stats.strikes;
    events.push({ type: 'goat', state: 'shrug', ...position(at) });
    if (!goat.tell) { goat.angry = true; goat.cool = 0; }
  }
  return true;
}

/** Each tick in the meadow. */
export function folkStep(run, events, level) {
  const story = run.story;
  if (!story.hive) Object.assign(story, folkStory());
  oddStep(run, events);
  // The goat first: its butt this tick drops the hive this tick.
  goatStep(run, events, level);
  hiveStep(run, events);
  nibStep(run, events);
}
