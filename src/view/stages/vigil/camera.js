// The eye of the vigil. On the bridge it stands low behind the Keeper and looks along the way to the temple, the storm
// and the moon over it: the first picture. On the square it rises and looks down over the crowd.
import { smoothstep } from '../../../geometry.js';
import { POWERS } from '../../../arsenal.js';
import { BRIDGE, COURT, PILLARS, ground as land } from '../../../levels/vigil/land.js';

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
      this.pitch = 12 * RAD;
      this.length = 12;
      this.lens = 57;
      this.portrait.length = 15;
      this.portrait.lens = 74;
      this.portrait.pitch = 12 * RAD;
    }
    // By the temple's face the eye swings round to look at the door, so it never has to stand in the stone.
    frame.aim = frame.foe && type === 'colossus' && frame.foe.state === 'wake'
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

/** A pillar's death may turn the eye only while there is a full second before the next impact. */
export function pillarFrame(run, king) {
  if (!king || run.stepName !== 'king' || run.story.lossAt === null || king.next === 'last') return null;
  if (run.marks.some(m => m.enemyId === king.id && !m.done && m.due - run.tick <= 60)) return null;
  const age = run.tick - run.story.lossAt;
  if (age < 0 || age >= 72) return null;
  const index = POWERS.filter(name => !run.story.powers[name]).length - 1;
  return PILLARS[index] ? { pillar: PILLARS[index], age } : null;
}

export function vigilShot(run, rig, hero, real, calm) {
  const shot = rig.shot;
  const foe = camera.frame(run).foe;
  let want = 0;
  if (foe?.type === 'colossus' && foe.state === 'wake') {
    const k = foe.stateTick / foe.stateTicks;
    const dx = foe.x - hero.x, dz = foe.z - hero.z, gap = Math.hypot(dx, dz) || 1;
    const back = Math.max(6, 16 - gap);
    shot.at.set(hero.x - dx / gap * back, hero.y + 1.5, hero.z - dz / gap * back);
    shot.to.set(hero.x + dx * .66, hero.y + 4.1 + 1.6 * smoothstep(.35, .8, k), hero.z + dz * .66);
    shot.lens = rig.camera.aspect < 1 ? 72 : 54;
    want = smoothstep(0, .10, k) * (1 - smoothstep(.83, 1, k));
  } else {
    const loss = foe?.type === 'shadow' ? pillarFrame(run, foe) : null;
    if (loss) {
      const { pillar, age } = loss, dx = pillar.x - foe.x, dz = pillar.z - foe.z, d = Math.hypot(dx, dz) || 1;
      const y = land.height(foe.x, foe.z);
      shot.at.set(foe.x - dx / d * 8 - dz / d * 2, y + 2.4, foe.z - dz / d * 8 + dx / d * 2);
      shot.to.set(foe.x + dx / d * 18, y + 3, foe.z + dz / d * 18);
      shot.lens = rig.camera.aspect < 1 ? 68 : 51;
      want = smoothstep(0, 14, age) * (1 - smoothstep(49, 72, age));
    }
  }
  // A pending blow takes precedence immediately, even half way through a loss shot.
  shot.on = calm && want < .5 ? 0 : want;
  shot.free = true;
}
