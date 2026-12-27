// The walls of water, measured before the shore is built (driver, 27.12): `__lab.walls({ step, view })` on the isle
// puts the tide's sea, the wave's curl, Mother Tide's two walls with her swimming in them, a plain floor of the bay and
// two broken ships with cannons into the live picture, sets the eye, and says what the frame draws and what the card
// spends on it. Steps: 0 the water as now (the place without the tide's water), 1 the tide's sea, curl and plain walls,
// 2 and her shadow in them, 3 and fish, caustics and spray. The shaders are the game's own (view/stages/isle/shore/water.js).
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';
import { clone } from 'three/addons/utils/SkeletonUtils.js';
import { shared, toon } from '../view/light.js';
import { CAPSULES, SERPENT_CLIP, makeCrest, makeDepthTexture, makeSpray, makeWalls, seaGrid, tide, tideSea, wallUniforms } from '../view/stages/isle/shore/water.js';

const loader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder);
const CORRIDOR = { x0: 34, x1: 62, z0: -458, z1: -430 }, NARROW = { x0: 42, x1: 54 }, FLOOR = -9;

/** The bay's floor as the plan draws it (plan.md section 1), plain: enough to see the water on it. */
export function floorAt(x, z) {
  const n = Math.sin(x * .11) * Math.cos(z * .13) * .4 + Math.sin(x * .031 + z * .027) * .6;
  const head = Math.max(0, (Math.abs(x) - 140) / 30);                    // the headlands west and east
  let y;
  if (z > -356) y = 1.2 - (z + 340) / -16 * 1.7;                         // the beach, down to the water
  else if (z > -378) y = -.5 + n * .3;                                    // the shallows
  else if (z > -400) y = -2.2 + n * .8 + (Math.sin(x * .07) > .4 ? 1.7 : 0); // the wreck field and its bars
  else if (z > -418) y = -12;                                             // the gut
  else if (z > -458) y = -5 + n * .7;                                     // the reef
  else y = -5 - (-458 - z) * .2;
  if (z <= -418 && z > -458 && Math.hypot(x + 34, z + 440) < 8) y = -11; // the Dawn's hole
  if (x >= CORRIDOR.x0 - 2 && x <= CORRIDOR.x1 + 2 && z >= CORRIDOR.z0 - 2 && z <= CORRIDOR.z1 + 6) y = FLOOR;  // the trench
  return Math.min(Math.max(y, -14), -14 + 999) + Math.min(head * 3, 9) * (head > 0 ? 1 : 0);
}

const state = { built: null };

