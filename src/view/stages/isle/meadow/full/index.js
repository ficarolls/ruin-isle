// The meadow's full picture on the isle: the old meadow's grass, flowers, trees, ruin, bushes, secrets and life, on
// the part's new land. Built when the hero comes near (stages/isle/make.js streams it), shown over the plain picture.
import * as THREE from 'three';
import { makeModelFoe } from '../../../../castfoes.js';
import { AREA, FLOOR, PLACES, STEP, ground, makeWorldTexture, paintGrass, surfaceAt } from './land.js';
import { makeFlowers, makeGrass, makeGround, makeRandom, makeTrees } from './grass.js';
import { makeRuins, mergeStoneMeshes } from './ruins.js';
import { makeMeadowEffects } from './effects.js';
import { makeShore } from './shore.js';
import { makeBushes } from './bushes.js';
import { makeSecrets } from './secrets.js';
import { makeLife } from './life.js';
import { cragOwns, makeBowl, makeCrag, makeWater } from './crag.js';
import { cragTrees, makeCragDress } from './cragdress.js';
import { makeBreachWall } from './breach.js';
import { stone } from '../../../../light.js';
import { makeFallen } from './fallen.js';
import { makeFolk } from './folk.js';
import { GRANNY, NIB } from '../../../../../levels/isle/meadow/folk.js';
import { ASIDE } from '../../../../../levels/isle/meadow/land.js';

/** The Watcher asleep in the court's far end, as a statue: his own model in its sleeping pose, until he wakes. */
function makeStatue(file) {
  const statue = makeModelFoe('watcher', file), asleep = { state: 'sleep', stateTick: 0, stateTicks: 1, x: 0, z: 0, px: 0, pz: 0 };
  // Awake after his fight: healed, his breaks off (both borders passed, view/castfoes.js), sitting where his deed left him.
  const awake = { ...asleep, state: 'awake', deed: 'done', settled: true, part: 2, hp: 0, maxHp: 1, x: ASIDE.x, z: ASIDE.z, px: ASIDE.x, pz: ASIDE.z, y: FLOOR, fx: ASIDE.fx, fz: ASIDE.fz };
  statue.update(asleep, 0, 0);
  statue.group.rotation.y = 0;
  // Asleep until the spear is drawn; once his fight is won and he is gone from the rules (a part change, a reload),
  // he sits awake where he knelt.
  return { group: statue.group, update: (dt, woke, run) => statue.update(woke ? awake : asleep, dt, woke ? 400 : 0, run) };
}

/** What the toons read of the world once the meadow's own is let go: nothing there (one deep-water texel). */
const EMPTY_WORLD = (() => { const t = new THREE.DataTexture(new Uint16Array([THREE.DataUtils.toHalfFloat(-5), 0, 0, THREE.DataUtils.toHalfFloat(30)]), 1, 1, THREE.RGBAFormat, THREE.HalfFloatType); t.needsUpdate = true; return t; })();

/**
 * The spear in the court (script.js): it rises out of the cracked floor after the second wave, stands lit gold from
 * its head, and is gone once drawn (then Tavi carries it). An old ash shaft, a leaf-shaped head with a gold glow.
 */
function makeSpear(toon) {
  const group = new THREE.Group(), lift = new THREE.Group();
  const shaft = new THREE.Mesh(new THREE.CylinderGeometry(.035, .045, 2.3, 8).translate(0, 1.15, 0), toon({ key: 'court-spear-shaft', albedo: 'diffuseColor.rgb = mix(vec3(.30, .21, .14), vec3(.46, .34, .22), vnoise(vec2(vAt.y * 9., vAt.x * 30.)));' }));
  const head = new THREE.Mesh(new THREE.ConeGeometry(.085, .42, 6).translate(0, 2.51, 0), toon({ key: 'court-spear-head', ash: false, albedo: 'diffuseColor.rgb = vec3(.95, .74, .36); glow = vec3(1.8, 1.15, .4) * (.7 + .3 * sin(uTime * 2.6));' }));
  const guard = new THREE.Mesh(new THREE.TorusGeometry(.07, .022, 6, 12).rotateX(Math.PI / 2).translate(0, 2.29, 0), toon({ key: 'court-spear-guard', ash: false, albedo: 'diffuseColor.rgb = vec3(.86, .62, .26);' }));
  for (const m of [shaft, head, guard]) { m.castShadow = true; lift.add(m); }
  lift.rotation.z = .09;
  group.add(lift);
  group.position.set(PLACES.bigChest.x, FLOOR - .25, PLACES.bigChest.z);
  let up = 0;
  return {
    group,
    update(run, dt, rise) {
      const s = run.story.spear, t = s === 'rising' ? Math.min(1, run.story.spearTick / rise) : s === 'standing' ? 1 : 0;
      up += (t - up) * Math.min(1, dt * 6);
      group.visible = s === 'rising' || s === 'standing';
      lift.position.y = -2.6 * (1 - up);
    }
  };
}

