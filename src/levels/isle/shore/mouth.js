// The Dark Mouth. A flash lights the throat from her front, even beyond the sword's reach.
import { hurtGuardian } from '../../../guardian.js';
import { TRENCH } from './land.js';
import { CENTER } from './narrow.js';

export const MOUTH = { x: CENTER.x, y: TRENCH.y, z: TRENCH.z0 + 3, fx: 0, fz: 1 };
export const BITE = 120, COIL = 80, COIL_RADIUS = 9, RAIN = [50, 62, 74];
// With 54 ticks of immunity, the bite can still be countered but cannot charge a second heart loss.
export const INHALE = { at: 68, start: 12.5, end: 7.5, half: 1.25 };
export const CYCLE = ['gulp', 'burst', 'coil', 'rain'];
export const DARK_MOVES = {
  gulp: { far: 60, glint: 'white', paced: false, hits: [
    { fromStage: 2, at: INHALE.at, glint: 'violet',
      shape: { kind: 'line', length: INHALE.start - INHALE.end, width: INHALE.half, low: true, on: 'inhale' } },
    { at: BITE, shape: { kind: 'sector', r: 6, arc: 80, on: 'mouth' } }
  ] },
  coil: { far: 60, glint: 'violet', paced: false, hits: [{ at: COIL, shape: { kind: 'circle', r: COIL_RADIUS, low: true, on: 'coil' } }] },
  rain: { far: 60, glint: 'violet', paced: false, hits: RAIN.map(at => ({ at, shape: { kind: 'circle', r: 1.4, on: 'rain' } })) }
};

export function inGulp(h) {
  const dx = h.x - MOUTH.x, dz = h.z - MOUTH.z;
  return Math.hypot(dx, dz) <= 12 + 1e-9 && Math.abs(dx) <= dz * Math.tan(Math.PI / 6) + 1e-9;
}

export function drawIn(h) {
  const dx = MOUTH.x - h.x, dz = MOUTH.z - h.z, d = Math.hypot(dx, dz);
  if (d <= 1.8) return;
  h.x += dx / (30 * d);
  h.z += dz / (30 * d);
}

export function lightMouth(run, events) {
  const f = run.story.fight;
  if (f?.state !== 'on' || !events.some(a => a.type === 'swing' && a.weapon === 'dawn')) return;
  const e = run.enemies.find(a => a.id === f.id);
  if (e?.move !== 'gulp' || e.state !== 'tell' || e.stateTick >= BITE || !inGulp(run.hero)) return;
  run.hero.touched.push(e.id);
  delete e.hitParts;
  hurtGuardian(run, e, { way: 'fall', source: 'dawn', by: 'hero' }, events);
  if (e.state === 'stun') e.stateTicks = 120;
}

export function mouthStep(run, e, f, events) {
  if (e.state === 'tell') {
    if (e.move === 'gulp' && !f.spoke) {
      f.spoke = true;
      events.push({ type: 'say', line: 'tideMouth' });
    }
    // A new pair replaces the old one. They lie across the path from the middle to the mouth.
    if (e.move === 'coil' && e.stateTick === COIL || e.move === 'burst' && events.some(a => a.type === 'strike' && a.id === e.id)) {
      f.pearls = [-1, 1].map(side => ({ x: CENTER.x + 2 * side, z: CENTER.z - 2, y: TRENCH.y }));
    }
  }
  if (!f.pearls || !run.powers.dawn || run.charge >= 1) return;
  const h = run.hero;
  f.pearls = f.pearls.filter(p => {
    if (run.charge >= 1 || Math.abs(p.y - h.y) > 1 || Math.hypot(p.x - h.x, p.z - h.z) > 1) return true;
    run.charge = Math.min(1, run.charge + .5);
    if (run.charge === 1) events.push({ type: 'dawnReady' });
    return false;
  });
}
