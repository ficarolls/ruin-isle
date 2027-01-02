// The meadow's pictures on the isle: the plain one always, the full one streamed in as the hero comes near.
import { cragSlices, fieldSlices, meadowField, plainCrag } from './plain.js';
import { AREA } from './full/land.js';
import { buildMeadow } from './full/index.js';
import { BOWL, CRAG, TOWER } from '../../../../levels/isle/meadow/land.js';
import { rampAt } from '../../../../levels/isle/meadow/crag.js';
import { FILM, SHORE } from '../../../../levels/isle/meadow/script.js';
import { filmToRig } from './film.js';
import { filmYaw, sparkCalm, sparkEye, sparkTime, sparkToRig } from './spark.js';

const noLights = [], bowlLight = [{ x: BOWL.x, y: BOWL.y + 2, z: BOWL.z, r: 15, strength: 3.1 }];
const risingLight = [{ ...bowlLight[0] }];

export const meadowView = {
  name: 'meadow',
  files: ['ruins', 'blot', 'slasher', 'tusker', 'watcher', 'granny', 'nib', 'goat', 'cloak', 'crag'],
  // Its foes at most at once: the second wave and the sleeping blots, the Watcher.
  foes: { blot: 5, slasher: 2, tusk: 1, watcher: 1 },
  // Its fire, and how far its colour wave runs: to its farthest point, the cove in the south.
  // The ring of colour leaves the bowl at 7 s of the film, 4.2 s after the fire takes.
  // Its colour stays on the meadow: north it ends at the gorge's chasm; the Hearth and the rest wait for their fires.
  fire: { x: BOWL.x, y: BOWL.y + 1.55, z: BOWL.z, reach: 165, delay: (FILM.wave - FILM.column) / 60, even: true, box: { x0: -150, z0: -104, x1: 72, z1: 170 } },
  lights(run) {
    if (!run.lit?.includes('meadow')) return noLights;
    const film = run.part === 'meadow' && run.story?.bowl === 'film' ? run.story.film : null;
    const rise = film === null ? 1 : Math.max(0, Math.min(1, (film - FILM.column) / 120));
    if (rise === 1) return bowlLight;
    risingLight[0].strength = 3.1 * rise;
    return risingLight;
  },
  /** The sun stays on the sea's edge until its beat in the film. */
  holdsHour: run => run.part === 'meadow' && run.story?.bowl === 'film' && run.story.film < FILM.sun,
  shot: (run, rig, at, real, calm) => { filmToRig(run, rig, calm); sparkToRig(run, rig, calm); },
  /** Tavi posed by the meadow's scenes: still by the bowl through Flick's words and the film, the spear drawn. */
  heroPose(run, at, mix) {
    if (run.part !== 'meadow') return null;
    const story = run.story;
    if (story?.bowl === 'words' || story?.bowl === 'film') return { yaw: Math.atan2(-.79, -.61), clip: 'Idle', moment: ((run.tick + mix) / 180) % 1, weapon: 'spear' };
    // The shore: he looks at the trembling shard; the spark burns his finger as it leaps (a flinch), then he stands.
    // The first meeting with Flick (spark.js): the film's time goes to the hero view, which draws the spark on his body.
    const spark = sparkTime(run, mix), film = spark === null ? {} : { spark: { t: spark, calm: sparkCalm(), eye: sparkEye() }, yaw: filmYaw(run, spark) };
    // The shard lifted before his face (the shore's own lift, Cheer held low) until the spark dives for the lantern.
    if (story?.shard === 'trembles' && story.shardTick < SHORE.arc) return { clip: 'Cheer', moment: .3 * Math.min(1, (story.shardTick + mix) / 30), ...film };
    if (story?.shard === 'trembles') return { clip: 'Idle', moment: ((run.tick + mix) / 90) % 1, ...film };
    if (story?.shard === 'leapt' && story.shardTick < 40) return { clip: 'Hurt', moment: Math.min(.999, (story.shardTick + mix) / 40), ...film };
    if (spark !== null) return film;
    if (story?.spear === 'taken' && story.spearAt !== undefined && run.tick >= story.spearAt && run.tick - story.spearAt < 45) {
      return { clip: 'Cheer', moment: Math.min(.999, (run.tick - story.spearAt + mix) / 45), weapon: 'spear' };
    }
    return null;
  },
  // Its full picture: the old meadow's drawing on the new land, built in slices; its own group under the stage's.
  async load(kit, files, breathe) {
    const full = await buildMeadow(kit, files, breathe);
    kit.keepWorld(full.world, AREA);
    full.group.visible = false;
    kit.group.add(full.group);
    return full;
  },
  show: (full, on) => full.show(on),
  drop: full => { full.group.removeFromParent(); full.dispose(); },
  // Its pictures read the meadow's own story: while the hero is in another part (a memory, the Hearth) they wait.
  reset: (full, run, fresh) => run.part === 'meadow' && full.reset(run, fresh),
  event: (full, e, run, calm) => run.part === 'meadow' && full.event(e, run, calm),
  update: (full, run, frame) => run.part === 'meadow' && full.update(run, frame),
  // At the stage's start a few milliseconds' stand-in: the field every 6 m and the crag's far mesh. The true plain
  // picture (a metre over the ridge, the phone's rock) is made later, a slice at a time (make.js `later`): on a phone
  // its 50 ms here were a quarter of a second in one piece.
  shapes: files => [
    { role: 'ground', geometry: meadowField({ step: 6, fine: false }) },
    { role: 'cliff', geometry: plainCrag(files.crag.scene.getObjectByName('crag_far')) }
  ],
  later: function* (files) {
    const rock = yield* cragSlices(files.crag.scene.getObjectByName('crag_phone'));
    return yield* fieldSlices({ then: [rock] });
  },
  /** The bowl on the crag's top and its fire: the eye stands neither in it nor in its column. */
  eyeBlock: (x, y, z) => Math.hypot(x - BOWL.x, z - BOWL.z) < BOWL.r + .5 && y > BOWL.y - 1 && y < BOWL.y + 9,
  /** On the tower's top and on the crag's the eye stands back and looks north, over the isle to the temple. */
  vista(run) {
    const h = run.hero;
    if (h.air) return null;
    if (Math.hypot(h.x - TOWER.x, h.z - TOWER.z) < TOWER.r + .6 && h.y > TOWER.y - 1) return { aim: Math.PI };
    if (Math.hypot(h.x - CRAG.x, h.z - CRAG.z) < CRAG.flat + 1 && h.y > CRAG.top - 1) return { aim: Math.PI };
    return null;
  },
  /**
   * On the rock's narrow ways the eye stays behind him along the way, the way he walks it, and swings by itself no
   * more: only the player's hand turns it (src/camera.js `steady`).
   */
  way(run) {
    const h = run.hero;
    if (run.part !== 'meadow' || h.cloak > 0) return null;
    const w = rampAt(h.x, h.z);
    if (!w || w.half - w.gap < 0) return null;
    const sign = h.fx * w.tx + h.fz * w.tz >= 0 ? 1 : -1;
    return { aim: Math.atan2(w.tx * sign, w.tz * sign) };
  },
  // The lab's look: over the meadow from the start, the court from its gate, the crag and the gorge.
  shots: [
    { at: [-15.4, 11, 94.2], to: [5, 12.2, -60], lens: 44 },
    { at: [-18, 22, 20], to: [30, 20, -30], lens: 46 },
    { at: [0, 14, -40], to: [0, 6, -110], lens: 50 }
  ]
};
