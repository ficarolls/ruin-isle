// The forest's picture: its frame for the stage. The land and its big forms are land.js, its light light.js (isle-wood);
// Old Antler, Pip and the scene of the power are beings.js (isle-forest).
import * as THREE from 'three';
import { BED, BOUNDS, FLOOR, GLADE, POOL, RAMP } from '../../../../levels/isle/forest/land.js';
import { THINGS } from '../../../../levels/isle/forest/toys.js';
import { makeEyeGrid } from '../../../eyegrid.js';
import { flameHeroPose, flameShot, makeAntler, makeFlameScene, makePip, makeRise, makeSmoke, riseShot } from './beings.js';
import { buildLand, drawnLand, eyeInHill, eyeInTrunk, forestSight, underRoot } from './land.js';
import { bend, lights } from './light.js';

/**
 * The forest's living circles: its fire on Old Antler's back wakes the whole forest (reach 170); before it, the four
 * torches on his back, all burning, wake his glade alone (ARENA m round it, over the rise's seconds): green ground,
 * brown trunks, gold light, the best fight in colour while the forest behind stays ash. A defeat keeps the torches (and
 * the circle); leaving the forest puts them out (script.js leave), and the glade sleeps again.
 */
const BOX = { x0: BOUNDS.x0, z0: BOUNDS.z0, x1: BOUNDS.x1, z1: -158 }, ARENA = 34;
function forestFire(run) {
  if (run.lit?.includes('forest')) return { x: GLADE.x, y: FLOOR + 4, z: GLADE.z, reach: 170, box: BOX };
  const s = run.part === 'forest' ? run.story : run.parts?.forest?.story;
  return s?.torches?.every(Boolean) ? { x: GLADE.x, y: FLOOR + 4, z: GLADE.z, reach: ARENA, box: BOX } : null;
}

/** Old Antler for the eye: the middle of his body (his board's, not his root's) and the hero's gap to it, measured to
 *  the line along his length (a capsule as long as his back, as wide as his body). */
function foeBody(run, e) {
  const s = run.part === 'forest' ? run.story : null, b = s?.board;
  if (e.guard !== 'antler' || !b?.pose) return null;
  const { x, z, yaw } = b.pose, ax = Math.cos(yaw), az = Math.sin(yaw), h = run.hero;
  const u = Math.max(-b.hl, Math.min(b.hl, (h.x - x) * ax + (h.z - z) * az));
  return { x, z, gap: Math.hypot(h.x - (x + ax * u), h.z - (z + az * u)) - e.radius };
}

/**
 * The forest's things for the eye (isle-wood's eyeBlock asks it after its grid): what the rules hold solid now, the
 * standing trees, felled logs, thorns, braziers, mushrooms (run.solids: circles and boxes with their heights), with a
 * margin of .3 m. Cheap: a distance test per solid, the solids of the run only.
 */
// Thin things the eye may stand in as in leaves (the driver, 28 Dec): the thorns, a knot of stems drawn head-high; solid
// for him, not for the eye behind him (the wanderer pushed into the ring round the burning tree, the eye in his hood).
const SOFT_THINGS = new Set(THINGS.filter(t => t.kind === 'thorn').map(t => `toy-${t.id}`));
function thingBlock(run, x, y, z) {
  for (const c of run?.solids ?? []) {
    // (not the rooms' rim trunks: they are drawn soft, opened round the line to him, so the eye may stand in that row
    //  and give way back through it rather than come into his hood; the hall's south edge, 28 Dec)
    if (c.name === 'rim-trunk' || SOFT_THINGS.has(c.name)) continue;
    if (y < (c.low ?? -Infinity) - .3 || y > (c.high ?? Infinity) + .3) continue;
    if (c.r !== undefined ? (x - c.x) ** 2 + (z - c.z) ** 2 < (c.r + .3) ** 2 : Math.abs(x - c.x) < (c.hx ?? 0) + .3 && Math.abs(z - c.z) < (c.hz ?? 0) + .3) return c.name ?? 'solid';
  }
  return '';
}

