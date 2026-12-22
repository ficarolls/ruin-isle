// The shore after the night: Tavi wakes in the foam with the Keeper's cloak and the broken sword, gets up, takes the
// cloak and puts it on (far too long for him), and the eye rises over the sea until the dark temple shows above the
// cliff: "I'll bring you back." Then the title. Hope and loss, no hurry.
// A shot is a function of the scene's own time, so a skip or a slow device never changes what is seen.
// The scene tells the hero's view what to show through run.story: `pose` (the clip held at a share), `cape` (his own
// cape hidden while he wears this cloak) and `sword` ('broken': the fragment in his hand); release() gives them back.
import * as THREE from 'three';
import { clamp } from '../../../geometry.js';
import { height } from './land.js';

const COLUMNS = 9, ROWS = 11;
// Where he wakes: on the wet sand above the foam, facing the land. The cloak lies a step away, toward the sea.
const WAKE = { x: -11.35, z: 107.95 };
const CLOAK = { x: -12.45, z: 108.55 };
// The menu's picture: out over the sea, the hero small in the cove, the path up the cliff, the far temple above it.
const REST = { at: new THREE.Vector3(-14, 10.5, 131), to: new THREE.Vector3(-14, 5, 80), lens: 38 };
// The beats, in seconds: the water clears, he lies still; he gets up; he takes the cloak; it goes on; the eye rises.
const B = { up: 4.4, stood: 6.9, take: 7.4, lift: 8.3, wear: 8.8, worn: 10.0, rise: 10.6, line: 13.3, long: 17.2 };
export const SHORE_LONG = B.long;                // seconds; reduced motion keeps the same beats
const ease = t => t * t * (3 - 2 * t);
const part = (t, a, b) => ease(clamp((t - a) / (b - a), 0, 1));
const LONG = 1.7, TOP = .34, HEM = .95;        // the cloak: metres from shoulder to hem, its width at the top and the hem

