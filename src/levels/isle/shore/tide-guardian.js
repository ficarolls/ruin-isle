// Mother Tide, the shore's guardian (isle-shore plan section 6), on the engine of
// src/guardian.js and its place hooks (walk, drive, mark, immune). The one idea: she is the water itself; nothing
// reaches her while she swims in the walls of water either side of the trench, and he can only hurt her when she has
// come out at him. Her shadow follows HIM along her wall, so he chooses where the wall swells and where she lands:
//   burst  she lunges along the marked line, 4 m past him (farther in the Dark Mouth). He led her from the middle:
//          her head lies on the floor, open (90 ticks). He hugged the far side:
//          her head reaches the other wall and she slides into it, no opening (and swims there now).
//   snap   he stands close under her wall: her head comes out at him (white: answered, the counter stuns her open).
//   tail   from the other wall, low along the floor (violet: jump it); it opens nothing.
//   wave   the two wrecks above the low wave shelter him.
//   cross  her back spans the narrow corridor, within reach of a blade or a broadside.
// The middle, the most frightening place, is the right one. Rules only: one pose a tick, the picture reads it.
import { defineGuardian } from '../../../guardian.js';
import { blocksHero } from '../../../enemies.js';
import { overlap } from '../../../space.js';
import { CENTER, CLOSE, HALF, PUSH, SNAP_ADVANCE, crossBody } from './narrow.js';
import { CYCLE, DARK_MOVES, INHALE, MOUTH, drawIn } from './mouth.js';
import { TRENCH } from './land.js';

/** The trench between the walls: its floor, the two walls' faces (x), its ends; `deep`: how far in the wall she swims. */
export const FIELD = { west: TRENCH.x0, east: TRENCH.x1, z0: TRENCH.z0, z1: TRENCH.z1, y: TRENCH.y, deep: 1.6 };
/** Her lead: before each move her shadow stalks him along the wall `stalk` ticks (only then is a landing fixed, by the
 * move's start), she is out of the wall `lunge` ticks before her hit; a reach of `far` metres or more puts her head in
 * the other wall. Her shadow keeps up with him at `pace` metres a tick, and goes back into the wall at `back`. */
export const LEAD = { stalk: 36, lunge: 12, far: 25, past: 4, pace: 8 / 60, back: .5 };
// Before the wave, even a head just short of the far wall needs up to 54 ticks to return under the sand.
const RETURN_BEFORE_WAVE = 60;
export const TAIL_HALF = 1.25;
/** The first try teaches: her first moves in this order, each after a long stalk; after a hit on him a pause. Every
 * blow of part 1 costs one heart (parts 2 and 3 may hurt more). */
export const LESSON = { moves: ['burst', 'snap', 'tail'], stalk: 110, afterHit: 150 };

// The picture reads these too: the lunge, closing jaw and low sweep land on the engine's ticks.
export const TIDE_HITS = { burst: 48, snap: 46, tail: 56, cross: 70, wave: 64 };

// The floor ends just behind the head. At the opening choose the nearest
// free point on the circle inside the banks, after the blow and next input.
export function clearCross(run, e) {
  const h = run.hero;
  if (e.part !== 1 || e.move !== 'cross' || !e.tide.out || !blocksHero(e) || !overlap(e, h)) return;
  if (['dash', 'held', 'fallen'].includes(h.state) ||
      h.state === 'strike' && (h.carry || h.move?.motion === 'lunge' && h.strikePhase === 'active')) return;
  const foot = run.tuning.hero.radius, r = e.radius + foot;
  const dx = h.x - e.x, dz = h.z - e.z, d = Math.hypot(dx, dz);
  if (d >= r) return;
  const x = e.x + (d ? r * dx / d : r * e.tide.side);
  const wall = HALF - foot;
  if (Math.abs(x - CENTER.x) <= wall) {
    h.x = x;
    h.z = e.z + (d ? r * dz / d : 0);
  } else {
    h.x = CENTER.x + Math.sign(x - CENTER.x) * wall;
    h.z = e.z + Math.sign(dz || h.vz || h.z - h.pz || 1) * Math.sqrt(r * r - (h.x - e.x) ** 2);
  }
}
export const burstLift = share => share > 0 && share < 1 ? 2.1 * Math.sin(Math.PI * share) : 0;

