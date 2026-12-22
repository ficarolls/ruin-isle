// The eye of the vigil. On the bridge it stands low behind the Keeper and looks along the way to the temple, the storm
// and the moon over it: the first picture. On the square it rises and looks down over the crowd.
import { smoothstep } from '../../../geometry.js';
import { POWERS } from '../../../arsenal.js';
import { BRIDGE, COURT, GUARDIAN, PILLARS, ground as land } from '../../../levels/vigil/land.js';

const RAD = Math.PI / 180;
// The temple stands beyond the court's north edge: its face, wings and towers. The eye never goes inside it.
const inTemple = (x, y, z) => z < COURT.north - .3 && Math.abs(x) < 24 && y < COURT.y + 34;
const frame = { wide: 0, foe: null, aim: null };
const BRIDGE_VIEW = { pitch: 3 * RAD, length: 8.2, lens: 46, portrait: { length: 8.6, lens: 64, pitch: -4 * RAD } };
const SQUARE_VIEW = { pitch: 24 * RAD, length: 8.4, lens: 50, portrait: { length: 14, lens: 70, pitch: 24 * RAD } };
// How far along the bridge the hero is: 1 on the bridge, 0 once on the square.
const onBridge = run => run.stepName === 'bridge' ? smoothstep(BRIDGE.foot - 2, BRIDGE.foot + 10, run.hero.z) : 0;

// It starts as on the bridge, where the prologue begins: the rig reads these before it first asks frame().
export const camera = {
  ...BRIDGE_VIEW, portrait: { ...BRIDGE_VIEW.portrait },
  frame(run) {
    const k = onBridge(run);
    this.pitch = SQUARE_VIEW.pitch + (BRIDGE_VIEW.pitch - SQUARE_VIEW.pitch) * k;
    this.length = SQUARE_VIEW.length + (BRIDGE_VIEW.length - SQUARE_VIEW.length) * k;
    this.lens = SQUARE_VIEW.lens + (BRIDGE_VIEW.lens - SQUARE_VIEW.lens) * k;
    this.portrait.length = SQUARE_VIEW.portrait.length + (BRIDGE_VIEW.portrait.length - SQUARE_VIEW.portrait.length) * k;
    this.portrait.lens = SQUARE_VIEW.portrait.lens + (BRIDGE_VIEW.portrait.lens - SQUARE_VIEW.portrait.lens) * k;
    this.portrait.pitch = SQUARE_VIEW.portrait.pitch + (BRIDGE_VIEW.portrait.pitch - SQUARE_VIEW.portrait.pitch) * k;
    // Over the crowd the eye stands back and looks down a little, so the whole ring round the hero shows.
    frame.wide = run.stepName === 'horde' ? 1 : 0;
    const type = run.stepName === 'colossus' ? 'colossus' : run.stepName === 'king' ? 'shadow' : null;
    frame.foe = type ? run.enemies.find(e => e.type === type) ?? null : null;
    if (type === 'colossus') {
      this.pitch = 5 * RAD;
      this.length = 16;
      this.lens = 64;
      this.portrait.length = 18;
      this.portrait.lens = 79;
      this.portrait.pitch = 8 * RAD;
    }
    // By the temple's face the eye swings round to look at the door, so it never has to stand in the stone.
    frame.aim = frame.foe && type === 'colossus' && ['wake', 'kneel', 'finish'].includes(frame.foe.state)
      ? Math.atan2(frame.foe.x - run.hero.x, frame.foe.z - run.hero.z)
      : run.hero.z < COURT.north + 3 && !frame.foe ? Math.PI : null;
    return frame;
  },
  // The eye stays inside the balustrade: beyond it there is only the drop to the clouds.
  room(x, z, dx, dz, far) {
    for (let s = .3; s < far; s += .3) if (land.walk(x + dx * s, z + dz * s) > .9) return s;
    return far;
  },
  clip(pivot, direction, length) {
    for (let s = .15; s < length + .15; s += .15) {
      const at = Math.min(s, length), px = pivot.x + direction.x * at, pz = pivot.z + direction.z * at, py = pivot.y + direction.y * at;
      // Against the temple the eye stops short of the stone, however close that is: frame() turns it away from there.
      if (inTemple(px, py, pz)) return Math.max(.3, at - .45);
      if (py < land.height(px, pz) + .4) return Math.max(2.4, at - .45);
    }
    return length;
  }
};

const lossShots = new WeakMap();
const safe = (run, king) => king.next !== 'last' && king.move !== 'last' &&
  !run.marks.some(m => m.enemyId === king.id && !m.done && m.due - run.tick <= 60);

/** Start once, at a safe moment within three seconds. If danger returns, ease out before impact. */
export function pillarFrame(run, king) {
  if (!king || run.stepName !== 'king' || run.story.lossAt === null) return null;
  const at = run.story.lossAt, age = run.tick - at;
  const index = POWERS.filter(name => !run.story.powers[name]).length - 1;
  if (!PILLARS[index] || age < 0) return null;
  let scene = lossShots.get(run);
  if (!scene || scene.at !== at) {
    scene = { at, index, start: null, retreat: null };
    lossShots.set(run, scene);
  }
  if (scene.start === null && age <= 180 && king.state !== 'catch' && safe(run, king)) scene.start = run.tick;
  if (scene.start === null) return null;
  const elapsed = run.tick - scene.start;
  if (scene.retreat === null && (!safe(run, king) || elapsed >= 84)) scene.retreat = elapsed;
  const weight = smoothstep(0, 24, elapsed) * (scene.retreat === null ? 1 : 1 - smoothstep(0, 24, elapsed - scene.retreat));
  return elapsed < 108 && (scene.retreat === null || elapsed < scene.retreat + 24)
    ? { pillar: PILLARS[index], age: elapsed, weight } : null;
}

