import { doors, wall } from '../isle/make.js';

// A break between the camp and the first wave. Both ends overlap the stone.
export const root = { id: 'summit-root', pose: { x: 0, z: 79, y: 0, yaw: 0 }, hl: 2.5, hw: 3.1, fixed: true };
const roots = [root];
const across = (name, z, half = 16) => wall(-half, half, z - .25, z + .25, { name, low: -2, high: 30 });
export const barriers = {
  door: across('door', 51.5), stone: across('stone', 39), leaf: across('leaf', 24),
  rubble: across('rubble', 20.75, 1.8)
};
const back = [across('seal', 96), across('seal', 51)];
const delay = { antler: 18, door: 18, latch: 60, listener: 20, watcher: 24, dorn: 30, pip: 30, mirel: 24, tide: 15 };
export function progress(run, name) {
  const start = run.story.assists?.[name]?.at;
  return start == null ? 0 : Math.min(1, (run.tick - start) / (delay[name] ?? 1));
}
export function boards(run) {
  if (run.stepName === 'camp' || run.stepName === 'wave1' && progress(run, 'antler') < 1) return [];
  return roots;
}
// A fall from a root returns to stone. Do not put the player behind a
// newly closed seal if the last step into a wave was made in the air.
export function backAt(run, hero) {
  if (run.stepName === 'wave1' && (hero.safe?.support === root.id || hero.safe?.z > 95)) {
    return { x: 0, z: hero.safe.z < root.pose.z ? 75 : 83, y: 0 };
  }
  if (run.stepName === 'wave2' && hero.safe?.z > 50) return { x: 0, z: 49, y: 0 };
}
export function bridgeWalls(run) {
  const { door, stone, leaf, rubble } = barriers;
  if (run.stepName === 'wave1') {
    const open = progress(run, 'door') === 1 || progress(run, 'latch') === 1;
    return open ? [back[0]] : [back[0], door];
  }
  const walls = [back[1]];
  if (progress(run, 'listener') < 1) walls.push(stone);
  if (progress(run, 'watcher') < 1) walls.push(leaf);
  if (progress(run, 'dorn') < 1) walls.push(rubble);
  return walls;
}

// One cue per act. Keep its origin and targets in the wave, so a late picture
// can catch up and a pause stops the helpers on the same tick as their blows.
export function aid(run, events, name, targets = []) {
  const s = run.story.assists;
  if (s[name]) return;
  s[name] = { at: run.tick, x: run.hero.x, z: run.hero.z,
    targets: targets.map(({ id, x, z }) => ({ id, x, z })) };
  events.push({ type: 'aid', name, x: run.hero.x, z: run.hero.z, y: run.hero.y });
}
export function arrive(run, events) {
  for (const name of ['pip', 'mirel', 'tide']) {
    const act = run.story.assists[name];
    if (!act || act.done || progress(run, name) < 1) continue;
    act.done = true;
    for (const target of act.targets) {
      const e = run.enemies.find(e => e.id === target.id);
      if (!e || e.hp <= 0) continue;
      target.x = e.x;
      target.z = e.z;
      doors.harm(run, e, { amount: e.hp, by: 'friend', source: name, way: 'blow', x: e.x, z: e.z }, events);
    }
  }
}