async function build(game) {
  const scene = game.view.scene, group = new THREE.Group();
  group.name = 'walls-lab';
  const find = name => { let found = null; scene.traverse(o => { if (!found && o.name === name) found = o; }); return found; };
  const sea = find('sea');
  if (!sea) throw new Error('No sea here: open ?level=isle&lab');
  // The far shore's shape and the black wall stand where the bay will be: out of this picture.
  for (const name of ['closed-smoke', 'shore']) { const o = find(name); if (o) o.visible = false; }
  // The isle's body lays a sea floor at -7 in the bay: under the shore's own floor (the shore takes its box).
  const body = find('isle-body');
  if (body) {
    const p = body.geometry.attributes.position, m = body.matrixWorld, v = new THREE.Vector3();
    for (let i = 0; i < p.count; i++) {
      v.fromBufferAttribute(p, i).applyMatrix4(m);
      if (v.z < -336 && v.z > -500 && Math.abs(v.x) < 240 && v.y < -5) p.setY(i, p.getY(i) - 12);
    }
    p.needsUpdate = true;
  }
  // This file is its own bundle with its own copy of the light: the game's live uniforms take the place of its own
  // before anything is made here (as cast.js borrowLight does), from a lit thing and from the sea itself.
  let live = null;
  scene.traverse(o => { const m = o.material; if (!live && m?.userData?.uniforms?.uFlash) live = game.view.renderer.properties.get(m).uniforms; });
  for (const from of [live ?? {}, sea.material.uniforms]) for (const key of Object.keys(from)) if (/^u[A-Z]/.test(key) && !['uFlash', 'uFade'].includes(key)) shared[key] = from[key];
  const original = { geometry: sea.geometry, vertex: sea.material.vertexShader, fragment: sea.material.fragmentShader };
  const depth = makeDepthTexture(floorAt);
  const tideGeometry = seaGrid(4);
  // A copy of the sea's material to patch, so step 0 can show the sea as it is.
  const tideMaterial = sea.material.clone();
  tideMaterial.uniforms = sea.material.uniforms;
  const plainMaterial = sea.material;
  const patched = { material: tideMaterial };
  tideSea({ material: tideMaterial }, depth);
  // The floor: a plain grid, sand to rock by height, a little darker and wetter under where the water was.
  const fg = new THREE.PlaneGeometry(340, 166, 113, 55).rotateX(-Math.PI / 2).translate(0, 0, -417);
  const fp = fg.attributes.position, colors = [];
  for (let i = 0; i < fp.count; i++) {
    const y = floorAt(fp.getX(i), fp.getZ(i));
    fp.setY(i, y);
    const sand = new THREE.Color(0xd8c7a2), rock = new THREE.Color(0x8d8a95), coral = new THREE.Color(0xe9e2dc);
    const c = y > 1 ? sand : y > -3 ? sand.clone().lerp(coral, .35) : y > -7 ? coral.clone().lerp(rock, .2) : rock;
    colors.push(c.r, c.g, c.b);
  }
  fg.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  fg.computeVertexNormals();
  const floor = new THREE.Mesh(fg, toon({ key: 'walls-lab-floor', vertexColors: true, ash: false }));
  floor.name = 'walls-lab-floor';
  floor.receiveShadow = true;
  group.add(floor);
  // The Crown Rock, plainly: the walls' south end goes into it.
  const rock = new THREE.Mesh(new THREE.BoxGeometry(44, 40, 18).translate(48, 6, -421), toon({ key: 'walls-lab-rock', color: 0x9a8f99 }));
  rock.name = 'walls-lab-rock';
  rock.castShadow = rock.receiveShadow = true;
  group.add(rock);
  const uniforms = wallUniforms();
  uniforms.uWallY.value.x = FLOOR;
  const walls = makeWalls(uniforms), crest = makeCrest(), spray = makeSpray(uniforms);
  group.add(walls, crest, spray);
  // Mother Tide.
  const gltf = await loader.loadAsync('./tide.glb');
  const tall = gltf.scene.userData?.tide?.tall ?? 6;
  const serpent = clone(gltf.scene);
  serpent.scale.setScalar(tall);
  serpent.traverse(o => {
    if (!o.isMesh) return;
    // ash: false: the lab shows her in her own colours (the shore's fire, which wakes them in play, is not built yet).
    o.material = toon({ key: `walls-lab-tide-${o.name}`, map: o.material.map, color: o.material.map ? 0xffffff : o.material.color, uniforms, ash: false, ...SERPENT_CLIP });
    o.castShadow = o.receiveShadow = true;
    o.frustumCulled = false;
  });
  const holder = new THREE.Group();
  holder.add(serpent);
  holder.name = 'walls-lab-tide';
  group.add(holder);
  const mixer = new THREE.AnimationMixer(serpent);
  const clips = Object.fromEntries(gltf.animations.map(a => [a.name, a]));
  const bones = {};
  serpent.traverse(o => { if (o.isBone) bones[o.name] = o; });
  // Two broken ships at the foot of the narrow walls, with four cannons.
  const ships = new THREE.Group();
  ships.name = 'walls-lab-ships';
  const shipFile = await loader.loadAsync('./ship.glb');
  const broken = shipFile.scene.getObjectByName('ShipBroken');
  if (broken) {
    broken.traverse(o => { if (o.isMesh) { o.material = toon({ key: 'walls-lab-ship', map: o.material.map, color: o.material.map ? 0xffffff : o.material.color }); o.castShadow = o.receiveShadow = true; } });
    for (const [x, turn] of [[NARROW.x0 + 1.5, Math.PI / 2], [NARROW.x1 - 1.5, -Math.PI / 2]]) {
      const s = broken.clone();
      s.position.set(x, FLOOR, -444);
      s.rotation.y = turn;
      s.scale.setScalar(.75);
      ships.add(s);
    }
  }
  const guns = [];
  for (const [x, z] of [[NARROW.x0 + 2.5, -438], [NARROW.x0 + 2.5, -450], [NARROW.x1 - 2.5, -438], [NARROW.x1 - 2.5, -450]]) {
    guns.push(new THREE.CylinderGeometry(.35, .5, 2.4, 10).rotateZ(Math.PI / 2).rotateY(x < 48 ? 0 : Math.PI).translate(x, FLOOR + 2.6, z));
  }
  const { mergeGeometries } = await import('three/addons/utils/BufferGeometryUtils.js');
  const cannons = new THREE.Mesh(mergeGeometries(guns), toon({ key: 'walls-lab-cannon', color: 0x3a3c44 }));
  cannons.castShadow = true;
  ships.add(cannons);
  group.add(ships);
  scene.add(group);
  return { group, sea, original, plainMaterial, patched, tideGeometry, walls, crest, spray, uniforms, serpent, holder, mixer, clips, bones, ships, tall };
}

