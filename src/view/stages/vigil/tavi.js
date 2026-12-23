// Tavi in the vigil: the same boy as on the meadow (public/hero.glb), drawn from run.story.pupil. He carries a small
// bronze lantern that lights him and the stone round him, wears no red until the Keeper gives him the cloak, and holds
// no sword until the Keeper puts the fragment into his hand.
import * as THREE from 'three';
import { makeHero } from '../../hero.js';
import { clamp, smoothstep } from '../../../geometry.js';
import { SACRIFICE } from '../../../levels/vigil/pupil.js';

const LANTERN_GOLD = [1.7, 1.05, .42];

/** The lantern: a bronze cage of four posts, a cap and a ring, a warm core behind thin glass. Two draws. */
function makeLantern(toon) {
  const bronze = toon({ key: 'tavi-lantern', color: 0x8a5a2e });
  const parts = [];
  const cap = new THREE.ConeGeometry(.075, .07, 8).translate(0, .155, 0), base = new THREE.CylinderGeometry(.07, .075, .025, 8).translate(0, .015, 0);
  const ring = new THREE.TorusGeometry(.035, .008, 6, 12).rotateX(Math.PI / 2).translate(0, .21, 0);
  parts.push(cap, base, ring);
  for (let i = 0; i < 4; i++) {
    const a = i * Math.PI / 2 + Math.PI / 4;
    parts.push(new THREE.CylinderGeometry(.007, .007, .1, 4).translate(Math.cos(a) * .058, .07, Math.sin(a) * .058));
  }
  const cage = new THREE.Mesh(mergeAll(parts), bronze);
  const core = new THREE.Mesh(new THREE.SphereGeometry(.042, 10, 8).translate(0, .07, 0),
    new THREE.MeshBasicMaterial({ color: new THREE.Color(...LANTERN_GOLD), toneMapped: false }));
  const lantern = new THREE.Group();
  lantern.add(cage, core);
  cage.castShadow = true;
  return { lantern, core };
}
function mergeAll(geometries) {
  const out = new THREE.BufferGeometry(), positions = [], normals = [], index = [];
  let base = 0;
  for (const g of geometries) {
    const n = g.index ? g : g;
    const p = n.attributes.position, nn = n.attributes.normal;
    for (let i = 0; i < p.count; i++) { positions.push(p.getX(i), p.getY(i), p.getZ(i)); normals.push(nn.getX(i), nn.getY(i), nn.getZ(i)); }
    if (n.index) for (let i = 0; i < n.index.count; i++) index.push(n.index.getX(i) + base);
    else for (let i = 0; i < p.count; i++) index.push(i + base);
    base += p.count;
  }
  out.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  out.setAttribute('normal', new THREE.Float32BufferAttribute(normals, 3));
  out.setIndex(index);
  return out;
}

/**
 * The cloak the Keeper gives him: public/cloak.glb (tools/cloak.py), its rest points in the collar frame (+Y up, its back
 * toward +Z), set each picture on a wearer. Between two wearers it blends: the Keeper lays it round the boy.
 */
