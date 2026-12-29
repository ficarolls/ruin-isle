// The Hearth as a part of the isle (see make.js for what a part gives): home, which wakes with every fire. One lands on
// its square from the meadow's crag; the camp fire takes from Flick's lantern at the first rest on the bench and grows
// with every fire lit (its look, by run.lit); plinths, stairs, roofs and the belfry are walked; three doors open (two to
// the power key, one to a blow of fire on its window lamp); a lectern holds the Book of Falls; two chests; no foe.
import { BOX, GROUND, SPOT, WARM, land } from './land.js';
import { BENCH, BRIDGE_FOOT, CHILD, CHILD_PERIOD, FIGURES, FIRE_PLACE, HOUSES, SQUARE, WAKES, childOnLoop, folkNow } from './village.js';
import { BOARDS, CHESTS, DOORS, LAMP, LECTERN, SHELLS, into, out } from './shell.js';
import { villageColliders } from './solids.js';
import { SECRET_CHESTS } from '../meadow/land.js';
import { chestPool, heal, offer } from '../../../script.js';
import { burning, kindle } from '../../../arsenal.js';
import { touches } from '../../../enemies.js';
import { BLOW } from '../../../space.js';
import { hearthToys } from './toys.js';

// From the bench's middle: its ends are 1.2 m out and it is solid, so one sits by it within 2 m.
const NEAR_BENCH = 2, AWAY = 4, SMOKE = 3.5, NEAR_DOOR = 1.6;
const ROOFS = new Set(BOARDS.slice(0, SHELLS.reduce((n, s) => n + s.boards.length, 0)).map(b => b.id));
const lampHouse = HOUSES[DOORS.find(d => d.name === 'lamp').house];

/** The look of the Hearth: how many fires burn (0 before the first, 4 at the last). */
const lookOf = run => Math.min(4, run.lit?.length ?? 0);

/** How far the hero is from the nearest black wall of smoke (a closed part's edge). */
function smokeGap(run) {
  let best = Infinity;
  for (const c of script.level.colliders) {
    if (c.name !== 'closed') continue;
    const dx = Math.max(0, Math.abs(run.hero.x - c.x) - c.hx), dz = Math.max(0, Math.abs(run.hero.z - c.z) - c.hz);
    best = Math.min(best, Math.hypot(dx, dz));
  }
  return best;
}

const flat = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);
/** What a press of the power key does here now: a shut door it opens, or the lectern; null when nothing answers. */
function actionAt(run) {
  const { hero } = run;
  if (hero.air || run.status !== 'play') return null;
  for (const d of DOORS) {
    if (d.opens !== 'press' || run.gates[`door-${d.name}`] === 'open') continue;
    const at = doorPlace(d);
    if (flat(hero, at) < NEAR_DOOR && Math.abs(hero.y - at.y) < .6) return { door: d.name };
  }
  if (flat(hero, LECTERN) < LECTERN.r && Math.abs(hero.y - LECTERN.y) < .6) return { lectern: true };
  // The people: awake they answer, a stone one only knocks. The nearest of them, where each is now (the child runs).
  const near = folkNow(run).filter(f => flat(hero, f) < f.r + NEAR_FOLK && Math.abs(hero.y - GROUND) < 1)
    .sort((a, b) => flat(hero, a) - flat(hero, b))[0];
  if (near) return near.awake ? { talk: near.name } : { stone: near.name };
  return null;
}
const NEAR_FOLK = 1.6;
// Each says her lines in turn. The tall one says the first ("He went out with the boats...") only once the child's
// second ("She's waiting for Papa...") has been heard: he laughs at the lunch first and understands after.
const LINES = { warmer: ['warmer1', 'warmer2', 'warmer3'], child: ['child1', 'child2', 'child3'], heart: ['heart1', 'heart2', 'heart3'] };
const COUNT = { warmer: 'talks', child: 'childTalks', heart: 'heartTalks' };
function lineOf(story, name) {
  const n = story[COUNT[name]] ?? 0, lines = name === 'heart' && (story.childTalks ?? 0) < 2 ? LINES.heart.slice(1) : LINES[name];
  story[COUNT[name]] = n + 1;
  return lines[n % lines.length];
}
// At three fires the tall one's stone breaks when he first comes up to her, not before: within this of her.
const HEART_NEAR = 9;
/** Where one stands to open a door: before it, on its plinth. */
function doorPlace(d) {
  const h = SHELLS[d.house].door;
  return { ...out(HOUSES[d.house], h.a, h.f + .4), y: h.base };
}