/** Her path: a loop in the water round the corridor, `out` metres behind the face, at height y; or across it (burst). */
function pathAt(s, mode, c, out = 8) {
  if (mode === 'burst') {
    // From the east wall across the corridor and back into the west one: a low arc over the floor.
    const t = s / 70;
    const x = c.x1 + 14 - t * 70 * .9, z = -445 + Math.sin(t * Math.PI) * 6;
    const inside = x > c.x0 - 2 && x < c.x1 + 2;
    return new THREE.Vector3(x, inside ? FLOOR + 3.2 : FLOOR + 4.5, z);
  }
  const x0 = c.x0 - out, x1 = c.x1 + out, z0 = c.z0 - out, z1 = c.z1 + 10;
  const w = x1 - x0, d = z1 - z0, per = 2 * (w + d);
  let u = ((s % per) + per) % per;
  const y = FLOOR + (out < 5 ? 3.6 : 2.6);
  if (u < d) return new THREE.Vector3(x1, y, z1 - u);
  u -= d;
  if (u < w) return new THREE.Vector3(x1 - u, y, z0);
  u -= w;
  if (u < d) return new THREE.Vector3(x0, y, z0 + u);
  u -= d;
  return new THREE.Vector3(x0 + u, y, z1);
}

/** Lays her along the path: the head at arc `s`, each spine bone pointing to the path behind it. */
function lay(b, s, mode, c, time, out) {
  const { mixer, clips, bones, holder, serpent, uniforms } = b;
  mixer.stopAllAction();
  const clip = clips[mode === 'burst' ? 'Bite' : 'Swim'];
  if (clip) { const a = mixer.clipAction(clip); a.play(); mixer.setTime(time % clip.duration); }
  const ahead = pathAt(s, mode, c, out), behind = pathAt(s - 2, mode, c, out);
  holder.position.copy(ahead);
  holder.rotation.set(0, Math.atan2(-(ahead.z - behind.z), ahead.x - behind.x), 0);
  holder.updateMatrixWorld(true);
  // The neck's root sits at the holder; the spine follows the path back from there.
  const root = bones.Root;
  const v = new THREE.Vector3(), w = new THREE.Vector3(), q = new THREE.Quaternion(), pq = new THREE.Quaternion(), wq = new THREE.Quaternion();
  const head = new THREE.Vector3();
  (bones.Head ?? root).getWorldPosition(head);
  let arc = 0;
  for (let j = 1; j <= 24; j++) {
    const bone = bones[`Spine${j}`], next = bones[`Spine${j + 1}`] ?? bones.TailFin;
    if (!bone || !next) break;
    bone.updateWorldMatrix(true, false);
    next.updateWorldMatrix(false, false);
    bone.getWorldPosition(v);
    next.getWorldPosition(w);
    const len = v.distanceTo(w);
    arc += len;
    // The point on the path this far behind the root, found by walking the path in small steps.
    const target = pathAt(s - 4 - arc, mode, c, out);
    const from = w.clone().sub(v).normalize(), to = target.clone().sub(v).normalize();
    q.setFromUnitVectors(from, to);
    bone.getWorldQuaternion(wq);
    bone.parent.getWorldQuaternion(pq);
    bone.quaternion.copy(pq.invert().multiply(q.multiply(wq)));
    bone.updateWorldMatrix(false, true);
  }
  // Her capsules for the walls: the head and every second spine bone, radius by her girth.
  const list = uniforms.uSerpent.value, lo = new THREE.Vector3(1e4, 1e4, 1e4), hi = new THREE.Vector3(-1e4, -1e4, -1e4);
  // The snout, 5 m ahead of the head along its own look, then the head, then every second spine bone.
  const headAt = new THREE.Vector3(), neckAt = new THREE.Vector3();
  (bones.Head ?? root).getWorldPosition(headAt);
  (bones.Neck2 ?? root).getWorldPosition(neckAt);
  const snout = headAt.clone().add(headAt.clone().sub(neckAt).normalize().multiplyScalar(5));
  const points = [snout, headAt, ...Array.from({ length: CAPSULES - 2 }, (_, k) => bones[`Spine${k * 2 + 1}`])];
  points.forEach((p, k) => {
    if (!p) { list[k].set(0, -100, 0, 0); return; }
    if (p.isObject3D) p.getWorldPosition(v); else v.copy(p);
    const t = Math.max(0, k - 1) / (CAPSULES - 2), r = k === 0 ? 1.7 : k === 1 ? 2.7 : 2.4 * (1 - .75 * t * t) + .35;
    list[k].set(v.x, v.y, v.z, r);
    lo.min(v.clone().subScalar(r)); hi.max(v.clone().addScalar(r + 1));
  });
  uniforms.uSerpentBox.value[0].copy(lo);
  uniforms.uSerpentBox.value[1].copy(hi);
  serpent.updateMatrixWorld(true);
}

