// The meadow's full picture on the isle: the old meadow's grass, flowers, trees, ruin, bushes, secrets and life, on
// the part's new land. Built when the hero comes near (stages/isle/make.js streams it), shown over the plain picture.
import * as THREE from 'three';
import { makeModelFoe } from '../../../../castfoes.js';
import { AREA, FLOOR, PLACES, ground, makeWorldTexture, paintGrass, surfaceAt } from './land.js';
import { makeFlowers, makeGrass, makeGround, makeRandom, makeTrees } from './grass.js';
import { makeRuins, mergeStoneMeshes } from './ruins.js';
import { makeMeadowEffects } from './effects.js';
import { makeShore } from './shore.js';
import { makeBushes } from './bushes.js';
import { makeSecrets } from './secrets.js';
import { makeLife } from './life.js';
import { cragOwns, makeBowl, makeBreachWall, makeCrag, makeWater } from './crag.js';
import { stone } from '../../../../light.js';
import { makeFallen } from './fallen.js';
import { makeFolk } from './folk.js';
import { GRANNY, NIB } from '../../../../../levels/isle/meadow/folk.js';

/** The Watcher asleep in the court's far end, as a statue: his own model in its sleeping pose, until he wakes. */
function makeStatue(file) {
  const statue = makeModelFoe('watcher', file), asleep = { state: 'sleep', stateTick: 0, stateTicks: 1, x: 0, z: 0, px: 0, pz: 0 };
  statue.update(asleep, 0, 0);
  statue.group.rotation.y = 0;
  return { group: statue.group, update: dt => statue.update(asleep, dt, 0) };
}

/** Builds the full meadow into a group of its own; `breathe` lets frames pass while it builds. */
export async function buildMeadow(kit, files, breathe = async () => {}) {
  const { ruins: file, watcher } = files;
  const { shared, renderer } = kit;
  const group = new THREE.Group(), landscape = await makeWorldTexture(breathe);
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
  floor.group.add(makeCrag(floor.material), makeFallen(kit.toon));
  const water = makeWater(shared), wall = makeBreachWall(stone({ moss: .5 }), kit.effects, kit.rig), bowl = makeBowl(stone({ moss: .3 }), kit);
  const flowers = await makeFlowers(grassAt, grass.uCut, makeRandom(1946315554), breathe), trees = await makeTrees(makeRandom(1595498329), breathe);
  const light = makeMeadowEffects(kit, ruins), statue = makeStatue(watcher), shore = makeShore(kit);
  const bushes = makeBushes(kit);
  const life = makeLife(kit, landscape, flowers);
  const secrets = makeSecrets(kit, ruins.secrets);
  const folk = makeFolk(kit, files);
  // Nib's little nest in the thicket's lee: the grass flattened round him, so one sees him crouched there.
  grass.keep(NIB.x, NIB.z, 1.6);
  // Granny's trodden place round her stand, so one finds her from the path.
  grass.keep(GRANNY.x - .3, GRANNY.z, 2.5);
  statue.group.position.set(PLACES.statue.x, FLOOR, PLACES.statue.z);
  group.add(bowl.group, wall.group, water.group, floor.group, grass.group, flowers, trees, ruins.group, statue.group, light.group, shore.group, bushes.group, secrets.group, life.group, folk.group);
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
    dispose() { texture.dispose(); tone.dispose(); group.traverse(o => { o.geometry?.dispose(); }); },
    event(e, run, calm) {
      wall.event(e);
      light.event(e, run, calm);
      bushes.event(e, run);
      secrets.event(e, run);
      life.event(e, run);
      folk.event(e);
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
      statue.group.visible = ['grass', 'puzzle', 'court'].includes(run.stepName);
      if (statue.group.visible) statue.update(dt);
      light.update(run, frame);
      bushes.update(run, frame);
      secrets.update(run, frame);
      life.update(run, frame);
      folk.update(run, frame);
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
      if (frame.grass !== 'hold') grass.update(camera, frame.tier, tall, frustum, frame.detail, frame.grass === 'send');
    }
  };
}