function makeCloth(toon, file) {
  let found = null;
  file.scene.updateMatrixWorld(true);
  file.scene.traverse(o => { if (o.isMesh && !found) found = o; });
  const geometry = new THREE.BufferGeometry(), plainOf = (a, n) => {
    const out = new Float32Array(a.count * n);
    for (let i = 0; i < a.count; i++) for (let c = 0; c < n; c++) out[i * n + c] = a.getComponent(i, c);
    return new THREE.BufferAttribute(out, n);
  };
  geometry.setAttribute('position', plainOf(found.geometry.attributes.position, 3));
  geometry.setAttribute('uv', plainOf(found.geometry.attributes.uv, 2));
  geometry.setIndex(found.geometry.index.clone());
  geometry.applyMatrix4(found.matrixWorld);
  geometry.computeVertexNormals();
  geometry.computeBoundingBox();
  const rest = geometry.attributes.position.array.slice(), top = geometry.boundingBox.max.y, count = rest.length / 3;
  geometry.attributes.position.setUsage(THREE.DynamicDrawUsage);
  const mesh = new THREE.Mesh(geometry, toon({ key: 'tavi-cloak', map: found.material.map, side: THREE.DoubleSide }));
  mesh.frustumCulled = false;
  mesh.castShadow = mesh.receiveShadow = true;
  mesh.visible = false;
  const at = geometry.attributes.position.array;
  /** One wearer: where his collar is, which way he looks, how wide and how high the cloak sits on him. */
  function place(k, w, out) {
    const X = rest[k * 3], Y = rest[k * 3 + 1] - top, Z = rest[k * 3 + 2];
    const rx = -w.fz, rz = w.fx, bx = -w.fx, bz = -w.fz;
    let y = w.y + w.shoulder + Y * w.long, back = -.02 + Z * w.deep, wide = w.wide;
    const under = w.y + .025 - y;
    if (under > 0 && !w.blow) { y = w.y + .025; back += under * .95; }
    if (w.blow) {
      // Falling, the cloth blows up past him and spreads out beside him, its hem fluttering.
      const v = -Y / 1.6, flutter = Math.sin(w.time * 9 + X * 6 + v * 4) * .08 * v;
      y += (w.y + w.shoulder - Y * .8 + flutter - y) * w.blow;
      back += (Z * w.deep * .4 + v * .35 - back) * w.blow;
      wide *= 1 + .9 * w.blow * Math.min(1, v * 1.6);
    }
    out.x = w.x + rx * X * wide + bx * back; out.y = y; out.z = w.z + rz * X * wide + bz * back;
  }
  const a = {}, b = {};
  return {
    mesh,
    /** Worn by `from`, then by `to` as k goes 0 to 1; `lift` raises it as it passes from one to the other. */
    wear(from, to, k, lift = 0) {
      for (let i = 0; i < count; i++) {
        place(i, from, a);
        if (k > 0) {
          place(i, to, b);
          a.x += (b.x - a.x) * k; a.y += (b.y - a.y) * k + lift * (1 - (rest[i * 3 + 1] - top) / -1.6) * .3; a.z += (b.z - a.z) * k;
        }
        at[i * 3] = a.x; at[i * 3 + 1] = a.y; at[i * 3 + 2] = a.z;
      }
      geometry.attributes.position.needsUpdate = true;
      geometry.computeVertexNormals();
    }
  };
}