/** Builds the full meadow into a group of its own; `breathe` lets frames pass while it builds. */
export async function buildMeadow(kit, files, breathe = async () => {}) {
  const { ruins: file, watcher, cloak: cloakFile } = files;
  const { shared, renderer } = kit;
  const group = new THREE.Group(), landscape = await makeWorldTexture(breathe);
  // Lab (view.surfaces): the land's mesh lies where its shader lifts it, from this texture read between texels as the
  // card reads it; a ray on the mesh itself would meet it flat at 0.
  group.userData.drawnLand = (x, z) => {
    const { data, width: w, height: h } = landscape.texture.image, half = THREE.DataUtils.fromHalfFloat;
    const at = (i, j) => half(data[(Math.min(h - 1, Math.max(0, j)) * w + Math.min(w - 1, Math.max(0, i))) * 4]);
    const u = (x - AREA.x0) / STEP - .5, v = (z - AREA.z0) / STEP - .5, i = Math.floor(u), j = Math.floor(v), fu = u - i, fv = v - j;
    return (at(i, j) * (1 - fu) + at(i + 1, j) * fu) * (1 - fv) + (at(i, j + 1) * (1 - fu) + at(i + 1, j + 1) * fu) * fv;
  };
  const { texture, heights, grassAt } = landscape;
  const stones = {};
  file.scene.traverse(o => { if (o.isMesh) stones[o.name] = o; });
  // The grass's colours are painted over the meadow's area: the world texture is its while it is built and shown.
  shared.uWorld.value = texture;
  shared.uArea.value.set(AREA.x0, AREA.z0, AREA.w, AREA.d);
  const tone = paintGrass(renderer);
  await breathe();
  const ruins = makeRuins(stones), grass = await makeGrass(landscape, tone.texture, makeRandom(1), breathe, kit.phone);
  const floor = await makeGround(heights, grass.uCut, breathe, kit.phone, cragOwns);
  const cragRock = makeCrag(files.crag, kit.phone);
  // The crag's stones in one draw: each instance's colour says how pale it is (r: the stair's first steps) and how its
  // stone burns with the sacred fire's gold (b: the lamps' flames, the carving glow at full).
  const cragStone = stone({ moss: .4, carve: { value: 1 }, head: 'varying float vPale;\n',
    vertex: '#ifdef USE_INSTANCING_COLOR\nvPale = instanceColor.r; vStone.b = instanceColor.b;\n#else\nvPale = 0.;\n#endif\n',
    albedo: 'diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * 1.5 + .07, vPale);\n' });
  const cragDress = makeCragDress(cragStone, kit.toon, shared).group;
  floor.group.add(cragRock, cragDress, makeFallen(kit.toon));
  const water = makeWater(shared), farDress = [cragDress, water.group.getObjectByName('second-fall')], wall = makeBreachWall(stone({ moss: .5 }), kit.effects, kit.rig), bowl = makeBowl(stone({ moss: .3 }), kit);
  const flowers = await makeFlowers(grassAt, grass.uCut, makeRandom(1946315554), breathe, kit.phone), trees = await makeTrees(makeRandom(1595498329), breathe, cragTrees());
  const light = makeMeadowEffects(kit, ruins), statue = makeStatue(watcher), shore = makeShore(kit, cloakFile);
  const bushes = makeBushes(kit);
  const life = makeLife(kit, landscape, flowers);
  const secrets = makeSecrets(kit, ruins.secrets);
  const folk = makeFolk(kit, files), spear = makeSpear(kit.toon);
  // Nib's little nest in the thicket's lee: the grass flattened round him, so one sees him crouched there.
  grass.keep(NIB.x, NIB.z, 1.6);
  // Granny's trodden place round her stand, so one finds her from the path.
  grass.keep(GRANNY.x - .3, GRANNY.z, 2.5);
  statue.group.position.set(PLACES.statue.x, FLOOR, PLACES.statue.z);
  group.add(bowl.group, wall.group, water.group, floor.group, grass.group, flowers, trees, ruins.group, statue.group, light.group, shore.group, bushes.group, secrets.group, life.group, folk.group, spear.group);
  group.updateMatrixWorld(true);
  for (const root of [floor.group, grass.group, flowers, trees]) root.traverse(o => { o.matrixAutoUpdate = o.matrixWorldAutoUpdate = false; });

  const frustum = new THREE.Frustum(), project = new THREE.Matrix4();
  const push = grass.uniforms.uPush.value, sweep = grass.uniforms.uSwipe.value;
  let swipe = 0;
  return {
    group, ground, lampAt: ruins.lampAt, fade: ruins.fade, shore,
    /** The world texture is shared by every toon material: the meadow's while it is shown. */
    show(on) {
      group.visible = on;
      if (on) { shared.uWorld.value = texture; shared.uArea.value.set(AREA.x0, AREA.z0, AREA.w, AREA.d); }
    },
    reset(run, fresh) { wall.reset(run); bowl.reset(run); if (fresh) grass.regrow(); light.reset(); shore.reset(); bushes.reset(run, fresh); secrets.reset(run, fresh); life.reset(run, fresh); },
    dispose() {
      // All it made: geometries (not the loaded files' own, which the statue and the ruins clone and a later build
      // clones again; the bakes made of them are its own), materials and their textures, instance buffers, the grass's
      // cut texture; the world texture let go if the toons still read it.
      if (shared.uWorld.value === texture) { shared.uWorld.value = EMPTY_WORLD; shared.uArea.value.set(0, 0, 1, 1); }
      const kept = new Set();
      for (const root of [file.scene, watcher.scene, cloakFile.scene, files.crag.scene]) root.traverse(o => { if (o.geometry) kept.add(o.geometry); });
      const seen = new Set();
      group.traverse(o => {
        if (o.geometry && !kept.has(o.geometry)) o.geometry.dispose();
        if (o.isInstancedMesh) o.dispose();
        // A skinned clone's own skeleton (its bone texture) and a body's own shadow material (the Watcher's cuts).
        if (o.isSkinnedMesh) o.skeleton?.dispose();
        for (const m of [o.material, o.customDepthMaterial?.userData?.own ? o.customDepthMaterial : null].flat()) {
          if (!m || seen.has(m)) continue;
          seen.add(m);
          for (const u of Object.values(m.userData?.uniforms ?? m.uniforms ?? {})) if (u?.value?.isTexture && u.value !== texture) u.value.dispose();
          m.map?.dispose?.();
          m.dispose();
        }
      });
      texture.dispose(); tone.dispose();
    },
    event(e, run, calm) {
      wall.event(e);
      light.event(e, run, calm);
      bushes.event(e, run);
      secrets.event(e, run);
      life.event(e, run);
      folk.event(e);
      // The shore (story.md scene 1): the spark's flight is drawn on Tavi himself (view/spark.js), no smoke here.
      if (e.type === 'shard') return;
      if (e.type !== 'swing') return;
      e.cut = surfaceAt(e.x, e.z) === 'grass' && grassAt(e.x + (e.fx ?? 0), e.z + (e.fz ?? 0)) > .4;
      kit.effects.leaves(grass.cut(e.x, e.z, e.fx ?? 0, e.fz ?? 0, (e.reach ?? 2) + .1, e.half ?? 1, grassAt), e.fx ?? 0, e.fz ?? 0);
      swipe = 1;
      sweep.set(e.x, e.z, 1.6, e.index === 1 ? -1 : 1);
    },
    update(run, frame) {
      const { time, dt, calm, camera, hero, tall } = frame;
      ruins.update(run, time, dt, calm);
      wall.update(run, frame);
      bowl.update(run, frame);
      // He sleeps until the spear is drawn; then the rules' guardian is drawn in his place.
      const woke = run.stepName === 'free' && !run.enemies.some(e => e.guardian);
      statue.group.visible = ['grass', 'puzzle', 'court'].includes(run.stepName) || woke;
      // Awake he sits where his first deed left him, by the court's wall south of the breach (script.js ASIDE).
      const seat = woke ? ASIDE : PLACES.statue;
      statue.group.position.set(seat.x, FLOOR, seat.z);
      statue.group.rotation.y = woke ? Math.atan2(ASIDE.fx, ASIDE.fz) : 0;
      if (statue.group.visible) statue.update(dt, woke, run);
      light.update(run, frame);
      bushes.update(run, frame);
      secrets.update(run, frame);
      life.update(run, frame);
      folk.update(run, frame);
      spear.update(run, dt, run.tuning.stage.chestRise);
      push[0].set(hero.x, hero.z, run.hero.state === 'dash' ? 1.5 : 1.05, 1);
      let i = 1;
      for (const e of run.enemies) {
        if (e.state !== 'dead' && e.z > 3) push[i++].set(e.x, e.z, e.radius + .75, 1);
        if (i === push.length) break;
      }
      for (; i < push.length; i++) push[i].set(0, 0, .01, 0);
      swipe = Math.max(0, swipe - dt * 3.4);
      sweep.z = 1.4 + (1 - swipe) * 2.2;
      sweep.w = (Math.sign(sweep.w) || 1) * Math.max(swipe * swipe * 1.5, 1e-4);
      project.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse);
      frustum.setFromProjectionMatrix(project);
      floor.update(frustum);
      cragRock.userData.tier(frame.tier, camera.position, farDress);
      if (frame.grass !== 'hold') grass.update(camera, frame.tier, tall, frustum, frame.detail, frame.grass === 'send');
    }
  };
}