export function makeShore({ toon }) {
  const n = COLUMNS * ROWS, at = new Float32Array(n * 3), uv = new Float32Array(n * 2), index = [];
  for (let j = 0; j < ROWS; j++) for (let i = 0; i < COLUMNS; i++) {
    const k = j * COLUMNS + i;
    uv[k * 2] = i / (COLUMNS - 1);
    uv[k * 2 + 1] = j / (ROWS - 1);
    if (i && j) index.push(k - COLUMNS - 1, k - 1, k - COLUMNS, k - COLUMNS, k - 1, k);
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.BufferAttribute(at, 3).setUsage(THREE.DynamicDrawUsage));
  geometry.setAttribute('normal', new THREE.BufferAttribute(new Float32Array(n * 3), 3).setUsage(THREE.DynamicDrawUsage));
  geometry.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  geometry.setIndex(index);
  const cloak = new THREE.Mesh(geometry, toon({ key: 'shore-cloak', color: 0x9e3524, side: THREE.DoubleSide }));
  cloak.frustumCulled = false;
  cloak.castShadow = cloak.receiveShadow = true;
  cloak.visible = false;
  const group = new THREE.Group();
  group.add(cloak);
  const sand = Math.max(.05, height(CLOAK.x, CLOAK.z)), ground = Math.max(.05, height(WAKE.x, WAKE.z));
  const hand = new THREE.Vector3(), side = new THREE.Vector3(), back = new THREE.Vector3(), eye = new THREE.Vector3(), look = new THREE.Vector3();

  // Four authored shapes blended by the scene: lying in the foam, hanging from a hand, thrown up over the head, worn.
  function pose(t, time, h) {
    const lift = part(t, B.take, B.lift), wear = part(t, B.lift, B.worn), toss = Math.sin(Math.PI * clamp((t - B.lift) / (B.worn - B.lift), 0, 1));
    // His frame: forward is where he faces, side his right, the shoulders at his height.
    const fx = h.fx, fz = h.fz, y = h.y ?? ground;
    side.set(-fz, 0, fx);
    back.set(-fx, 0, -fz);
    for (let j = 0; j < ROWS; j++) for (let i = 0; i < COLUMNS; i++) {
      const k = (j * COLUMNS + i) * 3, u = i / (COLUMNS - 1) - .5, v = j / (ROWS - 1);
      // Lying: a loose fold that the foam lifts and lets go, a corner turned under.
      const wave = Math.sin(time * 1.7 - v * 3.1 + u * 1.3) * .045 + Math.sin(time * 2.9 + u * 5) * .015;
      const fold = Math.max(0, Math.sin(u * 7.5 + v * 2.2)) * .07 + Math.max(0, Math.sin(v * 6.3 - u * 1.4 + 1)) * .05;
      let x = CLOAK.x + u * 1.0 + Math.sin(v * 3) * .08 - fold * .3, py = sand + .02 + fold + wave, z = CLOAK.z + (v - .5) * 1.2 + u * u * .12;
      // Hanging from his hand, falling straight with a slow swing; long, it gathers on the sand.
      const hy = Math.max(sand + .02, hand.y - v * LONG), pool = Math.max(0, v * LONG - hand.y + sand) * .5;
      // Gathered in the fist at the top, it opens into folds below.
      const gather = .25 + .75 * Math.min(1, v * 2.2), folds = Math.sin((u + .5) * Math.PI * 4 + v * 1.5) * .06 * v;
      const hx = hand.x + side.x * u * .9 * gather + back.x * (pool + folds) + Math.sin(time * 2 + v * 2) * .03 * v;
      const hz = hand.z + side.z * u * .9 * gather + back.z * (pool + folds);
      x += (hx - x) * lift; py += (hy - py) * lift; z += (hz - z) * lift;
      if (wear > 0) {
        // Worn: from the shoulders down his back, wider to the hem; what is longer than he is tall trails behind him.
        const shoulder = y + 1.0, drop = v * LONG, hang = Math.min(drop, shoulder - y - .03), trail = drop - hang;
        const width = TOP + (HEM - TOP) * Math.min(1, v * 1.6) + trail * .3;
        const sway = Math.sin(time * 1.3 + v * 2.4) * .05 * v + Math.sin(time * 2.3 + u * 4) * .012;
        // Heavy cloth in four broad pleats; at the top its edges come forward over the shoulders.
        const pleat = Math.sin((u + .5) * Math.PI * 4) * .045 * Math.min(1, v * 3);
        const wrap = Math.max(0, 1 - v * 7) * u * u * .9;
        const off = .12 + Math.min(.14, v * .25) + trail * .95 + sway + pleat - wrap;
        const wy = Math.max(y + .025 + Math.max(0, pleat) * .5, shoulder - hang);
        // The middle of the top folds down over the neck a little.
        const curl = (1 - Math.min(1, v * 4)) * (.25 - u * u) * .12;
        const wx = h.x + side.x * u * width + back.x * off, wz = h.z + side.z * u * width + back.z * off;
        // On the way it is swung round onto his shoulders.
        const up = toss * .22 * (1 - v);
        x += (wx - x) * wear; py += (wy - curl + up - py) * wear; z += (wz - z) * wear;
      }
      at[k] = x; at[k + 1] = py; at[k + 2] = z;
    }
    geometry.attributes.position.needsUpdate = true;
    geometry.computeVertexNormals();
  }

  /** The way to a point, as an order: straight on, slowing over its last half metre; null once there. */
  function toward(h, x, z, stop = .05) {
    const gx = x - h.x, gz = z - h.z, far = Math.hypot(gx, gz);
    if (far <= stop) return null;
    const pace = Math.min(1, .25 + far);
    return { x: gx / far * pace, z: gz / far * pace };
  }

  return {
    group, long: SHORE_LONG, beats: B,
    reset() { cloak.visible = false; },
    /** The player takes Tavi: his own cape and sword come back, the scene's cloak goes. */
    release(run) {
      cloak.visible = false;
      if (!run?.story) return;
      delete run.story.pose; delete run.story.cape; delete run.story.sword;
    },
    /** How much of the picture shows: the dawn comes slowly out of the dark water; reduced motion dips at each cut. */
    shows(t, calm) {
      const dawn = clamp((t - .5) / 1.8, 0, 1);
      if (!calm) return dawn;
      const dip = c => clamp(Math.abs(t - c) / .3 - .2, 0, 1);
      return Math.min(dawn, dip(B.up), dip(B.wear), dip(B.rise));
    },
    /**
     * One step of the scene at time t (seconds). Writes the shot into rig.shot and the pose into run.story, and gives
     * the order the hero walks by, or null. `time` is the picture's clock for the foam and the cloth.
     * Reduced motion (calm) keeps the beats and drops the movement: each beat is held still.
     */
    frame(t, time, run, rig, calm) {
      const h = run.hero, s = rig.shot, story = run.story, tall = rig.camera.aspect < 1;
      // calm: a still between cuts. The dips in shows() hide the jumps.
      const k = calm ? (t < B.up ? 0 : t < B.wear ? B.stood : t < B.rise ? B.worn : B.long) : t;
      const y = h.y ?? ground;
      story.sword = 'broken';
      story.cape = false;
      if (k < B.stood) story.pose = { clip: 'GetUp', at: part(k, B.up, B.stood) };
      else delete story.pose;
      hand.set(h.x + h.fx * .32 - h.fz * .18, y + .95, h.z + h.fz * .32 + h.fx * .18);
      cloak.visible = true;
      pose(k, calm ? 0 : time, h);
      s.free = true;
      s.on = 1;
      let order = null;
      // Where he is led: down to the foam in the dark, turned to the land; to the cloak; back to face the land.
      if (t < B.up) order = toward(h, WAKE.x, WAKE.z) ?? (h.fz > -.98 ? { x: 0, z: -.1 } : null);
      else if (t >= B.stood && t < B.take) order = toward(h, CLOAK.x - .35, CLOAK.z - .55, .08);
      else if (t >= B.lift && t < B.lift + .35) order = { x: 0, z: -.1 };
      if (k < B.stood) {
        // Low beside him on the sand, the sea behind: a slow push in while he lies; he rises into the frame.
        const rise = part(k, B.up, B.stood), push = part(k, 0, B.up);
        // A tall screen stands farther back and higher: all of him in its narrow width.
        const away = tall ? 2.1 : 1;
        eye.set(WAKE.x + 2.3 * away - push * .35, ground + .45 * away + rise * .45, WAKE.z + .9 * away - push * .15);
        look.set(WAKE.x - .1, ground + .2 + rise * .75, WAKE.z - .1);
        s.lens = tall ? 52 : 36;
      } else if (k < B.wear) {
        // From the sea's side, low: he comes to the cloak and lifts it.
        const g = part(k, B.stood, B.wear);
        eye.set(CLOAK.x - 1.9 + g * .25, sand + .7 + g * .3, CLOAK.z + 1.3);
        look.set(h.x, y + .55 + g * .35, h.z);
        s.lens = tall ? 54 : 38;
      } else {
        // Behind him: the cloak goes on, too long, its hem on the sand. Then the eye draws back and up over the sea
        // until the dark temple stands above the cliff, and comes to rest on the menu's picture.
        const pull = 1 - (1 - clamp((k - B.rise) / (B.long - B.rise), 0, 1)) ** 2.4;   // up fast, settling slowly
        eye.set(h.x + .9, y + 1.25, h.z + 2.3);
        look.set(h.x - .25, y + 1.0, h.z - 3);
        const rest = REST.to.clone();
        if (tall) rest.y -= 8;
        eye.lerp(REST.at, pull);
        look.lerp(rest, pull);
        const from = tall ? 56 : 40;
        s.lens = from + ((tall ? 60 : REST.lens) - from) * pull;
      }
      s.at.copy(eye);
      s.to.copy(look);
      return order;
    }
  };
}