const faceX = (side, e) => (side < 0 ? FIELD.west : FIELD.east) - (e.part === 1 ? side * PUSH : 0);
const bodyX = (side, e) => faceX(side, e) + side * FIELD.deep;
const clampZ = z => Math.min(FIELD.z1 - 1.5, Math.max(FIELD.z0 + 1.5, z));
const alongWall = (dz, pace) => Math.max(-pace, Math.min(pace, dz));
/** Her own notes on her body: the wall she swims in (-1 west, 1 east), whether she is out of it, her fixed landing. */
export const tideOf = e => e.tide ??= { side: -1, out: false, reach: 0, landZ: null, slid: false, gulps: 0 };

/** Her shadow along her wall, at his height, as fast as `pace` allows; in the wall she is the water, not out. */
function follow(run, e, side = tideOf(e).side) {
  const t = tideOf(e);
  e.fireWeak = false;
  if (t.out || e.y < FIELD.y - .5) {
    // Out on the floor she goes back into her wall, fast (half a second across the trench), the water sinking into the
    // sand under him: below the floor, nothing of her to strike or to stand in (height is real).
    t.out = false;
    delete e.hitParts;
    const dx = bodyX(side, e) - e.x, go = Math.sign(dx) * Math.min(Math.abs(dx), LEAD.back);
    // Return diagonally before the tell. On the wall, keep the usual pace.
    if (e.part === 2 && e.move === 'gulp') e.z += alongWall(clampZ(run.hero.z) - e.z, .30);
    Object.assign(e, { x: e.x + go, y: Math.abs(dx) > LEAD.back ? FIELD.y - 4 : FIELD.y, fx: -side, fz: 0 });
    return;
  }
  // Her shadow rises at the announced bite, not at a sidestepping hero.
  const dz = t.snapSide && e.move === 'snap' && e.state === 'tell' ? 0 : alongWall(clampZ(run.hero.z) - e.z, LEAD.pace);
  Object.assign(e, { x: bodyX(side, e), z: e.z + dz, y: FIELD.y, fx: -side, fz: 0 });
}

/** Makes her known to the engine, once, when first wanted (here at the module's load the engine may not be ready:
 * the levels and the engine import each other). */