/** Keep the light standing until the eye reaches it. The rules still lose the power immediately. */
export function pillarPicture(run, index) {
  const scene = lossShots.get(run);
  if (!scene || scene.at !== run.story.lossAt || scene.index !== index) return run.story.pillars[index];
  const age = run.tick - scene.at;
  if (scene.start === null) return age <= 180 ? 1 : Math.max(0, 1 - (age - 180) / 60);
  return 1 - smoothstep(24, 84, run.tick - scene.start);
}

export function vigilShot(run, rig, hero, real, calm) {
  const shot = rig.shot, portrait = rig.camera.aspect < 1;
  const foe = camera.frame(run).foe;
  const afterGuardian = run.stepName === 'king' && run.story.guardian.kneelAt !== null;
  const oldRuin = afterGuardian && run.stepTick < 114;
  let want = 0;
  // A three-quarter view of the giant from inside the square: its feet, the Keeper and the hammer above it.
  if (oldRuin || foe?.type === 'colossus' && ['wake', 'kneel', 'finish'].includes(foe.state)) {
    const guardian = oldRuin ? GUARDIAN : foe;
    const dx = guardian.x - hero.x, dz = guardian.z - hero.z, gap = Math.hypot(dx, dz) || 1;
    const waking = !oldRuin && foe.state === 'wake';
    const k = waking ? foe.stateTick / foe.stateTicks : 1;
    const back = waking ? gap * .58 + (portrait ? 5.5 : 7.5) : Math.max(14, gap * .56);
    const side = waking ? .6 : portrait ? 4.0 : 6.0;
    const mx = hero.x + dx * .58, mz = hero.z + dz * .58;
    shot.at.set(mx - dx / gap * back - dz / gap * side, hero.y + 2.45, mz - dz / gap * back + dx / gap * side);
    const finishArc = !oldRuin && foe.state === 'finish' ? 1 - smoothstep(65, 112, foe.stateTick) : 0;
    shot.to.set(mx, GUARDIAN.y + (waking ? 4.6 + 1.2 * smoothstep(.57, .95, k) : 4.2 + finishArc * 1.3), mz);
    shot.lens = portrait ? 83 : 64;
    if (oldRuin) want = 1 - smoothstep(90, 114, run.stepTick);
    else if (waking) {
      want = smoothstep(0, .07, k) * (1 - smoothstep(.94, 1, k));
      if (foe.stateTick >= 168 && !shot.braced) { shot.braced = true; rig.shake?.(.85); }
      if (foe.stateTick < 168) shot.braced = false;
    } else want = foe.state === 'kneel' ? smoothstep(0, 24, foe.stateTick) : 1;
  } else if (foe?.type === 'shadow') {
    const t = foe.stateTick, y = land.height(foe.x, foe.z);
    const dx = hero.x - foe.x, dz = hero.z - foe.z, gap = Math.hypot(dx, dz) || 1;
    const fx = dx / gap, fz = dz / gap;
    const entrance = run.stepTick - (afterGuardian ? 114 : 0);
    if (foe.state === 'wake' && entrance >= 0 && entrance < 120) {
      shot.at.set(foe.x + 3.2, y + 2.35, foe.z + 13.5);
      shot.to.set(foe.x, y + 3.5, foe.z);
      shot.lens = portrait ? 70 : 52;
      want = smoothstep(0, 18, entrance) * (1 - smoothstep(84, 120, entrance));
    } else if (foe.state === 'catch' || foe.state === 'tell' && foe.move === 'last') {
      const catching = foe.state === 'catch';
      // Aim between the two, from their side. Choose the side that stays in front of the temple.
      const focusGap = catching ? Math.min(gap, 5) : gap;
      const side = fx > 0 ? 1 : -1, back = Math.max(portrait ? 13 : 10, focusGap * (portrait ? .95 : .65));
      const mx = foe.x + fx * focusGap * .42, mz = foe.z + fz * focusGap * .42;
      shot.at.set(mx + fx * 4.25 - fz * side * back, y + 2.8, Math.max(COURT.north + .8, mz + fz * 4.25 + fx * side * back));
      shot.to.set(mx, y + 2.9, mz);
      shot.lens = portrait ? 75 : 54;
      want = smoothstep(0, catching ? 12 : 16, t) * (catching ? 1 - smoothstep(57, 70, t) : 1);
    } else {
      const loss = pillarFrame(run, foe);
      if (loss) {
        const { pillar, weight } = loss, dx = pillar.x - foe.x, dz = pillar.z - foe.z, d = Math.hypot(dx, dz) || 1;
        // Looking from the west of the King, past his shoulder to the beacon island, below the pillar's tip.
        const back = portrait ? 17 : 10;
        shot.at.set(foe.x - dx / d * back - dz / d * 3.5, y + 3.5, Math.max(COURT.north + 1, foe.z - dz / d * back + dx / d * 3.5));
        shot.to.set(foe.x + dx / d * 24 - dz / d * 1.5, y + 3.6, foe.z + dz / d * 24 + dx / d * 1.5);
        shot.lens = portrait ? 82 : 56;
        want = weight;
      }
    }
  }
  shot.on = want;
  shot.free = true;
}
