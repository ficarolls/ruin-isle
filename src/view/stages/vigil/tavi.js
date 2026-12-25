// Tavi in the vigil: the same boy as on the meadow (public/hero.glb), drawn from run.story.pupil. He carries a small
// bronze lantern that lights him and the stone round him, wears no red until the Keeper gives him the cloak, and holds
// no sword until the Keeper puts the fragment into his hand.
import * as THREE from 'three';
import { makeHero } from '../../hero.js';
import { bodyCapsules, makeDrape } from '../../cloth.js';
import { taviAct } from './sacrifice.js';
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
  const target = new Float32Array(rest.length), at = target;
  const drape = makeDrape(geometry, rest, top, geometry.boundingBox.min.y);
  /** One wearer: where his collar is, which way he looks, how wide and how high the cloak sits on him. */
  function place(k, w, out) {
    const X = rest[k * 3], Y = rest[k * 3 + 1] - top, Z = rest[k * 3 + 2];
    const rx = -w.fz, rz = w.fx, bx = -w.fx, bz = -w.fz;
    // A boy in a man's cloak: it hangs, it does not stand out in a bell; the hem gathers in toward his heels.
    const hang = THREE.MathUtils.smoothstep(-Y / 1.5, .4, 1);
    let y = w.y + w.shoulder + Y * w.long, back = -.02 + Z * w.deep * (1 - .3 * hang), wide = w.wide * (1 - .3 * hang);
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
    reset: () => drape.reset(),
    /**
     * Worn by `from`, then by `to` as k goes 0 to 1; `lift` raises it as it passes from one to the other. The shape so
     * found is the target; the cloth below the mantle hangs from it and stays out of the wearer (capsules).
     */
    wear(from, to, k, lift = 0, capsules = [], dt = 1 / 60, wind = null) {
      for (let i = 0; i < count; i++) {
        place(i, from, a);
        if (k > 0) {
          place(i, to, b);
          a.x += (b.x - a.x) * k; a.y += (b.y - a.y) * k + lift * (1 - (rest[i * 3 + 1] - top) / -1.6) * .3; a.z += (b.z - a.z) * k;
        }
        at[i * 3] = a.x; at[i * 3 + 1] = a.y; at[i * 3 + 2] = a.z;
      }
      drape.step(target, capsules, dt, wind);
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
  // His body under the cloak: capsules round his bones keep the cloth out of him.
  const under = bodyCapsules(hero.bones, .8), fallWind = new THREE.Vector3();
  // The lantern in his fist is under the cloak too.
  const lanternBall = { a: new THREE.Vector3(), b: new THREE.Vector3(), r: .1 };
  // So is the broken blade in his hand, hilt and pommel.
  const blade = { a: new THREE.Vector3(), b: new THREE.Vector3(), r: .075 }, bladeBox = new THREE.Box3();
  // For the lab's check that nothing comes through the cloak's back: the points that must stay under it, and his way.
  const facing = new THREE.Vector3(0, 0, 1);
  const underPoints = () => {
    const out = [];
    for (const side of ['Left', 'Right']) {
      const arm = hero.bones[`mixamorig${side}Arm`], fore = hero.bones[`mixamorig${side}ForeArm`], hand = hero.bones[`mixamorig${side}Hand`];
      if (!arm || !fore || !hand) continue;
      const a = arm.getWorldPosition(new THREE.Vector3()), b = fore.getWorldPosition(new THREE.Vector3()), c = hand.getWorldPosition(new THREE.Vector3());
      for (const k of [.5, 1]) out.push({ name: `${side} upper arm ${k}`, at: a.clone().lerp(b, k) });
      for (const k of [.33, .66, 1]) out.push({ name: `${side} forearm ${k}`, at: b.clone().lerp(c, k) });
    }
    if (blade.a.lengthSq()) out.push({ name: 'hilt end', at: blade.a.clone() }, { name: 'blade end', at: blade.b.clone() });
    out.push({ name: 'lantern', at: lantern.position.clone() });
    return out;
  };
  // Falling, the cloth is blown up past him: it has no back then, and the check rests.
  (globalThis.__clothChecks ??= {}).vigil = { mesh: cloth.mesh, points: underPoints, facing, get on() { return !(tavi.blow > .02); } };
  // His master's hands on his shoulder or chest lie under the cloak too: the cloth goes over them, never through.
  const masterCaps = ['Left', 'Right'].map(() => ({ a: new THREE.Vector3(), b: new THREE.Vector3(), r: .05 }));
  const masterHands = () => {
    const keeper = globalThis.__actors?.keeper;
    if (!keeper?.bones) return [];
    const out = [];
    ['Left', 'Right'].forEach((side, i) => {
      const wrist = keeper.bones[`mixamorig${side}Hand`], tip = keeper.bones[`mixamorig${side}HandMiddle3`] ?? keeper.bones[`mixamorig${side}HandMiddle2`];
      if (!wrist || !tip) return;
      const c = masterCaps[i];
      wrist.getWorldPosition(c.a); tip.getWorldPosition(c.b);
      if (c.a.distanceTo(lantern.position) < 3) out.push(c);
    });
    return out;
  };
  const capsulesNow = () => {
    const c = under.update();
    lanternBall.a.copy(lantern.position); lanternBall.b.copy(lantern.position).y -= .12;
    const out = [...c, lanternBall, ...masterHands()], sword = hero.sword;
    if (sword?.visible && sword.geometry) {
      sword.updateWorldMatrix(true, false);              // this frame's hand, not the last picture's
      if (!sword.geometry.boundingBox) sword.geometry.computeBoundingBox();
      bladeBox.copy(sword.geometry.boundingBox);
      const size = bladeBox.getSize(new THREE.Vector3()), mid = bladeBox.getCenter(new THREE.Vector3());
      const k = size.x > size.y ? (size.x > size.z ? 'x' : 'z') : (size.y > size.z ? 'y' : 'z');
      const a = mid.clone(), b = mid.clone();
      a[k] = bladeBox.min[k]; b[k] = bladeBox.max[k];
      blade.a.copy(sword.localToWorld(a)); blade.b.copy(sword.localToWorld(b));
      out.push(blade);
    }
    return out;
  };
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
      if (!group.visible) { this.lamp.set(0, -999, 0, 0); kit.shared.uShard.value.w = 0; return; }
      boy.tuning = run.tuning;
      boy.tick = run.tick;
      // His own speed (the rules keep it in metres a second) sets his step cycle: a step that fits his true speed, so his
      // feet never slide. Between two ticks he stands where the picture's moment puts him.
      const mix = frame.mix ?? 1, at = { x: p.px === undefined ? p.x : p.px + (p.x - p.px) * mix, z: p.pz === undefined ? p.z : p.pz + (p.z - p.pz) * mix };
      body.vx = p.vx ?? 0; body.vz = p.vz ?? 0;
      Object.assign(body, { x: at.x, z: at.z, y: p.y, px: at.x, pz: at.z, py: p.y, fx: p.fx, fz: p.fz });
      look.sword = p.shard ? 'broken' : 'none';
      const t = run.tick - p.since;
      // The fire light is the Keeper's (and in the sacrifice the King's): the boy's view must not change it.
      fireWas.copy(kit.shared.uFire.value);
      // In the farewell his body acts too (src/view/acting.js): listens, takes the blade, shakes his head.
      let scenePose = poseOf(p, t, frame.time);
      const act = taviAct(run, frame.mix ?? 1);
      // "Look at me, Tavi. Not at him.": until his master's hand turns his chin (tick 560) he looks at the King.
      const king = run.stepName === 'fall' && run.stepTick < 560 ? globalThis.__faces?.live?.king?.mesh : null;
      hero.face?.lookAt(king ?? null);
      if (act || scenePose) { scenePose ??= set(null, 0); scenePose.act = act; }
      hero.update(boy, at.x, p.y, at.z, frame.dt, frame.real, 1, scenePose);
      kit.shared.uFire.value.copy(fireWas);
      // The shard in his hand lights the two faces a little, warm, from below (skin only: light.js uShard).
      if (p.shard && hero.sword?.visible) {
        const at = hero.sword.getWorldPosition(new THREE.Vector3());
        // Stronger from "The blade is broken" on: the Keeper's face is lit by it, not lost in the dark.
        // While it lies across their four hands (card 14) it lights the palms and both faces from below.
        const inHands = run.stepName === 'fall' && run.stepTick >= SACRIFICE.lines[2][0] && run.stepTick < SACRIFICE.cloak;
        const strength = inHands ? 1.4 : run.stepName === 'fall' && run.stepTick >= SACRIFICE.lines[2][0] ? .85 : .55;
        kit.shared.uShard.value.set(at.x, at.y, at.z, strength + .08 * Math.sin(frame.time * 5.3));
      } else if (run.stepName !== 'fall' && core.visible) {
        // His own lantern is his warm light: near it his lit side stays warm peach (skin only, as the shard).
        kit.shared.uShard.value.set(light.x, light.y, light.z, .9 * (.92 + .08 * Math.sin(frame.time * 8.3)));
      } else kit.shared.uShard.value.w = 0;
      if (hand) { hand.getWorldPosition(fist); lantern.position.set(fist.x, fist.y - .2, fist.z); lantern.rotation.y = Math.atan2(p.fx, p.fz); }
      // The lantern lights him and the stone round him; it goes down with him into the clouds.
      core.getWorldPosition(light);
      const flicker = .9 + .1 * Math.sin(frame.time * 8.3) * Math.sin(frame.time * 3.7);
      // In the sacrifice every fire is out, his lantern too: only the King's ribs burn.
      const lit = run.stepName === 'fall' ? 0 : 1;
      core.visible = !!lit;
      this.lamp.set(light.x, light.y, light.z, 5.6 * flicker * lit);
      // The cloak: on the Keeper's shoulders until he lays it round the boy, then the boy's, far too long for him.
      const s = run.story.sacrifice, st = run.stepTick;
      if (run.stepName === 'fall' && s && keeper) {
        // The Keeper's own cloak is off from `cloak`; it comes round the boy from above, his shoulders first, and settles:
        // never a cloth stretched between two men.
        const k = smoothstep(SACRIFICE.given - 50, SACRIFICE.given, st);
        cloth.mesh.visible = st >= SACRIFICE.given - 50;
        look.mantle = k > .3 ? 'hidden' : 'plain';
        if (cloth.mesh.visible) {
          // Falling: the cloth sits at his chest as he lies back in the air, and blows up past him.
          // The blow starts once he is off his feet and grows slowly: at the throw itself the cloth must not ball up.
          const falling = p.pose === 'fall' ? smoothstep(SACRIFICE.push + 10, SACRIFICE.push + 40, st) : 0;
          facing.set(p.fx, 0, p.fz).normalize();
          // The collar goes where his neck is in this picture: a step back takes the cloak with him, never through him.
          const neck = hero.bones.mixamorigNeck?.getWorldPosition(new THREE.Vector3());
          // Falling too: he lies flat in the air, so the collar stays on his shoulders and only the free edge blows up.
          const shoulder = 1.21 - .5 * falling + .75 * (1 - k);
          const cx = neck ? neck.x : p.x, cz = neck ? neck.z : p.z, cy = neck && falling ? p.y + (neck.y - p.y - shoulder) * falling : p.y;
          Object.assign(tavi, { x: cx, y: cy, z: cz, fx: p.fx, fz: p.fz, blow: falling, time: frame.time, shoulder, long: .55 + .45 * k });
          // The cloth moves only when time does: a still callback costs nothing. Falling, the air blows it up past him.
          const key = st + frame.time;
          if (key !== woreAt) {
            woreAt = key;
            fallWind.set(0, 14 * falling * falling, 0);
            cloth.wear(tavi, tavi, 0, 0, capsulesNow(), Math.max(0, frame.dt ?? 1 / 60), fallWind);
          }
        }
      } else if (cloth.mesh.visible) { cloth.mesh.visible = false; cloth.reset(); look.mantle = 'plain'; }
    }
  };
}