/** The eye and the hero for each view: [eye, target, hero]; null: the game's own eye from the Hearth's north rim. */
const VIEWS = {
  rim: [[6, 16, -322], [22, -6, -410], [-4, 4, -326]], ebb: [[22, 9.5, -350], [-10, -5, -432], [20, 1, -344]], wave: [[22, 9.5, -350], [-4, -3, -430], [20, 1, -344]],
  corridor: [[47, -7.4, -432.8], [49, -1.5, -458], [48.5, FLOOR, -437]],
  oblique: [[39, -5.5, -435], [62, -4, -449], [44, FLOOR, -440]],
  end: [[48, 5, -472], [48, -5, -440], [48, FLOOR, -446]],
  over: [[48, 32, -452], [48, FLOOR, -444.5], [48, FLOOR, -444]],
  close: [[57.6, -7.2, -444], [62, -6.6, -444.6], [55.6, FLOOR, -444]],
  fall: [[48, -6.4, -432.5], [48, -5.5, -452], [48, FLOOR, -436.5]],
  burst: [[38, -5.5, -432], [56, -4.5, -448], [41, FLOOR, -436]],
  shadow: [[48.5, -7.6, -431.5], [62, -5, -447], [52, FLOOR, -436]],
  narrow: [[48, -6.4, -432.5], [48, -5.5, -452], [48, FLOOR, -436.5]]
};

/**
 * Sets the picture to one step and view and measures it. `{ step: 0..3, view, t, s, card }`: t her clip's time, s
 * where on her path; card: also measure what the card spends on one picture (ms, ten pictures after a warm one).
 */