let known = false;
export function tideGuardian() {
  if (known) return;
  known = true;
  defineGuardian({
  name: 'tide', hp: 440, radius: 1.2, tall: 3, tire: 99, rest: 90, recover: 24, armor: 0, vulnerable: 1, leash: 99, shrug: 99, speed: 0,
  shift: CLOSE,
  parts: [
    { below: 1, moves: ['burst', 'snap', 'tail'], extra: 'rain' },
    { below: 2 / 3, enter: 'narrow', moves: ['wave', 'cross', 'snap', 'tail'] },
    { below: 1 / 3, enter: 'gape', moves: CYCLE }
  ],
  moves: {
    ...DARK_MOVES,
    cross: { far: 60, glint: 'violet', recover: 1, open: 150, paced: false,
      hits: [{ at: TIDE_HITS.cross, shape: { kind: 'line', length: 2 * HALF, width: 2.5, on: 'cross' } }] },
    wave: { far: 60, glint: 'violet', paced: false,
      hits: [{ at: TIDE_HITS.wave, shape: { kind: 'line', length: 40, width: HALF, low: true, on: 'wave' } }] },
    // The burst's warning crosses the whole trench (she may reach the far wall); where she stops is the reach.
    burst: { near: 8, far: 60, glint: 'violet', amount: 1, open: 90, paced: false, hits: [{ at: TIDE_HITS.burst, shape: { kind: 'line', length: FIELD.east - FIELD.west, width: 1.5, on: 'burst' } }] },
    // The snap opens her only when answered (a counter's stun); unanswered she is back in the wall.
    snap: { near: 0, far: 8, glint: 'white', hits: [{ at: TIDE_HITS.snap, shape: { kind: 'sector', r: 5, arc: 70, on: 'snap' } }] },
    tail: { near: 0, far: 60, glint: 'violet', amount: 1, weight: .5, hits: [{ at: TIDE_HITS.tail, shape: { kind: 'line', length: FIELD.east - FIELD.west, width: TAIL_HALF, low: true, on: 'tail' } }] }
  },
  /** No move fits: she swims along her wall after him. */
  walk(run, e) { follow(run, e); return true; },
  /** Her going during a move: the shadow, the lunge, the slide into the far wall; the snap's head out of the wall. */
  drive(run, e, move) {
    const t = tideOf(e), tick = e.stateTick, at = move.hits[0].at;
    if (e.move === 'gulp') {
      if (tick <= 90) drawIn(run.hero);
      return true;
    }
    if (e.move === 'cross') {
      const k = Math.max(0, Math.min(1, 1 + (tick - at) / LEAD.lunge));
      Object.assign(e, { x: faceX(t.side, e) - t.side * (2 * HALF - 1) * k, z: CENTER.z, y: FIELD.y });
      t.out = k > 0;
      // The moving water is not yet a solid head. The fixed line hits on +70.
      if (k > 0 && tick <= at) e.airy = true;
      if (tick > at) {
        delete e.airy;
        e.hitParts = crossBody(e);
        clearCross(run, e);
      }
      return true;
    }
    if (e.move === 'burst') {
      if (tick >= at - LEAD.lunge && tick <= at) {
        const share = (tick - (at - LEAD.lunge)) / LEAD.lunge;
        if (e.part === 2) {
          // The leap crosses him even in mid-jump. His blade still meets her at its true height.
          e.passHero = share < 1;
          e.lift = burstLift(share);
        }
        Object.assign(e, { x: faceX(t.side, e) - t.side * t.reach * share, z: t.landZ, y: FIELD.y });
        t.out = true;
        if (tick === at && t.reach >= LEAD.far) {
          // Her head reached the other wall: she slides into it and swims there now, nothing open.
          t.side = -t.side;
          Object.assign(e, { x: bodyX(t.side, e), fx: -t.side });
          Object.assign(t, { out: false, slid: true });
        }
      }
      return true;
    }
    if (e.move === 'snap') {
      const side = t.snapSide ?? t.side;
      // Her head comes out at him for the bite and stays there while she is open.
      if (tick < at - 16) follow(run, e, side);
      else if (!t.out) {
        // Her head comes out beside him, never into him: a hero against her wall has her head at his side.
        const x = faceX(side, e) - side * SNAP_ADVANCE, h = run.hero, room = e.radius + run.tuning.hero.radius + .2;
        const z = Math.abs(h.x - x) < room && Math.abs(h.z - e.z) < room ? h.z + (Math.sign(e.z - h.z) || 1) * room : e.z;
        Object.assign(e, { x, z, y: FIELD.y });
        t.out = true;
      }
      return true;
    }
    follow(run, e);
    return true;
  },
  /** Where her hits land: the burst from her wall's face across the trench; the snap at the face; the tail from the other wall. */
  mark(run, e, shape) {
    const t = tideOf(e), dir = -t.side;
    if (shape.on === 'inhale') return { x: MOUTH.x, z: MOUTH.z + INHALE.start, y: FIELD.y, fx: 0, fz: -1 };
    if (shape.on === 'mouth') {
      t.gulps++; // Count only the jaw, even when the Dawn stops the bite.
      Object.assign(e, MOUTH, { hitParts: [] });
      t.out = true;
      return MOUTH;
    }
    if (shape.on === 'coil' || shape.on === 'rain') {
      const { x, z } = shape.on === 'coil' ? CENTER : e.aim;
      return { x, z, y: FIELD.y, fx: 0, fz: 1 };
    }
    if (shape.on === 'wave') return { x: CENTER.x, z: FIELD.z0, y: FIELD.y, fx: 0, fz: 1 };
    if (shape.on === 'cross') {
      e.hitParts = []; // The crossing opens only after the impact, including for a ball already in flight.
      return { x: faceX(t.side, e), z: CENTER.z, y: FIELD.y, fx: dir, fz: 0 };
    }
    if (shape.on === 'burst') {
      const width = FIELD.east - FIELD.west, half = width / 2;
      const d = Math.abs(run.hero.x - faceX(t.side, e)), slideAt = LEAD.far - LEAD.past;
      // Taper the extra reach to zero at the original slide boundary, even as she tires.
      const share = Math.max(0, Math.min(1, (slideAt - d) / (slideAt - half)));
      const extra = e.part === 2 ? (t.gulps >= 8 ? 2 : 5.5) * share : 0;
      Object.assign(t, { landZ: e.z, reach: Math.min(width, d + LEAD.past + extra) });
    }
    if (shape.on === 'tail') return { x: faceX(-t.side, e), length: e.part === 1 ? 2 * HALF : shape.length, z: clampZ(run.hero.z), y: FIELD.y, fx: -dir, fz: 0 };
    // In II only a finished crossing can lead to a snap. begin already replaced
    // last and saved the head in from. The next crossing keeps its own wall.
    if (shape.on === 'snap' && e.part === 1 && t.out) {
      const side = t.snapSide = Math.sign(e.from.x - CENTER.x) || t.side;
      delete e.hitParts;
      Object.assign(e, { fx: -side, fz: 0 });
      return { x: faceX(side, e), z: e.z, y: FIELD.y, fx: -side, fz: 0 };
    }
    return { x: faceX(t.side, e), z: e.z, y: FIELD.y, fx: dir, fz: 0 };
  },
  /** Her first try's lesson: her first three moves in the order that teaches them (`e.lesson`, set by the fight). */
  pick(run, e) {
    if (!e.part) return e.lesson && e.moves < LESSON.moves.length ? LESSON.moves[e.moves] : null;
    if (e.part === 2) {
      if (e.last === 'burst' && tideOf(e).openBurst) return 'wave';
      if (e.last === 'wave') return 'coil';
      if (e.last === 'rain' && run.lit.length >= 2) return 'tail';
      if (e.last === 'tail') return 'gulp';
      return CYCLE[(CYCLE.indexOf(e.last) + 1) % CYCLE.length];
    }
    // Always offer a crossing after the wave, even to a player who stays on a deck.
    if (e.last === 'wave') return 'cross';
    if (e.last !== 'cross') return 'wave';
    return Math.hypot(e.x - run.hero.x, e.z - run.hero.z) <= 6 ? 'snap' : 'tail';
  },
  // The opening begins in the foes phase, before the hero lands a blow on the same tick.
  opening(run, e, move) {
    e.fireWeak = e.move === 'burst' && tideOf(e).out;
    if (e.part === 2 && e.move === 'burst') tideOf(e).openBurst = e.fireWeak;
    return move.open;
  },
  /** In the wall she is the water: nothing reaches her. */
  immune(run, e, hit) {
    if (!tideOf(e).out) return true;
    if (e.move === 'gulp' && e.state !== 'stun' && e.state !== 'open') return hit.source !== 'dawn';
    return e.move === 'cross' && !['open', 'stun'].includes(e.state);
  },
  });
}

