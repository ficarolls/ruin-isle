// Where foes stand on the isle: on the floor under them, at its height. Of their own will they never step off an edge;
// a blow throws them over one, and then they fall, keep the cause of the throw, and land hurt or are gone.
import { harm } from './harm.js';
import { floor } from './levels/ground.js';
import { levelOf } from './levels/index.js';
import { release } from './enemies.js';
import { TALL } from './space.js';

/** Metres a second squared, the hero's own gravity. */
const GRAVITY = 22.5;
/** A fall shorter than this does nothing; one this much longer takes all a foe has. */
const SAFE = 3, DEADLY = 9;
/** Below its floor by this much a falling foe is lost to the void or the sea. */
const LOST = 24;

const over = (run, e) => {
  if (levelOf(run).hole(e.x, e.z, run)) return null;
  return floor(run, e.x, e.z, e.y);
};

/**
 * Before the foes move: a foe that stands over an edge now was thrown there (its own steps never go over), so it
 * falls. A falling foe keeps falling. Each gets its height the first time.
 */
export function fallFoes(run, events) {
  for (const e of run.enemies) {
    // `aloft`: its own way keeps its height (the cave's ringer flies, its digger goes under the ground).
    if (e.guardian || e.aloft || ['dead', 'dying'].includes(e.state)) continue;
    e.y ??= over(run, e)?.y ?? levelOf(run).height(e.x, e.z);
    e.tall ??= run.tuning[e.type]?.tall ?? TALL;
    if (e.falling) {
      fall(run, e, events);
      continue;
    }
    const under = over(run, e);
    if (under && under.y >= e.y - .5) {
      // e.on: the support it stands on, so the carry phase moves it with a lift.
      Object.assign(e, { y: under.y, on: under.id });
      continue;
    }
    e.on = null;
    release(run, e);
    Object.assign(e, { falling: { from: e.y, vy: 0 }, state: 'fall', stateTick: 0, stateTicks: 0, request: null });
    events.push({ type: 'foeFall', id: e.id, enemyType: e.type, x: e.x, z: e.z });
  }
}

function fall(run, e, events) {
  const f = e.falling;
  f.vy -= GRAVITY / 60;
  const next = e.y + f.vy / 60, under = over(run, { x: e.x, z: e.z, y: e.y });
  if (under && next <= under.y) {
    // Landings are swept: nobody passes through a floor.
    Object.assign(e, { y: under.y, on: under.id });
    e.falling = null;
    const height = f.from - e.y;
    Object.assign(e, { state: 'flinch', stateTick: 0, stateTicks: 20 });
    events.push({ type: 'foeLand', id: e.id, x: e.x, z: e.z, height });
    if (height > SAFE) {
      const share = Math.min(1, (height - SAFE) / (DEADLY - SAFE));
      harm(run, e, { amount: Math.max(1, e.maxHp * share), way: 'fall', source: e.cause?.source ?? null, x: e.x, z: e.z }, events);
    }
    return;
  }
  e.y = next;
  // Into the sea, or far below where it fell from: it is gone.
  if (!under && (e.y < (levelOf(run).sea ?? 0) - 1 || f.from - e.y > LOST)) {
    e.falling = null;
    if (!under) events.push({ type: 'fell', id: e.id, x: e.x, z: e.z, water: true });
    harm(run, e, { amount: e.hp, way: 'fall', source: e.cause?.source ?? null, x: e.x, z: e.z }, events);
  }
}

/** After the foes moved: a step of their own that would leave the floor is taken back. Steps up to .5 m are walked. */
export function keepFoesOn(run) {
  for (const e of run.enemies) {
    if (e.guardian || e.aloft || e.falling || e.y === undefined || ['dead', 'dying'].includes(e.state)) continue;
    const under = over(run, e);
    if (under && under.y >= e.y - .5) {
      Object.assign(e, { y: under.y, on: under.id });
      continue;
    }
    Object.assign(e, { x: e.px, z: e.pz });
    e.edged = run.tick;
  }
}
