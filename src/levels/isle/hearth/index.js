// The Hearth as a part of the isle (see make.js for what a part gives): home, which wakes with every fire. One lands on
// its square from the meadow's crag; the camp fire takes from Flick's lantern at the first rest on the bench and grows
// with every fire lit (its look, by run.lit); plinths, stairs, roofs and the belfry are walked; three doors open (two to
// the power key, one to a blow of fire on its window lamp); a lectern holds the Book of Falls; two chests; no foe.
import { BOX, GROUND, SPOT, WARM, land } from './land.js';
import { BENCH, FIRE_PLACE, HOUSES, SQUARE } from './village.js';
import { BOARDS, CHESTS, DOORS, LAMP, LECTERN, SHELLS } from './shell.js';
import { villageColliders } from './solids.js';
import { heal, offer } from '../../../script.js';
import { burning, kindle } from '../../../arsenal.js';
import { hearthToys } from './toys.js';

// From the bench's middle: its ends are 1.2 m out and it is solid, so one sits by it within 2 m.
const NEAR_BENCH = 2, AWAY = 4, SMOKE = 3.5, NEAR_DOOR = 1.6;
const ROOFS = new Set(BOARDS.slice(0, SHELLS.reduce((n, s) => n + s.boards.length, 0)).map(b => b.id));

/** The look of the Hearth: how many fires burn (0 before the first, 4 at the last). */
export const lookOf = run => Math.min(4, run.lit?.length ?? 0);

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
  return null;
}
/** Where one stands to open a door: before it, on its plinth. */
function doorPlace(d) {
  const shell = SHELLS[d.house], h = shell.door, house = script.houses[d.house];
  const c = Math.cos(house.yaw), s = Math.sin(house.yaw), f = h.f + .4;
  return { x: house.x + c * h.a + s * f, z: house.z - s * h.a + c * f, y: h.base };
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
  events.push({ type: 'hearthFire', x: FIRE_PLACE.x, z: FIRE_PLACE.z }, { type: 'say', line: 'hearthKindle', always: true });
}
const KINDLE_AFTER = 150;

const script = {
  level: null,
  houses: HOUSES,
  story: () => ({ landed: false, resting: false, smoke: false, flame: false, ended: false, kindled: false, seen: 0, roof: false, book: false, found: [] }),
  setup(run) {
    // A chest left on its gift screen by a reload offers its gifts anew (nothing to do: it opens only on a choice).
    run.story.found ??= [];
  },
  acts: run => actionAt(run) !== null,
  update(run, events) {
    const { hero } = run, story = run.story;
    story.found ??= [];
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
    if (warm && story.landed && !story.ended && !hero.air && flat(hero, SQUARE) < SQUARE.r) {
      story.ended = true;
      events.push({ type: 'say', line: 'hearthEnd', always: true }, { type: 'chapterEnd', lit: run.lit.length });
    }
    // At the cold fire place: Flick calls into it, and nothing answers.
    if (warm && !story.flame && flat(hero, FIRE_PLACE) < FIRE_PLACE.r + 2 && !hero.air) {
      story.flame = run.tick || 1;
      if (!story.kindled) events.push({ type: 'say', line: 'clueFlame' });
    }
    // A moment later the lantern answers for the fire: it takes from Flick's own flame (the first rest on the bench
    // does the same for one who never came to the ring).
    if (warm && !story.kindled && story.flame && run.tick - story.flame > KINDLE_AFTER && flat(hero, FIRE_PLACE) < FIRE_PLACE.r + 5) kindleFire(run, events);
    // The bench by the fire: sit a moment, and the day is kept; once a visit, again after walking away. The first rest
    // after the meadow's fire lights the camp fire from Flick's lantern.
    const d = flat(hero, BENCH);
    if (!story.resting && d < NEAR_BENCH && !hero.air && hero.state === 'move') {
      story.resting = true;
      heal(run, hero.maxHearts, events);
      if (warm) events.push({ type: 'bench', x: BENCH.x, z: BENCH.z });
      if (warm && !story.kindled) kindleFire(run, events);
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
      offer(run, events, chest.name, run.gifts);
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
    const reach = (shape.r ?? shape.reach ?? 2.2) + .6, hero = run.hero;
    if (burning(run) && run.gates['door-lamp'] !== 'open' && flat(hero, LAMP) < reach && Math.abs(hero.y + 1.2 - LAMP.y) < 1.6) {
      run.gates['door-lamp'] = 'open';
      events.push({ type: 'hearthDoor', name: 'lamp' }, { type: 'lamp', x: LAMP.x, z: LAMP.z, y: LAMP.y }, { type: 'save', why: 'door' });
    }
    if (run.story.kindled && flat(hero, FIRE_PLACE) < FIRE_PLACE.r + reach) kindle(run, events);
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
  land, warm: WARM, anchor: SPOT,
  edges: villageColliders(),
  boards: () => BOARDS,
  toys: hearthToys,
  script
};
export { GROUND };