export async function showWalls(game, { step = 2, view = 'corridor', t = 1.2, s = 40, card = true, keep = false, lit = false } = {}) {
  state.built ??= await build(game);
  // lit: the place in its own colours, as after its fire (the shore has no fire of its own yet to wake it).
  if (lit) shared.uAsh.value.x = 0;
  const b = state.built, u = b.uniforms, c = { ...CORRIDOR };
  if (view === 'narrow') Object.assign(c, NARROW);
  u.uCorridor.value.set(c.x0, c.z0, c.x1, c.z1);
  u.uFall.value = view === 'fall' ? .5 : 0;
  u.uWallDetail.value.set(step >= 2 ? 1 : 0, step >= 3 ? 1 : 0);
  const cut = tide.uTideCut.value;
  // The water: the tide's sea from step 1, the walls from step 1 in the fight's views.
  const fight = !['rim', 'ebb', 'wave'].includes(view);
  b.sea.geometry = step >= 1 ? b.tideGeometry : b.original.geometry;
  b.sea.material = step >= 1 ? b.patched.material : b.plainMaterial;
  b.walls.visible = step >= 1 && fight;
  b.spray.visible = step >= 3;
  b.crest.visible = step >= 1;
  b.ships.visible = view === 'narrow';
  b.holder.visible = fight;
  if (fight && step >= 1) cut.set(c.x0, c.z0, c.x1, c.z1); else cut.set(1, 0, -1, 0);
  // The tide: in the fight the sea stands at 0 round the walls; the ebb at -6 with the wall far out; the wave mid-bay.
  const T = tide.uTide.value;
  if (view === 'ebb') T.set(-6, 0, -505, 0);
  else if (view === 'wave') T.set(-6, 0, -418, 1.2);
  else T.set(0, 0, -1e4, 0);
  if (fight) lay(b, s, view === 'narrow' || view === 'burst' ? 'burst' : 'swim', c, t, view === 'shadow' ? 3 : 8);
  const run = game.run, place = VIEWS[view];
  if (place) {
    const [eye, target, hero] = place;
    Object.assign(run.hero, { x: hero[0], y: hero[1], z: hero[2], px: hero[0], py: hero[1], pz: hero[2] });
    game.advance(0);
    const camera = game.rig.camera;
    camera.position.set(...eye);
    camera.lookAt(...target);
    camera.updateMatrixWorld();
  } else game.advance(0);
  const list = game.view.draws();
  const sum = { draws: list.length, drawsWithTriangles: list.filter(d => d.triangles > 0).length, triangles: 0, world: 0, shadow: 0, points: list.filter(d => d.kind === 'Points').length };
  const by = {};
  for (const d of list) {
    sum.triangles += d.triangles;
    if (d.pass === 'world' || d.pass === 'shadow') sum[d.pass] += d.triangles;
    const name = `${d.pass} ${d.name || d.path.split('<').slice(0, 3).join('<')}`;
    by[name] = (by[name] ?? 0) + d.triangles;
  }
  sum.tide = { tall: b.tall, bones: Object.keys(b.bones).length, head: b.uniforms.uSerpent.value[0].toArray().map(v => Math.round(v * 10) / 10), tail: b.uniforms.uSerpent.value[CAPSULES - 1].toArray().map(v => Math.round(v * 10) / 10) };
  sum.water = list.filter(d => /^(sea|tide-)/.test(d.name)).map(d => `${d.pass} ${d.name} ${d.triangles}`);
  sum.largest = Object.entries(by).sort((p, q) => q[1] - p[1]).slice(0, 10);
  if (card) {
    const way = game.view.way('full');
    try {
      const frames = n => new Promise(resolve => { const tick = () => --n > 0 ? requestAnimationFrame(tick) : resolve(); requestAnimationFrame(tick); });
      sum.cardMs = Math.round(await way.cost(() => frames(1)) * 100) / 100;
      sum.size = way.size;
    } finally { if (!keep) way.done(); else way.done(); }
    if (place) {
      const camera = game.rig.camera;
      camera.position.set(...place[0]);
      camera.lookAt(...place[1]);
      camera.updateMatrixWorld();
    }
  }
  return sum;
}
