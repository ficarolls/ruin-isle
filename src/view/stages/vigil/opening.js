// The prologue's opening, about 15 s before play (src/main.js plays it): the four pillars of light over the cloud sea,
// the temple face, down the bridge between the guardians, and the two small figures. The Keeper speaks over it
// (open1, open2, open3), then Tavi and he on the bridge (afraid, close). Any press ends it. Reduced motion holds one
// still frame per beat.
import { smoothstep } from '../../../geometry.js';
import { PILLARS } from '../../../levels/vigil/land.js';

// long: its five lines need about 17 s on screen (src/app/captions.js lasts), so the flight lasts as long.
export const OPENING = { pillars: 4.5, temple: 8.5, bridge: 11.5, long: 17.5 };
const mid = PILLARS.reduce((a, p) => ({ x: a.x + p.x / PILLARS.length, z: a.z + p.z / PILLARS.length }), { x: 0, z: 0 });
const lerp = (a, b, k) => a + (b - a) * k;

/**
 * Writes the opening's eye into rig.shot for time t (s); `hero` and `boy` stand on the bridge. `from` ({ at, to, lens })
 * is the first picture's eye (the loading poster's): the opening rises out of it to the pillars, without a cut.
 */
export function openingShot(t, rig, hero, boy, calm = false, from = null) {
  const shot = rig.shot, portrait = rig.camera.aspect < 1, O = OPENING;
  const beat = (a, b) => calm ? .5 : smoothstep(a, b, t);
  if (t < O.pillars) {
    // Up from the bridge and out over the cloud sea, turning to the four pillars of light.
    const k = beat(0, O.pillars), ax = mid.x - 30, ay = 46, az = mid.z + 96, tx = mid.x, ty = 150, tz = mid.z;
    if (from && !calm) {
      shot.at.set(lerp(from.at.x, ax, k), lerp(from.at.y, ay, k), lerp(from.at.z, az, k));
      shot.to.set(lerp(from.to.x, tx, k), lerp(from.to.y, ty, k), lerp(from.to.z, tz, k));
      shot.lens = lerp(from.lens, portrait ? 70 : 52, k);
    } else {
      shot.at.set(ax, ay, az);
      shot.to.set(tx, ty, tz);
      shot.lens = portrait ? 70 : 52;
    }
  } else if (t < O.temple) {
    const k = beat(O.pillars, O.temple);
    shot.at.set(lerp(6, 3, k), lerp(44, 28, k), lerp(-18, -4, k));
    shot.to.set(0, lerp(40, 26, k), -72);
    shot.lens = portrait ? 66 : 48;
  } else if (t < O.bridge) {
    const k = beat(O.temple, O.bridge);
    shot.at.set(lerp(1.5, .8, k), lerp(16, 5, k), lerp(hero.z - 34, hero.z - 12, k));
    shot.to.set(hero.x, lerp(4, 1.4, k), hero.z);
    shot.lens = portrait ? 62 : 46;
  } else {
    // The two of them, from in front and a little to the side: the boy looks up at his master.
    // A tall screen stands further back and straighter, so both of them fit its narrow width.
    const k = beat(O.bridge, O.long), mx = (hero.x + boy.x) / 2, mz = (hero.z + boy.z) / 2, far = portrait ? 1.75 : 1;
    shot.at.set(mx + lerp(2.6, 2.2, k) * (portrait ? .55 : 1), 1.6, mz - lerp(4.4, 3.8, k) * far);
    shot.to.set(mx, 1.35, mz);
    shot.lens = portrait ? 58 : 42;
  }
  shot.on = 1;
  shot.scripted = true;
}