/** A chest opens to a hero who stands by it on its own floor: not from below, not in a jump, not in a fall. */
function reaches(run, chest) {
  const { hero } = run;
  return !run.story.found.includes(chest.name) && !hero.air && (hero.state === 'move' || hero.state === 'strike')
    && Math.abs(hero.y - chest.y) < .5 && flat(hero, chest.room) < chest.room.r && flat(hero, chest) <= run.tuning.stage.chestReach;
}

/** The camp fire takes: from the lantern, once. */
function kindleFire(run, events) {
  run.story.kindled = true;
  keepBack(run, FIRE_BACK);
  events.push({ type: 'hearthFire', x: FIRE_PLACE.x, y: FIRE_PLACE.high, z: FIRE_PLACE.z }, { type: 'say', line: 'hearthKindle', always: true });
}
const KINDLE_AFTER = 150, QUIET = 60;
// Where he stands again after a defeat once he has sat by the fire or the bench (story.js reads tale.anchor): never
// the crag's top again, the whole flight over (the Live Test came back there after resting in the Hearth).
const FIRE_BACK = { x: FIRE_PLACE.x, z: FIRE_PLACE.z + FIRE_PLACE.r + 1.6, fx: 0, fz: -1 };
const benchStand = { x: BENCH.x + .8, z: BENCH.z + .4 }, toFireFrom = p => { const d = Math.hypot(FIRE_PLACE.x - p.x, FIRE_PLACE.z - p.z); return { fx: (FIRE_PLACE.x - p.x) / d, fz: (FIRE_PLACE.z - p.z) / d }; };
const BENCH_BACK = { ...benchStand, ...toFireFrom(benchStand) };
function keepBack(run, place) {
  if (!run.tale) return;
  const y = land(place.x, place.z) ?? GROUND;
  run.tale.anchor = { part: 'hearth', x: place.x, z: place.z, y, fx: place.fx, fz: place.fz };
}
const newStory = () => ({ landed: false, resting: false, smoke: false, flame: false, flameWait: 0, ended: false,
  kindled: false, quiet: 0, seen: 0, roof: false, book: false, found: [] });

const lampTarget = { ...LAMP, low: LAMP.y - .4, high: LAMP.y + .4 };
const fireTarget = { ...FIRE_PLACE, low: GROUND - .3, high: FIRE_PLACE.high + 1 };
// The foot of the bridge of light: shut until the fourth fire. Its four stones answer whoever comes near or strikes it.
const footTarget = { x: BRIDGE_FOOT.x, z: BRIDGE_FOOT.z, low: GROUND - 1, high: GROUND + BRIDGE_FOOT.h };
const FOOT_NEAR = 6, FOOT_SHUT_GAP = 30;
const footShut = (run, events) => {
  // A tick from a later run (a reload starts the clock again) is no reason to keep quiet.
  const last = run.story.footShutAt;
  if (typeof last === 'number' && last <= run.tick && run.tick - last < FOOT_SHUT_GAP) return;
  run.story.footShutAt = run.tick;
  events.push({ type: 'footShut', x: BRIDGE_FOOT.x, y: GROUND + BRIDGE_FOOT.h * .55, z: BRIDGE_FOOT.z });
};