// Old Antler asleep is a rock to the eye (the driver: while he sleeps he is no foe, his hide a hill): his body in the
// pose he lies in, laid into a grid of its own when he lies down; the grid is let go the tick he wakes.
const SLEEPING = new Set(['sleep', 'lying', 'rest']);
const sleeper = { on: false, key: null, at: 0, laid: 0, grid: makeEyeGrid({ x0: BED.x0 - 16, x1: BED.x1 + 16, y0: FLOOR - 8, y1: FLOOR + 24, z0: BED.z0 - 16, z1: BED.z1 + 16 }, .5) };

// A search for an open angle can try the same chest against dozens of rays.
function nearSleeper(h) {
  if (sleeper.x !== h.x || sleeper.y !== h.y || sleeper.z !== h.z) {
    sleeper.x = h.x; sleeper.y = h.y; sleeper.z = h.z;
    sleeper.near = sleeper.grid.touches(h.x, h.y + 1.2, h.z, 3);
  }
  return sleeper.near;
}

export const forestView = {
  name: 'forest',
  // The forest's foes, the most that stand at once (one group awake at a time; soldiers from two fires).
  foes: { thornling: 4, pretender: 2, soldier: 2 },
  files: ['husk', 'forest', 'antler', 'thornling', 'mimic', 'pip', 'flick', 'whiteflame'],
  // The eye keeps out of what the wood draws (its grid) and of the things that stand, fall and break (thingBlock).
  // `core`: only the drawing itself, not the grid's margin (isle camera.js: a line that begins in the margin may leave it).
  // (his own space, 1 m round him up past his head, is never a trunk or the sleeper to the eye: its line starts at his
  //  head, and leaning on Antler asleep the sleeper's grid cells round the body refused it from the first .4 m)
  eyeBlock(x, y, z, run, core = false) {
    if (run?.hero) {
      const sight = forestSight(run);
      if (sight !== 'inside') return sight === 'hill' && eyeInHill(x, y, z) ? 'hill' : '';
    }
    const h = run?.hero, own = !!h && (x - h.x) ** 2 + (z - h.z) ** 2 < 1 && y > h.y - .5 && y < h.y + 2.1, r = core ? .05 : .45;
    // (by name, as the isle eye's own tests answer: what refuses the eye is the first thing to know when it sits wrong)
    // Beneath the walk-up root the brook runs between the bark overhead and its bank. A second
    // margin around the occupied half-metre cells closes that gap entirely. Keep the cells themselves.
    const open = h && underRoot(h);
    if (!own && eyeInTrunk(x, y, z, open ? .05 : r, open)) return 'trunk';
    if (!own && sleeper.on && (core ? sleeper.grid.at(x, y, z) : sleeper.grid.touches(x, y, z, r))) {
      // Only the horns project past both edges of the bed. When Tavi walks
      // under one, let the sight line cross its full thickness. Cutting the
      // ray off at a fixed distance from him can leave the eye inside it.
      const horn = (x < BED.x0 || x > BED.x1) && (z < BED.z0 || z > BED.z1);
      if (core || !horn || !h || run.story?.antler?.mode !== 'sleep' || !nearSleeper(h)) return 'sleeper';
    }
    const thing = run?.part === 'forest' ? forestView.thingBlock?.(run, x, y, z) : '';
    return thing ? `thing:${thing}` : '';
  },
  // The land as drawn, for the lab's sight (src/lab/control.js): the lab page must not import the view's files twice.
  drawn: drawnLand,
  softRoot: underRoot,
  // From the first lamp to the bridge. Under the far side of the spiral the brook
  // has its own low passage. Leave its choice of angle to the usual clearance test.
  orbit(h) {
    const dx = h.x - RAMP.x, dz = h.z - RAMP.z;
    if (h.y < FLOOR && h.z < POOL.z0) return null;
    // After missing the lip and dropping into the water, look diagonally along
    // the open bank. Looking back at the tree puts a rim trunk across the exit.
    if (h.y < FLOOR && dx < -RAMP.core && underRoot(h)) return -Math.PI + .35;
    const radius = Math.hypot(dx, dz);
    if (radius > RAMP.r1 + .1) return null;
    // At the inside corner look from the open side of the first bend. Even
    // half a step toward the bridge wall would put the eye behind it.
    const inside = THREE.MathUtils.clamp(RAMP.r0 - radius, 0, 1);
    const corner = THREE.MathUtils.clamp(Math.min(dz / RAMP.core, 1 + dx / .45), 0, 1);
    return Math.atan2(-dx, -dz) - .45 * inside * corner;
  },
  // In the wood's small rooms a trunk or the Elder at his back turns the eye aside (src/camera.js swingTight).
  swingTight: run => run.part === 'forest',
  // Its land is drawn on the rules' own grid: the eye needs no margin off it (isle camera.js exactLand). Nor 4 m out
  // from its east side, by the way in: there the rules' wood rises at the box's edge where the picture's outside folds
  // down to the moss, and the margin refused every place of the eye beside him (his hood at the mouth, 28 Dec).
  exactLand: (x, z) => x >= BOUNDS.x0 && x <= BOUNDS.x1 + 4 && z >= BOUNDS.z0 && z <= -158,
  // Its fire on Old Antler's back in his glade: the colour wave runs from there over the whole forest.
  fire: forestFire,
  foeBody,
  thingBlock,
  bend,
  lights,
  // The scene of the power and the hero in it (beings.js, isle-forest's).
  shot: (run, rig, at, real, calm) => { if (!flameShot(run, rig, at, real, calm, eyeInTrunk)) riseShot(run, rig, at, real, calm, eyeInTrunk); },
  heroPose: flameHeroPose,
  async build({ toon, phone }, files) {
    const group = new THREE.Group();
    const land = await buildLand(group, toon, files, phone);
    // The burning tree's hollow and fire, the person of light of the power's scene, what falls and flies in the rise
    // and the fire on his back's pillars (beings.js, isle-forest's).
    // They live under one group of their own, which is drawn only while the hero is inside the wood.
    const beings = new THREE.Group();
    beings.name = 'forest-beings';
    group.add(beings);
    const scene = makeFlameScene(files, toon), rise = makeRise(toon);
    beings.add(scene.group, rise.group);
    const antler = makeAntler(files.antler, toon);
    beings.add(antler.group);
    const pip = makePip(files.pip, toon);
    beings.add(pip.group);
    const smoke = makeSmoke(toon);
    beings.add(smoke.group);
    return {
      group,
      /** The scene of the power's look of the hero (make.js `shore`, view.js dress): the burning blade lifted. */
      get shore() { const look = scene.look; return look ? { look } : null; },
      update(run) {
        // In a part that never sees the wood (a memory's terrace, far over the sea) nothing of it draws; from the
        // meadow and the Hearth only its hill, its ground and the Elder (land.js), none of its beings.
        const away = forestSight(run) === 'none';
        group.visible = !away;
        if (away) return;
        land.update(run);
        beings.visible = !land.out;
        const s = run.parts?.forest && (run.part === 'forest' ? run.story : run.parts.forest.story);
        if (!s?.board) { sleeper.on = false; return; }
        scene.update(run, s);
        rise.update(run, s);
        antler.update(run, s);
        // The glade can turn half a circle while the same Sleep clip keeps playing.
        const lies = SLEEPING.has(s.antler?.mode), key = lies ? `${s.antler.mode}:${s.antler.since}:${s.antler.turns}` : null;
        // (laid as he lies down, and once more half a second later, when his pose has surely been drawn)
        if (key !== sleeper.key) { sleeper.key = key; sleeper.at = run.tick; sleeper.laid = 0; }
        if (lies && sleeper.laid < 2 && run.tick - sleeper.at >= sleeper.laid * 30) {
          sleeper.laid++;
          sleeper.grid.clear();
          sleeper.x = null;
          antler.group.updateMatrixWorld(true);
          // The eye may pass through the posts. The bark still blocks it even where Tavi shows through.
          antler.group.traverseVisible(o => { if (o.isMesh && !o.material.userData.eyePass) sleeper.grid.add(o); });
        }
        if (!lies && sleeper.laid) { sleeper.grid.clear(); sleeper.laid = 0; }
        sleeper.on = lies;
        pip.update(run);
        smoke.update(run, s);
      }
    };
  }
};

