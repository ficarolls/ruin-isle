// The Hearth as a part of the isle (see make.js for what a part gives): asleep until its own lane wakes it. One lands
// on its square from the meadow's crag; a bench by the cold fire lets one rest; every road ends at the smoke.
import { BOX, SPOT, WARM, land } from './land.js';
import { BENCH, FIRE_PLACE, SQUARE, villageColliders } from './village.js';
import { heal } from '../../../script.js';
import { hearthToys } from './toys.js';

const NEAR_BENCH = 1.5, AWAY = 4, SMOKE = 3.5;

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

const script = {
  level: null,
  story: () => ({ landed: false, resting: false, smoke: false, flame: false, ended: false }),
  update(run, events) {
    const { hero } = run, story = run.story;
    if (run.status !== 'play') return;
    // While the meadow's fire is cold (one who crossed the chasm early on foot) Flick keeps the Hearth's clues: the
    // story comes in its order.
    const warm = !!run.lit?.includes('meadow');
    // Down on the Hearth for the first time. (Flick's word that he knows the roads waits for a bridge to stand on one:
    // the Hearth's own lane.)
    if (warm && !story.landed && !hero.air) story.landed = true;
    // On the Hearth's square: the end of what can be played for now. Flick's line, and a quiet card over the living
    // picture (main.js): the first fire burns, three more wait, the isle goes this far for now. Free to walk on.
    if (warm && story.landed && !story.ended && !hero.air && Math.hypot(hero.x - SQUARE.x, hero.z - SQUARE.z) < SQUARE.r) {
      story.ended = true;
      events.push({ type: 'say', line: 'hearthEnd', always: true }, { type: 'chapterEnd', lit: run.lit.length });
    }
    // At the cold fire place: Flick calls into it, and nothing answers.
    if (warm && !story.flame && Math.hypot(hero.x - FIRE_PLACE.x, hero.z - FIRE_PLACE.z) < FIRE_PLACE.r + 2 && !hero.air) {
      story.flame = true;
      events.push({ type: 'say', line: 'clueFlame' });
    }
    // The bench by the fire: sit a moment, and the day is kept; once a visit, again after walking away. Before the
    // meadow's fire it heals and keeps the day all the same, but Flick's word for a warm fire (the `bench`) waits.
    const d = Math.hypot(hero.x - BENCH.x, hero.z - BENCH.z);
    if (!story.resting && d < NEAR_BENCH && !hero.air && hero.state === 'move') {
      story.resting = true;
      heal(run, hero.maxHearts, events);
      if (warm) events.push({ type: 'bench', x: BENCH.x, z: BENCH.z });
      events.push({ type: 'save', why: 'rest' });
    } else if (story.resting && d > AWAY) story.resting = false;
    // At the smoke where a road ends: not yet.
    if (!story.smoke && smokeGap(run) < SMOKE) {
      story.smoke = true;
      events.push({ type: 'say', line: 'closed', always: true });
    }
  }
};

export const hearth = {
  name: 'hearth',
  bounds: { x0: -70, x1: 70, z0: -334, z1: -158 },
  reach: BOX,
  land, warm: WARM, anchor: SPOT,
  edges: villageColliders(),
  toys: hearthToys,
  script
};