function reachesRing(shape, ring) {
  // The mark must reach the disk and extend as far as its rim somewhere.
  if (!touches(shape, ring, ring.r)) return false;
  const gap = flat(shape, ring);
  if (gap >= ring.r) return true;
  if (shape.kind === 'circle') return gap + shape.r >= ring.r;
  const dx = shape.x - ring.x, dz = shape.z - ring.z;
  const along = dx * shape.fx + dz * shape.fz, across = Math.abs(dx * shape.fz - dz * shape.fx);
  if (shape.kind === 'line') {
    return Math.hypot(Math.max(Math.abs(along), Math.abs(along + shape.length)), across + shape.width) >= ring.r;
  }
  const angle = Math.max(0, Math.atan2(across, along) - shape.half);
  return Math.hypot(gap + shape.r * Math.cos(angle), shape.r * Math.sin(angle)) >= ring.r;
}

function setupStory(run) {
  const story = run.story;
  for (const [key, value] of Object.entries(newStory())) {
    if (key !== 'flameWait') story[key] ??= value;
  }
  // Older saves recorded the tick of the call, or just that it happened.
  story.flameWait ??= story.flame && !story.kindled ? KINDLE_AFTER : 0;
  story.flame = Boolean(story.flame);
  // The village's own counters, bounded: a broken save must not pin the child, skip a waking or mute the bridge's foot.
  const count = (v, top) => Number.isInteger(v) && v >= 0 && v <= top ? v : 0;
  story.childRun = count(story.childRun, CHILD_PERIOD - 1);
  story.footSaid = count(story.footSaid, 3);
  for (const key of ['talks', 'childTalks', 'heartTalks']) story[key] = count(story[key], 1e6);
  story.heartUp = story.heartUp === true;
  delete story.footShutAt;
}