/** Each tick after the engine (the shore's script): a burst that ended in the far wall opens nothing, her rest is short. */
export function tideAfter(run, e) {
  const t = tideOf(e);
  // Keep her cheek turned until the return under the sand has finished.
  if (t.snapSide && (e.part !== 1 || e.state === 'shift' ||
      (e.move !== 'snap' && !t.out && e.y === FIELD.y))) delete t.snapSide;
  if (e.part === 2 && e.state === 'tell' && e.stateTick === 0 && (e.move === 'burst' || e.move === 'tail')) {
    for (const m of run.marks) if (m.enemyId === e.id && m.cast === e.cast) m.amount = 2;
  }
  // Where a careful player stands to lead her (the lab's bots read it): the trench's middle, at his own height.
  e.stand = e.part ? { ...CENTER } : { x: (FIELD.west + FIELD.east) / 2, z: clampZ(run.hero.z) };
  // Between moves her shadow stalks him a while first: no move begins until it has (guardian.js `calm`).
  if (e.state === 'move' && t.stalked !== e.moves) {
    t.stalked = e.moves;
    e.calm = Math.max(e.calm ?? 0, run.tick + (e.lesson && e.moves < LESSON.moves.length ? LESSON.stalk : LEAD.stalk));
  }
  // Even when tired, time the next stalk from her actual recovery if she never came out.
  if (e.state === 'open' && !t.out) Object.assign(e, { state: 'recover', stateTick: 0, stateTicks: 24 });
  // After a gulp the next burst starts in the wall, never in the mouth's old position.
  // Reserve the stalk before the engine can chain straight from recovery to a new tell.
  if (e.part === 2 && ['recover', 'stun', 'open'].includes(e.state)) {
    const stalk = e.move === 'burst' && e.state === 'open' && t.out ? RETURN_BEFORE_WAVE : LEAD.stalk;
    e.calm = Math.max(e.calm ?? 0, run.tick + e.stateTicks - e.stateTick + stalk);
    if (e.move === 'gulp' && e.state !== 'recover') delete e.hitParts;
  }
  if (e.state !== 'open' || !t.out) e.fireWeak = false;
}
