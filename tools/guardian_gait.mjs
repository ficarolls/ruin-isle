// Bake the guardian's travel table from the clips in public/guardian-body.glb (the rig and its clips live only there).
// The rules move the body by this table and the view plays the same clips, so planted feet stay planted.
//   node tools/guardian_gait.mjs           write src/levels/vigil/gait.js
//   node tools/guardian_gait.mjs --check   exit 1 when the file is not what the clips give
import { readFile, writeFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';

const OUT = new URL('../src/levels/vigil/gait.js', import.meta.url);
// Every clip gives its feet's contacts; the walks, turns, limps and the blows that carry him give their travel too.
// Held poses and the death (its topple is no travel of the rules).
const STILL = new Set(['Kneel', 'Stand', 'IdleBreath', 'DeathL', 'DeathR']);
const TRAVEL = /^(Walk|Turn|Limp|Smash$|Backhand$|Charge$)/;
// Where a carrying blow lands, in its clip's frames at 30 a second (tools/guardian_anim.py report): the rules carry the
// body to the blow's end by then.
const IMPACT = { Smash: 54, Backhand: 36, Charge: 86 };
const round = (v, d = 1000) => Math.round(v * d) / d || 0;

export async function loadBody(path = new URL('../public/guardian-body.glb', import.meta.url)) {
  // No fallback: public/guardian.glb holds only the still statues, so without the body file there is nothing to bake.
  const file = await readFile(path).catch(error => { throw new Error(`guardian_gait needs ${fileURLToPath(path)} (the rig and its clips): ${error.code ?? error.message}`); });
  const size = file.readUInt32LE(12);
  const json = JSON.parse(file.toString('utf8', 20, size + 20));
  delete json.images; delete json.textures; delete json.samplers;
  json.materials = json.materials?.map(({ name }) => ({ name }));
  let body = JSON.stringify(json);
  body += ' '.repeat((4 - Buffer.byteLength(body) % 4) % 4);
  const bytes = Buffer.concat([file.subarray(0, 20), Buffer.from(body), file.subarray(20 + size)]);
  bytes.writeUInt32LE(bytes.length, 8);
  bytes.writeUInt32LE(Buffer.byteLength(body), 12);
  return new GLTFLoader().setMeshoptDecoder(MeshoptDecoder).parseAsync(bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength), '');
}

// The pelvis surges within each step; the body's travel is its speed smoothed over a fifth of a second, so the
// rules never change speed by more than a little a tick. The difference stays in the clip, on top of the travel.
// A clip is smoothed together with the walk it joins (the start runs into the loop, a stop out of it).
const speeds = z => Array.from({ length: z.length - 1 }, (_, i) => z[i + 1] - z[i]);
function travel(z, before = [], after = [], w = 6) {
  const v = [...before, ...speeds(z), ...after], from = before.length, n = z.length - 1, smooth = [];
  for (let i = from; i < from + n; i++) {
    let sum = 0, weight = 0;
    for (let k = -2 * w; k <= 2 * w; k++) {
      const j = Math.min(v.length - 1, Math.max(0, i + k)), g = Math.exp(-k * k / (2 * w * w));
      sum += v[j] * g; weight += g;
    }
    smooth.push(sum / weight);
  }
  // Keep the clip's whole distance: what the smoothing gained or lost is spread evenly, not scaled.
  const spare = (z[n] - z[0] - smooth.reduce((a, b) => a + b, 0)) / n;
  const out = [0];
  for (const d of smooth) out.push(out.at(-1) + d + spare);
  return out.map(x => round(x));
}