const script = {
  level: null,
  story: newStory,
  setup: setupStory,
  enter: setupStory,
  acts: run => actionAt(run) !== null,
  actWord: run => { const a = actionAt(run); return !a ? null : a.door ? 'Open' : a.lectern ? 'Read' : a.talk ? 'Talk' : 'Knock'; },
  update(run, events) {
    const { hero } = run, story = run.story;
    if (run.status !== 'play') return;
    // While the meadow's fire is cold (one who crossed the chasm early on foot) Flick keeps the Hearth's clues: the
    // story comes in its order.
    const warm = !!run.lit?.includes('meadow');
    if (warm && !story.landed && !hero.air) story.landed = true;
    // Back after another fire: the square has changed; Flick says so once a look.
    // (Not on the tick the chapter's card comes: its own line goes first, one after the other.)
    const look = lookOf(run), ending = warm && story.landed && !story.ended && !hero.air && flat(hero, SQUARE) < SQUARE.r;
    if (story.landed && look > story.seen && !hero.air) {
      if (story.seen > 0 && !ending) {
        events.push({ type: 'say', line: 'hearthBack' }, { type: 'hearthLook', x: FIRE_PLACE.x, y: GROUND + 1.6, z: FIRE_PLACE.z });
      }
      story.seen = look;
    }
    // On the Hearth's square: the end of what can be played for now. Flick's line, and a quiet card over the living
    // picture (main.js). (isle-forest moves it to the last fire that can be lit.)
    // Not while the King's hand hunts, nor in the calm after it (its own words go first: isle-hunt).
    const hunted = run.tale?.hunt === 'active' || run.tale?.backAt != null && run.tale.clock - run.tale.backAt < 8 * 60;
    if (warm && story.landed && !story.ended && !hunted && !hero.air && flat(hero, SQUARE) < SQUARE.r) {
      story.ended = true;
      events.push({ type: 'say', line: 'hearthEnd', always: true }, { type: 'chapterEnd', lit: run.lit.length });
    }
    // At the cold fire place: Flick calls into it, and nothing answers.
    if (warm && !story.flame && flat(hero, FIRE_PLACE) < FIRE_PLACE.r + 2 && !hero.air) {
      story.flame = true;
      story.flameWait = KINDLE_AFTER;
      if (!story.kindled) events.push({ type: 'say', line: 'clueFlame' });
    }
    // A moment later the lantern answers for the fire: it takes from Flick's own flame (the first rest on the bench
    // does the same for one who never came to the ring).
    // It takes in front of him: within 6 m of the ring and facing it, a second of quiet, then the flame (a blind player
    // walked on to the people and it took behind his back: the reward of the whole meadow, missed).
    if (warm && !story.kindled && story.flame) {
      const d = flat(hero, FIRE_PLACE), facing = d > 1e-6 ? (hero.fx * (FIRE_PLACE.x - hero.x) + hero.fz * (FIRE_PLACE.z - hero.z)) / d : 1;
      if (story.flameWait > 0) story.flameWait--;
      else if (story.quiet > 0) { if (--story.quiet === 0) kindleFire(run, events); }
      else if (d < 6 && facing > .4 && !hero.air) story.quiet = QUIET;
    }
    // The child's run round the well at two and three fires: on while he is not by her; her place by the fire is free
    // meanwhile (its solid a gate).
    const running = look >= WAKES.child && look < 4;
    run.gates['figure-child'] = running ? 'open' : 'shut';
    if (running && (hero.air || flat(hero, childOnLoop(story.childRun ?? 0)) > CHILD.near)) story.childRun = ((story.childRun ?? 0) + 1) % CHILD_PERIOD;
    // At three fires the tall one wakes as he comes up to her, in his sight: her stone breaks.
    if (look === 3 && !story.heartUp && !hero.air) {
      const heart = FIGURES.find(f => f.name === 'heart');
      if (flat(hero, heart) < HEART_NEAR) {
        story.heartUp = true;
        events.push({ type: 'heartWakes', x: heart.x, y: GROUND + heart.tall * .6, z: heart.z, ground: GROUND }, { type: 'save', why: 'wake' });
      }
    }
    // The bridge's foot: within FOOT_NEAR of its stone Flick says how many of its four stones burn, once for each count
    // (its signs show the same: view/stages/isle/hearth/foot.js). A leap against it: the dull answer of something shut.
    const count = Math.min(4, run.lit?.length ?? 0), footGap = flat(hero, BRIDGE_FOOT) - BRIDGE_FOOT.r;
    // Flick's silence (story.js silent: from the end of M3 until the reconciliation) holds the count back for a later visit.
    const quiet = !!run.film || (run.tale?.quietUntil ?? null) !== null && !run.tale?.mended;
    if (warm && !quiet && !hero.air && footGap < FOOT_NEAR && count < 4 && (story.footSaid ?? 0) < count) {
      story.footSaid = count;
      events.push({ type: 'say', line: `bridgeFoot${count}` });
    }
    // A leap against its side, below its top: one knock a leap (flying over it is no contact).
    if (!hero.air) delete hero.footKnocked;
    else if (!hero.footKnocked && footGap < .7 && hero.y < GROUND + BRIDGE_FOOT.h + .3 && count < 4) {
      hero.footKnocked = true;
      footShut(run, events);
    }
    // The bench by the fire: sit a moment, and the day is kept; once a visit, again after walking away. The first rest
    // after the meadow's fire lights the camp fire from Flick's lantern.
    const d = flat(hero, BENCH);
    if (!story.resting && d < NEAR_BENCH && !hero.air && hero.state === 'move') {
      story.resting = true;
      heal(run, hero.maxHearts, events);
      if (warm) events.push({ type: 'bench', x: BENCH.x, z: BENCH.z });
      if (warm && !story.kindled) kindleFire(run, events);
      keepBack(run, BENCH_BACK);
      events.push({ type: 'save', why: 'rest' });
    } else if (story.resting && d > AWAY) story.resting = false;
    // The power key by a door or the lectern (sim.js reads it as the part's action: run.act).
    if (run.act === run.tick) {
      const act = actionAt(run);
      if (act?.door) {
        run.gates[`door-${act.door}`] = 'open';
        events.push({ type: 'hearthDoor', name: act.door }, { type: 'save', why: 'door' });
      } else if (act?.lectern) {
        events.push({ type: 'lectern' });
        if (!story.book) { story.book = true; events.push({ type: 'say', line: 'hearthBook' }); }
      } else if (act?.talk) {
        // She turns to him and says one short line, the next each time.
        events.push({ type: 'folkTalk', name: act.talk, x: hero.x, z: hero.z }, { type: 'say', line: lineOf(story, act.talk), always: true });
      } else if (act?.stone) {
        const f = folkNow(run).find(g => g.name === act.stone);
        events.push({ type: 'stoneKnock', name: act.stone, x: f.x, y: GROUND + f.tall * .6, z: f.z });
        if (!story.knocked) { story.knocked = true; events.push({ type: 'say', line: 'stoneNotYet' }); }
      }
    }
    // Up on a roof for the first time.
    if (!story.roof && !hero.air && ROOFS.has(hero.on)) {
      story.roof = true;
      events.push({ type: 'say', line: 'hearthRoof' });
    }
    // The chests: by one on its own floor.
    const chest = CHESTS.find(c => reaches(run, c));
    if (chest) {
      events.push({ type: 'chest', which: chest.name, x: chest.x, z: chest.z, y: chest.y });
      const found = run.parts.meadow.story?.found ?? [];
      const pool = chestPool(run, SECRET_CHESTS.some(c => !found.includes(c.name)));
      if (!offer(run, events, chest.name, pool)) {
        story.found.push(chest.name);
        events.push({ type: 'save', why: 'chest' });
      }
      return;
    }
    // At the smoke where a road ends: not yet.
    if (!story.smoke && smokeGap(run) < SMOKE) {
      story.smoke = true;
      events.push({ type: 'say', line: 'closed', always: true });
    }
  },
  /** A blow of the hero: fire on the lamp house's window lamp opens its door; a blade through the lit camp fire burns. */
  contact(run, shape, events) {
    const { hero } = run;
    if (shape.low === undefined && shape.high === undefined) shape = { ...shape, low: hero.y, high: hero.y + BLOW.above };
    if (burning(run) && run.gates['door-lamp'] !== 'open' &&
        into(lampHouse, hero.x, hero.z).f > lampHouse.d / 2 && touches(shape, lampTarget, .6)) {
      run.gates['door-lamp'] = 'open';
      events.push({ type: 'hearthDoor', name: 'lamp' }, { type: 'lamp', x: LAMP.x, z: LAMP.z, y: LAMP.y }, { type: 'save', why: 'door' });
    }
    if (run.story.kindled && reachesRing(shape, fireTarget)) kindle(run, events);
    if ((run.lit?.length ?? 0) < 4 && touches(shape, footTarget, BRIDGE_FOOT.r)) footShut(run, events);
    // A blow by a living villager: she only startles (no line).
    for (const f of folkNow(run)) {
      if (f.awake && flat(hero, f) < f.r + 2.4) { events.push({ type: 'folkStartle', name: f.name }); break; }
    }
  },
  onChoose(run, id, events, chest) {
    if (CHESTS.some(c => c.name === chest) && !run.story.found.includes(chest)) run.story.found.push(chest);
  },
  chests: CHESTS
};

export const hearth = {
  name: 'hearth',
  bounds: { x0: -70, x1: 70, z0: -334, z1: -158 },
  reach: BOX,
  // The camp fire's warm air rises only once it burns: over the cold pit the first flight came down on the square (it
  // lifted him over the whole village).
  land, warm: [], warmOf: run => (run.part === 'hearth' ? run.story : run.parts?.hearth?.story)?.kindled ? WARM : [], anchor: SPOT,
  // The first flight lands him here, by the fire place, facing it (glide.js: the caught cloak bends to it).
  firstLanding: { x: FIRE_PLACE.x, z: FIRE_PLACE.z + FIRE_PLACE.r + 2.4, y: GROUND },
  edges: villageColliders(),
  boards: BOARDS,
  toys: hearthToys,
  script
};