export async function makeTavi(kit, { hero: file, cloak: cloakFile }, ground, breathe) {
  const hero = await makeHero(file, kit.parts.h_blade, ground, breathe, kit.effects);
  const group = new THREE.Group();
  group.add(hero.group, hero.world);
  const { lantern, core } = makeLantern(kit.toon);
  const hand = hero.bones.mixamorigLeftHand;
  // In his left fist, hanging below it.
  // It hangs from his left fist and keeps upright, as a lantern does: placed at the hand each picture.
  group.add(lantern);
  const fist = new THREE.Vector3();
  const cloth = makeCloth(kit.toon, cloakFile);
  group.add(cloth.mesh);

  // The look the hero view takes from a scene: no red, no sword, a lantern; later the cloak and the fragment.
  const look = { pose: null, cape: false, mantle: 'plain', sword: 'none' };
  hero.dress(look);
  // What hero.update reads of a run, for a boy who is no player.
  const body = { x: 0, y: 0, z: 0, px: 0, py: 0, pz: 0, fx: 0, fz: -1, vx: 0, vy: 0, vz: 0, air: 0, state: 'move', stateTick: 0,
    haste: 0, roll: false, immune: 0, floored: 0, strikeIndex: 0, strikePhase: 'windup', dashCooldown: 0, move: null, leap: false };
  const story = {}, boy = { level: 'meadow', stepName: 'grass', tick: 0, hero: body, story, cards: [], tuning: null, enemies: [] };
  const scene = { clip: null, moment: 0 }, light = new THREE.Vector3(), fireWas = new THREE.Vector4();
  const keeperWears = { x: 0, y: 0, z: 0, fx: 0, fz: -1, shoulder: 1.6, wide: 1, deep: 1, long: 1 };
  const tavi = { x: 0, y: 0, z: 0, fx: 0, fz: -1, shoulder: 1.21, wide: .86, deep: .85, long: 1, blow: 0, time: 0 };
  let last = null, woreAt = -1;

  function poseOf(p, t, clock) {
    switch (p.pose) {
      case 'hide': return set('GetUp', .56);
      case 'duck': return set('GetUp', .42 + .05 * Math.sin(clock * 9));
      case 'point': return set('Strike1', .5);
      case 'cheer': return set('Cheer', (clock * 1.1) % 1);
      case 'fall': return set('Down', clamp(t / 50, 0, .55));
      default: return null;
    }
  }
  function set(clip, moment) { scene.clip = clip; scene.moment = moment; return scene; }

  return {
    group,
    /** Where the lantern burns, for the stage's lamps: x, y, z and its reach (0 when he carries none). */
    lamp: new THREE.Vector4(),
    reset() { last = null; cloth.mesh.visible = false; },
    update(run, frame, keeper) {
      const p = run.story.pupil;
      group.visible = !!p && run.level === 'vigil';
      if (!group.visible) { this.lamp.set(0, -999, 0, 0); return; }
      boy.tuning = run.tuning;
      boy.tick = run.tick;
      // His step from the last picture says how fast he runs.
      const dt = frame.dt > 0 ? frame.dt : 0;
      if (last && dt > 0) {
        body.vx = (p.x - last.x) / Math.max(dt, 1 / 120); body.vz = (p.z - last.z) / Math.max(dt, 1 / 120);
        if (Math.hypot(body.vx, body.vz) > 9) body.vx = body.vz = 0;      // a jump of the story, not a run
      } else if (!last) body.vx = body.vz = 0;
      last ??= {};
      last.x = p.x; last.z = p.z;
      Object.assign(body, { x: p.x, z: p.z, y: p.y, px: p.x, pz: p.z, py: p.y, fx: p.fx, fz: p.fz });
      look.sword = p.shard ? 'broken' : 'none';
      const t = run.tick - p.since;
      // The fire light is the Keeper's (and in the sacrifice the King's): the boy's view must not change it.
      fireWas.copy(kit.shared.uFire.value);
      hero.update(boy, p.x, p.y, p.z, frame.dt, frame.real, 1, poseOf(p, t, frame.time));
      kit.shared.uFire.value.copy(fireWas);
      if (hand) { hand.getWorldPosition(fist); lantern.position.set(fist.x, fist.y - .2, fist.z); lantern.rotation.y = Math.atan2(p.fx, p.fz); }
      // The lantern lights him and the stone round him; it goes down with him into the clouds.
      core.getWorldPosition(light);
      const flicker = .9 + .1 * Math.sin(frame.time * 8.3) * Math.sin(frame.time * 3.7);
      // In the sacrifice every fire is out, his lantern too: only the King's ribs burn.
      const lit = run.stepName === 'fall' ? 0 : 1;
      core.visible = !!lit;
      this.lamp.set(light.x, light.y, light.z, 4.2 * flicker * lit);
      // The cloak: on the Keeper's shoulders until he lays it round the boy, then the boy's, far too long for him.
      const s = run.story.sacrifice, st = run.stepTick;
      if (run.stepName === 'fall' && s && keeper) {
        const k = smoothstep(SACRIFICE.cloak, SACRIFICE.given, st);
        cloth.mesh.visible = k > 0;
        if (k > 0) {
          // On one knee his cloak lies folded on the stone, not hanging straight: shorter from his shoulders.
          Object.assign(keeperWears, { x: keeper.x, y: keeper.y, z: keeper.z, fx: Math.sin(keeper.yaw), fz: Math.cos(keeper.yaw), shoulder: keeper.shoulder ?? 1.62, long: (keeper.shoulder ?? 1.62) < 1.3 ? .7 : 1 });
          // Falling: the cloth sits at his chest as he lies back in the air, and blows up past him.
          const falling = p.pose === 'fall' ? smoothstep(SACRIFICE.push, SACRIFICE.push + 20, st) : 0;
          Object.assign(tavi, { x: p.x, y: p.y, z: p.z, fx: p.fx, fz: p.fz, blow: falling, time: frame.time, shoulder: 1.21 - .5 * falling });
          // The cloth moves only when the scene does: a still callback costs nothing.
          const key = st + falling * 1e4 + frame.time * (falling > 0 ? 1 : 0);
          if (key !== woreAt) { woreAt = key; cloth.wear(keeperWears, tavi, k, Math.sin(Math.PI * k)); }
        }
      } else cloth.mesh.visible = false;
    }
  };
}