export function bake(source) {
  const rig = source.scene.getObjectByName('guardian_rig'), bones = {};
  if (!rig) throw new Error('guardian_gait: no guardian_rig in the body file');
  rig.traverse(o => { if (o.isBone) bones[o.name.replace(/^mixamorig[:]?/, '')] = o; });
  const mixer = new THREE.AnimationMixer(rig), table = {};
  const world = name => bones[name].getWorldPosition(new THREE.Vector3());
  for (const clip of source.animations.filter(c => !STILL.has(c.name)).sort((a, b) => a.name.localeCompare(b.name))) {
    mixer.stopAllAction();
    const action = mixer.clipAction(clip).play(), ticks = Math.round(clip.duration * 60), rows = [];
    for (let t = 0; t <= ticks; t++) {
      action.time = Math.min(clip.duration, t / 60);
      mixer.update(0);
      source.scene.updateMatrixWorld(true);
      const forward = new THREE.Vector3(0, 0, 1).applyQuaternion(bones.Hips.getWorldQuaternion(new THREE.Quaternion()));
      rows.push({ hips: world('Hips'), yaw: Math.atan2(forward.x, forward.z), feet: ['LeftFoot', 'RightFoot'].map(world) });
    }
    // Travel is the pelvis's ground track along the facing; its sway to the sides stays in the clip.
    // A turn stands on its spot: its pelvis's shuffle stays in the clip.
    const turning = /^Turn/.test(clip.name);
    const z = rows.map(r => turning ? 0 : r.hips.z - rows[0].hips.z);
    // A turn's facing is the pelvis's, without its acting wobble: monotone, ending exactly on the turn.
    let yaw = rows.map(r => Math.atan2(Math.sin(r.yaw - rows[0].yaw), Math.cos(r.yaw - rows[0].yaw)));
    const total = yaw.at(-1);
    if (turning) {
      const sign = Math.sign(total) || 1, end = Math.round(Math.abs(total) / (Math.PI / 4)) * Math.PI / 4;
      let most = 0;
      yaw = yaw.map(v => (most = Math.max(most, v * sign)));
      yaw = yaw.map(v => round(sign * end * v / (most || 1), 1e4));
    } else yaw = null;
    // The floor is where the feet stand at the clip's start (every clip starts on its feet); a foot that sinks lower
    // in a blow is still on it.
    const floor = Math.min(...rows[0].feet.map(f => f.y));
    const contacts = [0, 1].map(i => {
      const spans = [];
      let from = null;
      rows.forEach((r, t) => {
        const before = rows[Math.max(0, t - 1)].feet[i], f = r.feet[i];
        const down = f.y < floor + .025 && Math.hypot(f.x - before.x, f.z - before.z) < .006;
        if (down && from == null) from = t;
        if (!down && from != null) { spans.push([from, t - 1]); from = null; }
      });
      if (from != null) spans.push([from, ticks]);
      // A foot that shivers for a tick or two on the floor is still planted.
      return spans.reduce((out, span) => {
        if (out.length && span[0] - out.at(-1)[1] <= 4) out.at(-1)[1] = span[1];
        else out.push(span);
        return out;
      }, []);
    });
    table[clip.name] = { ticks, ...(TRAVEL.test(clip.name) ? { z } : {}), ...(yaw ? { yaw } : {}), ...(IMPACT[clip.name] ? { impact: IMPACT[clip.name] * 2 } : {}), contacts };
  }
  // Smooth each walk clip's travel together with its neighbours in the walk.
  const raw = Object.fromEntries(Object.entries(table).map(([name, c]) => [name, c.z]));
  const loop = raw.WalkLoop && speeds(raw.WalkLoop), half = loop && loop.length / 2, pad = 24;
  for (const name of Object.keys(table)) {
    if (!raw[name]) continue;
    if (/^Turn/.test(name)) { table[name].z = raw[name].map(() => 0); continue; }
    if (IMPACT[name]) { table[name].z = raw[name].map(v => round(v)); continue; }
    if (/^Limp/.test(name)) {
      const own = speeds(raw[name]);
      // The limp lurches harder than the walk: its travel is smoothed over a third of a second.
      table[name].z = travel(raw[name], own.slice(-pad), own.slice(0, pad), 10);
      continue;
    }
    if (!loop) { table[name].z = travel(raw[name]); continue; }
    const before = name === 'WalkStart' ? [] : name === 'WalkStopR' ? loop.slice(half - pad, half) : loop.slice(-pad);
    const after = name === 'WalkStart' || /Loop|Look/.test(name) ? loop.slice(0, pad) : name === 'WalkStopR' ? [] : [];
    table[name].z = travel(raw[name], /Loop|Look/.test(name) ? loop.slice(-pad) : before, after);
  }
  // Until the clips carry their own, a stop from the loop's second plant is the first stop with the feet swapped.
  if (table.WalkStop && !table.WalkStopR) table.WalkStopR = { ...table.WalkStop, contacts: [...table.WalkStop.contacts].reverse(), mirror: 'WalkStop' };
  return table;
}

function write(table) {
  return `// Generated by tools/guardian_gait.mjs from the guardian's clips. Do not edit by hand.\n` +
    `// Per clip at 60 ticks a second: ticks, z (metres travelled along the facing since the start),\n` +
    `// yaw (radians turned, turns only), impact (the tick a carrying blow lands) and contacts ([first, last] ticks each\n` +
    `// foot is planted; 0 left, 1 right).\n` +
    `export const GAIT = ${JSON.stringify(table)};\n`;
}

if (process.argv[1] && fileURLToPath(import.meta.url) === resolve(process.argv[1])) {
  const text = write(bake(await loadBody()));
  if (process.argv.includes('--check')) {
    const now = await readFile(OUT, 'utf8').catch(() => '');
    // A Windows checkout may carry the file with CRLF line ends: the table, not the line ends, must match.
    if (now.replace(/\r\n/g, '\n') !== text) { console.error('src/levels/vigil/gait.js is not what the clips give: run node tools/guardian_gait.mjs'); process.exit(1); }
    console.log('gait table matches the clips');
  } else {
    await writeFile(OUT, text);
    const table = bake(await loadBody());
    for (const [name, c] of Object.entries(table)) console.log(name, c.ticks, 'ticks', c.z?.at(-1) ?? '-', 'm', c.yaw ? (c.yaw.at(-1) * 180 / Math.PI).toFixed(1) + '°' : '', JSON.stringify(c.contacts));
  }
}
