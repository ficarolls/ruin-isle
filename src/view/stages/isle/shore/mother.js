// Mother Tide. The water reads the same pose as the model. In the wall only her shadow shows.
// Outside it, the head stays over the guardian the sword can strike, even as the jaw moves.
import * as THREE from 'three';
import { depth } from '../../../light.js';
import { clone } from 'three/addons/utils/SkeletonUtils.js';
import { FIELD, LEAD, TAIL_HALF, TIDE_HITS, burstLift } from '../../../../levels/isle/shore/tide-guardian.js';
import { LIFT, saddle } from '../../../../levels/isle/shore/lift.js';
import { glintOf } from '../../../../blows.js';
import { BITE, COIL, COIL_RADIUS, INHALE, MOUTH, RAIN } from '../../../../levels/isle/shore/mouth.js';
import { CENTER, HALF, inset } from '../../../../levels/isle/shore/narrow.js';
import { CAPSULES, SERPENT_CLIP, makeSpray, makeWalls, wallUniforms } from './water.js';

const lungeAt = TIDE_HITS.burst - LEAD.lunge;
const diveTicks = 14;
const face = (side, cut) => side < 0 ? FIELD.west + cut : FIELD.east - cut;
const clamp = v => Math.min(1, Math.max(0, v));

function serpent(file, toon, uniforms) {
  const model = clone(file.scene), bones = {}, group = new THREE.Group();
  const flash = { value: 0 }, hero = { value: new THREE.Vector3() };
  const healed = { value: 0 }, seated = { value: 0 };
  // Fold the crest under the saddles as she settles. Outside the two
  // narrow strips keep the profile of the fins, including their shadows.
  const fold = {
    vertexHead: 'uniform float uSeated;\n',
    vertexEnd: `
      if (uSeated > 0.) {
        vec3 p = (modelMatrix * vec4(transformed, 1.)).xyz;
        vec2 gap = vec2(length(p.xz - vec2(clamp(p.x, 33.7, 48.), -433.2)),
                        length(p.xz - vec2(33.7, clamp(p.z, -433.2, -421.35))));
        float bed = clamp(p.x - 21., 14., 26.) - clamp((p.z + 431.9) * 10.5 / 9.2, 0., 10.5);
        float tuck = uSeated * (1. - smoothstep(1.45, 3.1, min(gap.x, gap.y)));
        float dy = min(0., bed - .19 - p.y) * tuck;
        transformed += inverse(mat3(modelMatrix)) * vec3(0., dy, 0.);
        gl_Position = projectionMatrix * modelViewMatrix * vec4(transformed, 1.);
      }`
  };
  model.traverse(o => {
    if (o.isBone) bones[o.name] = o;
    if (!o.isMesh) return;
    o.material = toon({
      key: 'shore-tide-' + o.name, map: o.material.map, color: o.material.map ? 0xffffff : o.material.color,
      ash: false, uniforms: { ...uniforms, uTideHit: flash, uHealed: healed, uSeated: seated, uSwimmer: hero },
      head: SERPENT_CLIP.head + 'varying vec3 vMarks; uniform float uTideHit, uHealed; uniform vec3 uSwimmer;\n',
      vertexEnd: fold.vertexEnd, vertexHead: fold.vertexHead + 'attribute float _eyes, _sick, _ash;\n',
      vertex: 'vMarks = vec3(_eyes, _sick, _ash);\n',
      albedo: SERPENT_CLIP.albedo + `
        // A small dithered window through scales between the camera and the hero. Nothing behind him is cut.
        vec3 ray = normalize(vAt - cameraPosition), toHero = uSwimmer - cameraPosition;
        float depth = dot(toHero, ray);
        if (depth > 0. && length(vAt - cameraPosition) < depth - .24) {
          vec3 across = toHero - ray * depth;
          float gap = length(across * vec3(1., .57, 1.));
          float grain = fract(52.982 * fract(dot(gl_FragCoord.xy, vec2(.06711, .00584))));
          if (grain > .045 + .955 * smoothstep(.47, .92, gap)) discard;
        }
        diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.68, .64, .76), vMarks.z * .55 * (1. - uHealed));
        glow += mix(vec3(.65, .18, 1.1), vec3(.32, 1., .85), uHealed) * vMarks.x * 2.;
        glow += vec3(.65, .18, 1.1) * vMarks.y * .32 * (1. - uHealed);
        glow += vec3(.6, .8, .95) * uTideHit;`
    });
    o.customDepthMaterial = depth({ ...fold, uniforms: { uSeated: seated } });
    o.material.userData.sightCut = true;
    o.castShadow = o.receiveShadow = true;
    o.frustumCulled = false;
  });
  group.add(model);
  const mixer = new THREE.AnimationMixer(model);
  const clips = Object.fromEntries(file.animations.map(a => [a.name, mixer.clipAction(a).setLoop(THREE.LoopOnce, 1)]));
  const spine = [...Array.from({ length: 24 }, (_, i) => bones['Spine' + (i + 1)]), bones.TailFin];
  const dive = new THREE.Vector3(), p = new THREE.Vector3(), dir = new THREE.Vector3(), aim = new THREE.Vector3();
  const q = new THREE.Quaternion(), parent = new THREE.Quaternion(), rotation = new THREE.Matrix4();
  const rest = spine.map(b => b.quaternion.clone());
  // The file gives the saddle in the author's z-up rest pose. Follow the head bone,
  // including the tilt in Lift, and register that point to the board used by the rules.
  const { at, half } = file.scene.userData.tide.saddle;
  const seat = bones.Head.worldToLocal(new THREE.Vector3(at[0], at[2] + half[0] * .19, -at[1]));
  let action;
  function pose(name, time) {
    if (action !== clips[name]) {
      action?.stop();
      action = clips[name];
      action.clampWhenFinished = true;
      action.play();
    }
    action.enabled = true;
    action.time = time;
    mixer.update(0);
  }
  // Lay the articulated spine from the neck back into the sea. Each segment retains its authored length.
  function lay(side, z, time, list, home = 0) {
    let arc = 0;
    for (let i = 0; i < 24; i++) {
      const bone = spine[i], next = spine[i + 1];
      bone.quaternion.copy(rest[i]);
      bone.updateWorldMatrix(false, false);
      next.updateWorldMatrix(false, false);
      p.setFromMatrixPosition(bone.matrixWorld);
      dir.setFromMatrixPosition(next.matrixWorld).sub(p);
      arc += dir.length();
      const wave = Math.sin(arc * .5 - time * 3);
      if (healed.value) {
        // Her back settles round the Crown's west corner. Follow the two slopes
        // of BACK, below their saddles, then let the last rings trail into the sea.
        aim.set(.09 * wave, -1, -.23);
        if (home) {
          const x = Math.max(33.7, p.x - 2);
          if (p.x > 34.3) aim.set(x - p.x, Math.max(14, x - 21) - 4.8 - p.y, -434.65 - p.z);
          else if (p.z < -422) aim.set(32.75 - p.x, Math.max(3.5, 14 - (p.z + 431.9) * 10.5 / 9.2) - 3.65 - p.y, 2);
          else aim.set(.42, -1, .6);
          aim.normalize().lerp(dive.set(.09 * wave, -1, -.23), 1 - home);
        }
      }
      else if (!list) aim.set(side, .012 * Math.sin(arc * .55 - time * 3), .04 * wave);
      else aim.set(side, (FIELD.y + 1.55 + .65 * wave - p.y) * .48, (z + 1.15 * wave - p.z) * .45);
      aim.normalize();
      // Rotate in parent space. Aiming in world space would roll her fins with her turn.
      parent.setFromRotationMatrix(rotation.extractRotation(bone.parent.matrixWorld)).invert();
      q.setFromUnitVectors(dir.normalize().applyQuaternion(parent), aim.applyQuaternion(parent));
      bone.quaternion.premultiply(q);
      bone.updateWorldMatrix(false, false);
      if (list && i % 2 === 0 && i < 22) list[2 + i / 2].set(p.x, p.y, p.z, 1.18 - i * .035);
    }
    bones.TailFin.updateWorldMatrix(false, false);
  }
  return {
    group,
    hero, healed, seated,
    carry(fight, now) {
      const h = saddle(fight, now), age = fight.lift ? now - fight.lift.since : LIFT;
      group.position.set(0, 0, 0);
      group.scale.y = 1;
      const home = THREE.MathUtils.smoothstep(age, LIFT - 50, LIFT);
      seated.value = home;
      group.rotation.y = -Math.PI / 2 * (1 - home);
      model.scale.setScalar(file.scene.userData.tide.tall);
      model.rotation.z = 0;
      pose(age < LIFT ? 'Lift' : 'Healed', age < LIFT ? age / 60 : 0);
      group.updateMatrixWorld(true);
      p.copy(seat).applyMatrix4(bones.Head.matrixWorld);
      group.position.set(h.x - p.x, h.y - p.y - 1.12 * home, h.z - p.z - 1.04 * home);
      group.updateMatrixWorld(true);
      lay(0, h.z, now / 60, null, home);
      flash.value = 0;
    },
    gape(e, tick, list) {
      // The rules already swim back under the floor. Sink the last exposed pose in place.
      // Only a Dawn stun can wound her during this gulp. Its flash clock survives the return.
      const sinking = e.y < FIELD.y;
      const shut = e.state === 'stun' || (sinking && e.flash <= tick);
      if (sinking) tick -= e.stateTick + 1;
      const bite = !shut && tick > BITE - 15;
      group.position.set(0, 0, 0);
      group.scale.y = 1;
      group.rotation.y = -Math.PI / 2;
      model.scale.setScalar(file.scene.userData.tide.tall * .84);
      model.rotation.z = .54;
      pose(shut ? 'Hurt' : bite ? 'Bite' : 'MouthOpen', shut ? .3 : bite ? clamp(.5 + (tick - BITE) / 54) : .32 + 1.55 * clamp(tick / (BITE - 15)));
      group.updateMatrixWorld(true);
      p.setFromMatrixPosition(bones.Jaw.matrixWorld);
      const sink = sinking ? 5 * THREE.MathUtils.smoothstep(e.stateTick, 0, diveTicks - 1) : 0;
      const y = FIELD.y + (shut ? 1.1 : 2.1 + .14 * Math.sin(tick * .08)) - sink;
      group.position.set(MOUTH.x - p.x, y - p.y, MOUTH.z - p.z);
      list[0].set(MOUTH.x, y, MOUTH.z + 1.5, .85);
      list[1].set(MOUTH.x, y, MOUTH.z, 1.6);
      flash.value = clamp(1 - e.flash / 8) * .8;
    },
    show(e, tick, list, side, back) {
      const biting = e.move === 'snap' && e.state === 'tell';
      // Coil lays her chin down. Bite closes at the impact tick in the file's own timing.
      group.scale.y = 1;
      model.scale.setScalar(file.scene.userData.tide.tall * .68);
      pose(biting ? 'Bite' : 'Coil', biting ? clamp(.5 + (tick - TIDE_HITS.snap) / 32) : 0);
      // The authored coil points sharply down. Bring her chin level and turn one cheek to him as she lands.
      const settle = clamp((tick - lungeAt) / 18);
      model.rotation.z = biting ? 0 : .69 - .15 * settle;
      const turn = e.z > (FIELD.z0 + FIELD.z1) / 2 ? 1 : -1;
      group.rotation.y = (side < 0 ? 0 : Math.PI) + (biting ? 0 : side * turn * .45 * settle);
      group.position.set(0, 0, 0);
      group.updateMatrixWorld(true);
      p.setFromMatrixPosition(bones.Jaw.matrixWorld);
      const leap = e.move === 'burst' && e.state === 'tell' ? burstLift((tick - lungeAt) / LEAD.lunge) : 0;
      const y = FIELD.y + (biting ? 1.7 : 1.12) + leap - back * 2.7;
      group.position.set(e.x - p.x, y - p.y, e.z - p.z);
      group.updateMatrixWorld(true);
      list[0].set(e.x - side * 1.8, y, e.z, .75);
      list[1].set(e.x, y, e.z, 1.45);
      lay(side, e.z, tick / 60, list);
      flash.value = clamp(1 - e.flash / 8) * .48;
    },
    sweep(side, z, reach, time, cut) {
      // The fin leads, with the rest of the animal still behind the opposite wall.
      group.scale.y = 1;
      model.scale.setScalar(file.scene.userData.tide.tall * .8);
      model.rotation.z = 0;
      pose('Swim', 0);
      group.position.set(0, 0, 0);
      group.rotation.y = side < 0 ? 0 : Math.PI;
      group.updateMatrixWorld(true);
      lay(side, 0, time);
      p.setFromMatrixPosition(bones.TailFin.matrixWorld);
      group.scale.y = .32;
      group.position.set(face(-side, cut) + side * reach - p.x, FIELD.y + .16 - p.y * group.scale.y, z - p.z);
      flash.value = 0;
    }
  };
}

/** The shadow leads with its snout, then turns into the trench as the face swells. */
function stalk(list, e, side, way, time, press, cut) {
  const x = face(side, cut) + side * (FIELD.deep + .4 - 2.45 * press * press), y = FIELD.y + 2.4;
  list[0].set(x + side * .35, y, e.z + way * 1.5 * (1 - press), .68);
  list[1].set(x, y, e.z, 1.25 + press * .85);
  for (let i = 2; i < CAPSULES; i++) {
    const wave = Math.sin(time * 2.3 - i * .8), along = (i - 1) * 2.1;
    list[i].set(face(side, cut) + side * (2.4 + along * .1 + wave * .35), y + wave * .5,
      e.z - way * along, 1.4 - .07 * i);
  }
}

export function makeMotherTide(file, toon) {
  const group = new THREE.Group(), u = wallUniforms();
  group.name = 'shore-mother-tide';
  u.uCorridor.value.set(FIELD.west, FIELD.z0, FIELD.east, FIELD.z1);
  u.uWallY.value.x = FIELD.y;
  u.uWallDetail.value.y = 1;
  const walls = makeWalls(u), body = serpent(file, toon, u);
  walls.material.userData.sightCut = true;
  const foam = makeFoam(), wave = makeWave();
  const low = makeLowWater();
  group.add(foam.mesh, wave, low.mesh);
  const spray = makeSpray(u, 900, body.hero.value), breach = spray.material.uniforms.uBreach.value;
  group.add(walls, body.group, spray);
  const list = u.uSerpent.value, [lo, hi] = u.uSerpentBox.value;
  const dark = darkSea();
  group.add(dark.group);
  let last, way = -1, splashX, splashZ;
  return {
    group,
    crossFoam: u.uCrossFoam,
    wallHead: walls.material.uniforms.uWallHead.value,
    update(run, fight, level, drawn = run.hero) {
      const won = fight?.state === 'won';
      // Keep the lip above sea level until the saddle clears the surface.
      const rise = won ? fight.lift ? clamp((run.tick - fight.lift.since) / LIFT) : 1 : 0;
      u.uFall.value = rise * (.38 + .62 * THREE.MathUtils.smoothstep(rise, .36, .64));
      walls.visible = u.uFall.value < 1;
      body.seated.value = 0;
      body.healed.value = won ? 1 : 0;
      group.visible = run.part === 'shore';
      if (!group.visible) return;
      u.uWallY.value.y = Math.max(level + .4, FIELD.y + 5);
      const e = fight?.state === 'on' && run.enemies.find(f => f.id === fight.id && f.guard === 'tide');
      // Follow the interpolated root used to draw Tavi, including contact correction.
      u.uWallHero.value.set(drawn.x, drawn.y + .85, drawn.z, e ? 1 : 0);
      const cut = inset(fight);
      u.uCorridor.value.set(FIELD.west + cut, FIELD.z0, FIELD.east - cut, FIELD.z1);
      low.mesh.visible = false;
      wave.visible = false;
      foam.mesh.visible = false;
      spray.visible = !!e;
      breach.set(0, -100, 0, 0);
      body.group.visible = false;
      for (const c of list) c.set(0, -100, 0, 0);
      body.hero.value.set(drawn.x, drawn.y + .85, drawn.z);
      // Reflect the same cast on its far bank. The normal thorn stays at the source.
      const echo = u.uCrossFoam.value;
      echo.set(0, 0, 0, 0);
      if (e && e.part === 1 && e.move === 'cross' && e.state === 'tell') {
        const m = run.marks.find(m => m.enemyId === e.id && m.kind === 'line' && !m.done);
        if (m && m.glint === 'violet' && m.due > run.tick) {
          echo.set(m.x + m.fx * m.length, m.z + m.fz * m.length, m.width, run.tick - m.due + glintOf(run));
        }
      }
      dark.update(run, fight, e);
      if (!e) {
        last = null;
        if (won) {
          body.group.visible = true;
          body.carry(fight, run.tick);
        }
        return;
      }
      const t = e.tide, side = t.snapSide ?? t.side;
      if (last !== e) {
        last = e;
        splashX = null;
        way = e.z < (FIELD.z0 + FIELD.z1) / 2 ? -1 : 1;
      }
      if (Math.abs(e.z - e.pz) > .01) way = Math.sign(e.z - e.pz);
      const move = e.state === 'tell' ? e.move : null, tick = run.tick - (e.moveTick ?? 0);
      const back = e.y < FIELD.y ? clamp((e.stateTick + 1) / (diveTicks + 1)) : 0;
      if (t.out || (back > 0 && back < 1)) {
        body.group.visible = true;
        if (e.move === 'gulp') body.gape(e, tick, list);
        else if (t.snapSide && e.move === 'snap' && move && tick < TIDE_HITS.snap - 16) {
          // The previous crossing sinks facing as it landed. Turn underwater.
          const depth = Math.abs(face(side, cut) + side * FIELD.deep - e.from.x);
          const sink = depth ? clamp(tick * LEAD.back / depth) : back;
          body.show({ ...e, move: 'cross' }, TIDE_HITS.cross, list, t.side, sink);
        } else if (t.snapSide && move === 'wave') {
          // She swims back below the sand. Only the sinking jaw stays in view.
          body.show({ ...e, x: e.from.x, z: e.from.z }, tick, list, side, back);
        } else body.show(e, tick, list, side, back);
      } else if (!back && !(e.part === 1 && e.state === 'shift' && e.move === 'snap')) {
        const press = move === 'cross' ? clamp(tick / (TIDE_HITS.cross - LEAD.lunge)) : move === 'burst' && tick < lungeAt ? tick / lungeAt : move === 'snap' ? clamp(tick / 30) : 0;
        stalk(list, e, side, way, run.tick / 60, press, cut);
      }
      // The early line has already left run.marks on the impact tick. Draw through that tick only.
      const inhale = move === 'gulp' && run.lit.length >= 2 && tick <= INHALE.at;
      if (e.part === 2 && (inhale || ((move === 'wave' || move === 'tail') && tick <= TIDE_HITS[move]))) {
        low.show(run, e, tick, dark.pearls);
      }
      if (move === 'wave' && e.part !== 2) {
        const age = tick - TIDE_HITS.wave;
        // Its crest passes his feet on the low hit, then breaks on the south beach.
        const z = age <= 0 ? THREE.MathUtils.lerp(FIELD.z0, run.hero.z, tick / TIDE_HITS.wave) : run.hero.z + age * .65;
        wave.position.set(CENTER.x, FIELD.y, z);
        wave.visible = z < FIELD.z1;
        wave.material.uniforms.age.value = tick / 60;
      }
      if (move === 'tail' && (e.part !== 2 || tick <= TIDE_HITS.tail)) {
        // The mark is fixed at the start. A dodge must leave the tail behind.
        const z = THREE.MathUtils.clamp(e.aim.z, FIELD.z0 + 1.5, FIELD.z1 - 1.5);
        const age = tick - TIDE_HITS.tail, k = clamp(1 + age / 12) * clamp(1 - age / 18);
        const reach = (FIELD.east - FIELD.west - 2 * cut) * k;
        const x = face(-side, cut), lift = clamp(tick / (TIDE_HITS.tail - 12)) * clamp(1 - age / 18);
        // Leave a gap between the two shadows so the shader never joins them across the trench.
        list[CAPSULES - 3].w = 0;
        list[CAPSULES - 2].set(x - side * 3, FIELD.y + .65, z, .65);
        list[CAPSULES - 1].set(x - side * (2.5 - 2.6 * lift), FIELD.y + .7, z, .95);
        if (reach > 0) {
          body.group.visible = true;
          body.sweep(side, z, reach, tick / 60, cut);
          breach.set(x + side * reach, FIELD.y + .25, z, 1.2);
        }
        // Water pushed ahead of the fin runs out from the foot of the wall. At arm's
        // length his cloak hides the middle of the breach, but the breaking lip leads away.
        const wash = 5 * clamp(tick / (TIDE_HITS.tail - 12));
        const length = Math.max(wash, reach);
        foam.mesh.visible = e.part !== 2 && length > 0 && age < 18;
        foam.mesh.position.set(x + side * length * .5, FIELD.y + .085, z);
        foam.mesh.scale.set(side * length, 2.7, 1);
        foam.age.value = clamp((age + 12) / 30);
        foam.press.value = clamp(tick / (TIDE_HITS.tail - 12));
      } else if (t.out && e.move !== 'gulp') {
        const x = face(side, cut);
        breach.set(x - side * 1.1, FIELD.y + 1, e.z, move ? 1.8 : .7);
      }
      const age = run.tick - fight.splashAt;
      if (age === 0 || splashX == null) { splashX = run.hero.x; splashZ = run.hero.z; }
      if (age < 22) breach.set(splashX, FIELD.y, splashZ, .95 * (1 - age / 22));
      lo.setScalar(1e4);
      hi.setScalar(-1e4);
      for (const c of list) if (c.w > 0) { lo.min(c); hi.max(c); }
    }
  };
}

// One ribbon of white water along her low sweep.
function makeFoam() {
  const geometry = new THREE.PlaneGeometry(1, 1, 64, 6);
  const age = { value: 0 }, press = { value: 0 };
  const material = new THREE.ShaderMaterial({
    name: 'tide-white-water', transparent: true, depthWrite: false, side: THREE.DoubleSide,
    uniforms: { age, press },
    vertexShader: `
      varying vec2 vUv;
      uniform float age, press;
      void main() {
        vUv = uv;
        vec3 p = position;
        p.z += .04 * sin(uv.x * 43. + age * 3.) * sin(uv.x * 17. - age * 6.);
        p.z += .18 * press * smoothstep(.66, .91, uv.x) * (1. - smoothstep(.91, 1., uv.x)) * (1. - age);
        gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.);
      }`,
    fragmentShader: `
      varying vec2 vUv;
      uniform float age, press;
      void main() {
        float time = press * 7. + age * 14.;
        vec2 p = vUv * vec2(19. + age * 63., 15.);
        float wave = sin(p.x - time + sin(p.y)) * sin(p.y * 1.7 + time);
        float lace = sin(p.x * 3. + p.y * 4. + time) * sin(p.y * 3.7 - p.x + wave * 3.);
        float edge = abs(vUv.y - .5) + .05 * wave + .025 * lace;
        float lip = abs(vUv.x - .92 + 1.4 * edge * edge + .02 * wave);
        float froth = (1. - smoothstep(.018, .12 + .06 * lace, lip)) * (1. - smoothstep(.22, .47, edge)) * press;
        float water = (1. - smoothstep(.12, .43, edge)) * sin(vUv.x * 3.14159);
        vec3 colour = mix(vec3(.08, .6, .74), vec3(.8, .99, 1.), smoothstep(.1, .32, edge + .12 * lace));
        gl_FragColor = vec4(mix(colour, vec3(1.), froth), max(froth, water * (.38 + .55 * age)) * (1. - age * age));
      }`
  });
  const mesh = new THREE.Mesh(geometry, material);
  mesh.name = 'shore-tide-foam';
  mesh.rotation.x = -Math.PI / 2;
  return { mesh, age, press };
}

/** A steep curling wave with a broken lip and a violet wake, below both decks. */
function makeWave() {
  const mat = new THREE.ShaderMaterial({
    uniforms: { age: { value: 0 } }, side: THREE.DoubleSide,
    vertexShader: `
      uniform float age;
      varying vec2 v;
      void main() {
        v = uv;
        float x = position.x;
        float r = sin(x * 3. + age * 7.) * .08 + cos(x * 5. - age * 11.) * .05;
        float lip = smoothstep(.48, .8, uv.y) * (1. - smoothstep(.8, 1., uv.y));
        vec3 p = vec3(x, .055 + lip * (1.02 + r), (uv.y - .8) * 5. + r + lip * .4);
        gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.);
      }`,
    fragmentShader: `
      uniform float age;
      varying vec2 v;
      void main() {
        float fringe = sin(123. * v.x + v.y * 22. + age * 14.) * .04 + sin(89. * v.x - age * 8.) * .04;
        float foam = smoothstep(.66, .8, v.y + fringe) * (1. - smoothstep(.8, .96, v.y + fringe));
        foam *= .63 + .37 * sin(v.x * 168. + v.y * 42. + age * 11.);
        float stripe = smoothstep(.7, .99, sin(v.y * 25. + age * 12. + fringe * 12.));
        vec3 c = mix(vec3(.095,.035,.3), vec3(.02,.39,.65), v.y);
        c += vec3(.57,.14,.91) * (stripe + smoothstep(.93,.98,v.y)) * (1. - foam);
        if (v.y < .18 + fringe && stripe < .45) discard;
        gl_FragColor = vec4(mix(c, vec3(.86,.86,1.35), foam), 1.);
      }`
  });
  return new THREE.Mesh(new THREE.PlaneGeometry(HALF * 2, 1, 96, 22), mat);
}

// In the Dark Mouth a low blow has a fixed bed. The short ridges all run
// with the blow. The ring of thorns closes on the water, not on the far wall.
function makeLowWater() {
  const u = {
    pearls: { value: [new THREE.Vector3(), new THREE.Vector3()] },
    extent: { value: new THREE.Vector2() }, feet: { value: new THREE.Vector2() },
    ring: { value: new THREE.Vector2() }, beat: { value: 0 }, hit: { value: 0 },
    glint: { value: 0 }, wave: { value: 0 }, inhale: { value: 0 }
  };
  const material = new THREE.ShaderMaterial({
    uniforms: u, transparent: true, depthWrite: false,
    vertexShader: `
      uniform vec2 extent, feet;
      uniform float beat, hit, wave, glint, inhale;
      varying vec3 world;
      varying vec2 p;
      varying float foam;
      void main() {
        p = vec2(uv.x, uv.y-.5)*extent;
        float a = p.x, b = p.y, t = beat;
        float edge = extent.y*.5 - abs(b);
        float clear = smoothstep(.18,1.2,length(p-feet));
        float curl = .11*sin(4.4*b+.13*t)+.075*sin(2.4*b-.21*t);
        float ridge = a - mix(extent.x,feet.x,wave)*t/hit + curl;
        float sweep = smoothstep(-1.75,-.16,ridge)*(1.-smoothstep(-.16,.46,ridge));
        float tooth = .46*sin(4.2*b+.2*t)+.12*sin(9.*b-.32*t);
        float train = cos(2.38*a-.27*t+1.8*abs(b)/(1.+wave*3.)+tooth);
        float lip = pow(.5+.5*train,5.);
        float rise = smoothstep(glint-9.,hit,t);
        foam = mix(lip,.34*lip,wave)+sweep*(.68+.34*wave);
        float height = .055+.042*sin(3.3*b-.3*t+1.9*a)+(.12+.16*rise)*lip
                     + (.28+.47*wave+.1*rise)*sweep;
        float y = .048+height*(.17+.83*clear)*smoothstep(0.,.35,edge);
        if (inhale > .5) {
          // A shallow tongue runs north. The middle of the curling lip leads the sides.
          float end = min(a,extent.x-a);
          float bank = smoothstep(0.,.22,min(edge,end));
          float stream = a+.34*abs(b)+.055*sin(8.*b+.15*t);
          float crest = stream - extent.x*t/hit;
          float front = smoothstep(-1.12,-.09,crest)*(1.-smoothstep(-.09,.24,crest));
          float rip = pow(.5+.5*cos(5.4*stream-.42*t),5.);
          foam = .66*rip + front*(.83+.45*rise);
          y = .045 + bank*(.12+.88*clear)*(.045+.08*rip+(.12+.22*rise)*front);
        }
        world = (modelMatrix * vec4(a,y,-b,1.)).xyz;
        gl_Position = projectionMatrix * viewMatrix * vec4(world,1.);
      }`,
    fragmentShader: `
      uniform vec2 extent, feet, ring;
      uniform vec3 pearls[2];
      // Keep a pearl visible through the sheet of breaking water in front of it.
      float clearPearl(vec3 point, vec3 ray, vec3 pearl) {
        vec3 toPearl = pearl-point;
        float along = dot(ray,toPearl);
        float gap = length(toPearl-ray*along);
        return smoothstep(-.12,.19,along)*(1.-smoothstep(.25,.5,gap));
      }
      uniform float beat, hit, wave, glint, inhale;
      varying vec3 world;
      varying vec2 p;
      varying float foam;
      void main() {
        float a = p.x, b = p.y, t = beat;
        float edge = .5*extent.y-abs(b);
        if (inhale > .5) edge = min(edge,min(a,extent.x-a));
        float clear = smoothstep(.21,.82,length(p-feet));
        float x = mix(a-.114*t,a+.34*abs(b)-extent.x*t/hit,inhale);
        float drift = sin(4.*b+1.8*x)+.45*sin(9.*b-2.8*x);
        float lace = sin(6.4*x+2.8*drift)*sin(14.*b+.8*drift+.08*t);
        float ripple = cos(7.8*x+1.3*drift+sin(17.*b));
        float bubbles = smoothstep(.38,1.,foam+.31*lace+.22*ripple+.12*drift);
        float fall = smoothstep(.34,.96,foam+.14*lace);
        float lip = 1.-smoothstep(.035,max(.036,.12+.06*drift),edge);
        float curl = smoothstep(.6,1.,sin(x*2.65+.45*drift));
        float froth = max(lip*(.47+.46*curl),bubbles*(.74+.26*fall));
        vec3 water = mix(vec3(.046,.019,.185),vec3(.14,.255,.47),.42+.21*drift+.12*ripple);
        water += vec3(.29,.068,.47)*(.6*curl+.6*fall+.65*lip);
        water = mix(water,vec3(.89,.86,1.32),froth);
        float alpha = clamp(.47+.35*fall+.25*froth+.22*lip,.42,.95)*(.29+.71*clear);
        if (inhale > .5) {
          // Keep four stationary edges and the dry gap before the white bite. Broken V-shaped
          // streaks move through the water even when its leading crest is behind Tavi.
          float bank = 1.-smoothstep(.035,.10,edge);
          float seam = smoothstep(.06,.11,edge)*(1.-smoothstep(.11,.20,edge));
          float wake = smoothstep(.62,.97,cos(5.4*x+.13*drift))*(.62+.34*lace);
          water = mix(water,vec3(.07,.018,.15),.67*seam);
          water += vec3(.41,.32,.62)*wake + bank*vec3(.48,.28,.61);
          alpha = max(.8*bank,alpha*(.74+.26*fall));
        }
        // The same contracting thorn ring as a violet glint, with a dark rim against white foam.
        vec2 q = (p-ring)*mix(1.,1.4,inhale);
        float age = clamp((t-glint)/(hit-glint),0.,1.);
        float d = length(q);
        float thorn = pow(1.-abs(fract(atan(q.y,q.x)*2.86479)-.5)*2.,1.45);
        float rim = mix(1.13,.43,age*(2.-age))-d;
        float show = step(glint,t)*(1.-smoothstep(.68,1.,age));
        float dark = (1.-smoothstep(.065,.135,abs(rim)))*show;
        float flash = max(1.-smoothstep(.022,.061,abs(rim)),
          smoothstep(-.025,.016,rim)*(1.-smoothstep(.31*thorn,.31*thorn+.055,rim)))*show;
        water = mix(water,vec3(.065,.009,.14),dark);
        water = mix(water,vec3(1.76,1.1,3.),flash);
        water += vec3(.33,.11,.53)*show*(lip+.56*fall);
        vec3 ray = normalize(world-cameraPosition);
        float see = max(clearPearl(world,ray,pearls[0]),clearPearl(world,ray,pearls[1]));
        gl_FragColor = vec4(water,max(alpha,max(flash,dark)*.96)*(1.-.96*see));
      }`
  });
  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(1, 1, 160, 32), material);
  mesh.name = 'shore-low-water';
  mesh.visible = mesh.frustumCulled = false;
  mesh.renderOrder = 3;
  let cast;
  return {
    mesh,
    show(run, e, tick, pearls) {
      for (let i = 0; i < pearls.length; i++) {
        const p = pearls[i].p;
        if (p.visible) u.pearls.value[i].copy(p.position);
        else u.pearls.value[i].set(0, -100, 0);
      }
      const wave = e.move === 'wave', inhale = e.move === 'gulp', side = e.tide.side;
      const width = inhale ? INHALE.half : wave ? HALF : TAIL_HALF;
      const h = run.hero, at = inhale ? INHALE.at : TIDE_HITS[e.move];
      mesh.visible = true;
      if (inhale) {
        const z = MOUTH.z + INHALE.start;
        mesh.position.set(MOUTH.x, FIELD.y, z);
        mesh.rotation.y = Math.PI / 2;
        u.extent.value.set(INHALE.start - INHALE.end, width * 2);
        u.feet.value.set(z - h.z, MOUTH.x - h.x);
      } else {
        const z = wave ? FIELD.z0 : THREE.MathUtils.clamp(e.aim.z, FIELD.z0 + 1.5, FIELD.z1 - 1.5);
        const x = wave ? CENTER.x : face(-side, 0);
        mesh.position.set(x, FIELD.y, z);
        mesh.rotation.y = wave ? -Math.PI / 2 : side > 0 ? 0 : Math.PI;
        u.extent.value.set(wave ? FIELD.z1 - FIELD.z0 : FIELD.east - FIELD.west, width * 2);
        u.feet.value.set(wave ? h.z - z : (h.x - x) * side, wave ? h.x - x : (z - h.z) * side);
      }
      u.inhale.value = Number(inhale);
      u.wave.value = Number(wave);
      u.beat.value = tick;
      u.hit.value = at;
      u.glint.value = at - glintOf(run);
      // Anchor the ring where the cue flashed, even when he runs out of the strip.
      if (cast !== e.cast || tick <= u.glint.value) {
        cast = e.cast;
        const margin = inhale ? .86 : 1.2, room = width - margin;
        u.ring.value.set(THREE.MathUtils.clamp(u.feet.value.x, margin, u.extent.value.x - margin),
          THREE.MathUtils.clamp(u.feet.value.y, -room, room));
      }
    }
  };
}

// The body circles outside the blow. The water inside the fixed brink is what hits.
function makeUndertow() {
  const material = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false,
    uniforms: {
      beat: { value: 0 }, feet: { value: new THREE.Vector2() },
      radius: { value: COIL_RADIUS }, impact: { value: COIL }, glint: { value: 0 }
    },
    vertexShader: `
      uniform float beat, impact, radius, glint;
      varying vec2 p;
      void main() {
        p = position.xy;
        float d = length(p);
        float swell = smoothstep(34., glint, beat);
        float lift = swell * (.165 + .135 * smoothstep(impact-16., impact, beat));
        float ripple = sin(d*4. + beat*.21 + sin(p.x - p.y))*.5+.5;
        float y = .026 + (.023 + lift) * (.45 + .55*ripple) * (1.-smoothstep(radius-.65,radius,d));
        gl_Position = projectionMatrix * modelViewMatrix * vec4(p.x,y,-p.y,1.);
      }`,
    fragmentShader: `
      uniform float beat, impact, radius, glint;
      uniform vec2 feet;
      varying vec2 p;
      float hash(vec2 x) {
        vec3 v = fract(x.xyx * vec3(.1031,.1030,.0973));
        v += dot(v, v.yzx + 33.33);
        return fract((v.x + v.y)*v.z);
      }
      float noise(vec2 p) {
        vec2 i=floor(p), f=fract(p);
        f=f*f*(3.-2.*f);
        return mix(mix(hash(i),hash(i+vec2(1,0)),f.x),
                   mix(hash(i+vec2(0,1)),hash(i+1.),f.x),f.y);
      }
      void main() {
        float d=length(p);
        if (d > radius) discard;
        float swell=smoothstep(34.,glint,beat), flash=1.-smoothstep(0.,4.,abs(beat-glint));
        float lift=smoothstep(impact-10.,impact,beat);
        vec2 n=p/max(.22,d);
        float travel=beat*.060;
        vec2 q=p+n*travel*.39;
        float bend=noise(.86*q)+.36*noise(2.7*q + beat*.014);
        float lace=noise(q*5.4 + n*travel);
        float eddy=noise(q*.69 + vec2(-beat*.004,.3));
        float flow=d+travel+.77*bend+.14*lace+.32*eddy;
        float crest=sin(flow*4.7+.52*sin(2.1*p.x-p.y));
        float back=sin(3.2*flow+2.7*bend);
        float lip=smoothstep(.65,1.,crest)*smoothstep(.19,.66,eddy+.29*lace);
        float foam=lip*smoothstep(.73,1.,bend+.4*lace)*smoothstep(.28,.78,lace+.18*back);
        float filigree=smoothstep(.92,1.,back)*smoothstep(.87,1.12,bend+.25*lace);
        float edge=1.-smoothstep(.102,.18,radius-d);
        float wash=1.-smoothstep(.1,.62+.29*bend,radius-d);
        float clear=smoothstep(.17,.86,length(p-feet));
        vec3 paint=mix(vec3(.047,.021,.235),vec3(.40,.119,.83),.23+.37*bend+.20*crest+.12*back);
        paint+=vec3(.19,.096,.32)*(lip+.64*swell+.56*wash+.7*lift);
        float froth=clamp(foam*(1.25+swell)+filigree*.67,0.,1.)*clear;
        paint=mix(paint,vec3(.77,.68,1.36),froth);
        paint=mix(paint,vec3(1.26,.75,1.86),edge);
        paint+=vec3(.41,.21,.82)*flash*(.21+lip+wash)+lift*(froth*.57+.21);
        float a=.42+.1*crest+.095*swell+.06*lift+.065*back+.23*wash+.51*froth;
        float draw = 1.-smoothstep(.06,1.45,d);
        paint += vec3(.18,.045,.32)*draw;
        a += .065*draw;
        gl_FragColor=vec4(paint,mix(min(.87,a)*(.39+.61*clear),.95,edge));
      }`
  });
  // Extend the polygon past the circle. The fragment cut keeps the brink round between vertices.
  const water = new THREE.Mesh(new THREE.RingGeometry(0, COIL_RADIUS + .02, 144, 16), material);
  water.name = 'shore-coil-water';
  water.position.set(CENTER.x, FIELD.y, CENTER.z);
  water.geometry.computeBoundingSphere();
  water.geometry.boundingSphere.radius += .4;
  return water;
}

// Black throat, gold light drawn towards it, low coil, falling water and the pair of pearls.
export function darkSea() {
  const group = new THREE.Group(), globe = new THREE.SphereGeometry(1, 24, 16);
  const mesh = (geometry, color) => {
    const m = new THREE.Mesh(geometry, new THREE.MeshBasicMaterial({ color }));
    group.add(m);
    return m;
  };
  // Colour the foam, scales and nacre once in local space. The advancing ring and the
  // three drops share the same violet warning, with a pale edge against the dark floor.
  function shaded(geometry, paint) {
    const { position, normal, uv } = geometry.attributes, colors = [];
    for (let i = 0; i < position.count; i++) {
      const color = paint(normal.getX(i), normal.getY(i), normal.getZ(i), uv.getX(i));
      colors.push(color.r, color.g, color.b);
    }
    geometry.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
    const m = mesh(geometry, 0xffffff);
    m.material.vertexColors = true;
    return m;
  }
  const throat = mesh(globe, 0x140d29);
  const pearls = [-1, 1].map(() => {
    const p = shaded(globe.clone(), (x, y, z) => {
      const gleam = -.46 * x + .5 * y + .73 * z;
      return new THREE.Color(0xc27742).lerp(new THREE.Color(0xffe3a3), .5 + .5 * y)
        .add(new THREE.Color(1, .93, .78).multiplyScalar(3 * Math.pow(clamp(gleam), 24) + .42 * (1 - Math.abs(z))));
    });
    p.scale.setScalar(.29);
    const rim = mesh(new THREE.TorusGeometry(.5, .035, 6, 32), 0xffcf68);
    rim.rotation.x = Math.PI / 2;
    return { p, rim };
  });
  const current = makeUndertow();
  group.add(current);
  // The back travels underwater until it reaches the stationary rim.
  const coil = new THREE.Mesh(new THREE.TorusGeometry(8.25, .56, 16, 256), new THREE.ShaderMaterial({
    uniforms: { beat: current.material.uniforms.beat, impact: current.material.uniforms.impact },
    vertexShader: `
      uniform float beat, impact;
      varying vec2 skin;
      varying float top;
      varying vec2 surface;
      void main() {
        skin = uv;
        top = -normal.z;
        vec4 p = modelMatrix * vec4(position,1.);
        surface = p.xz - modelMatrix[3].xz;
        float inshore = 1.-smoothstep(8.46,8.88,length(surface));
        float scales = .84 + .16*cos(uv.x*201.062 + uv.y*6.283 - beat*.094);
        p.y = modelMatrix[3].y + (.012 + inshore*scales*(.24+.28*smoothstep(impact-26.,impact,beat))) * top;
        gl_Position = projectionMatrix * viewMatrix * p;
      }`,
    fragmentShader: `
      varying vec2 skin;
      varying float top;
      varying vec2 surface;
      uniform float beat;
      void main() {
        float d = length(surface);
        float k = 1.-smoothstep(8.7,8.99,d);
        vec2 uv = skin * vec2(98.,8.);
        uv.x += .5*mod(floor(uv.y),2.);
        vec2 cell = fract(uv)-.5;
        float furrow = smoothstep(.32,.49,cell.y+cell.x*cell.x*.96);
        float wave = .5+.5*cos(201.062*skin.x+skin.y*6.28-beat*.094);
        float wet = smoothstep(.92,1.,top)*wave;
        vec3 deep = mix(vec3(.008,.024,.064),vec3(.035,.15,.185),top*top);
        deep += vec3(.075,.115,.14)*(wet+furrow*.34)*wave;
        vec3 lit = mix(vec3(.063,.022,.225), vec3(.49,.235,.88),top*top);
        lit += vec3(.47,.55,.74)*(wet+furrow*.42)*wave;
        vec3 scales = mix(deep,lit,k) * (1.-.27*furrow);
        scales += (1.-furrow)*smoothstep(.27,.48,cell.y+cell.x*cell.x*.96) * vec3(.09,.18,.22);
        gl_FragColor = vec4(scales,1.);
      }`
  }));
  group.add(coil);
  coil.name = 'shore-coil-body';
  // Depth must use the same submerged back as the colour pass.
  coil.material.userData.sightCut = true;
  coil.rotation.x = Math.PI / 2;
  const dropShape = globe.clone(), points = dropShape.attributes.position;
  for (let i = 0; i < points.count; i++) {
    const taper = 1 - .7 * points.getY(i);
    points.setXYZ(i, points.getX(i) * taper, points.getY(i), points.getZ(i) * taper);
  }
  dropShape.computeVertexNormals();
  const drops = RAIN.map(() => shaded(dropShape, (x, y, z) =>
    new THREE.Color(0x6143b5).lerp(new THREE.Color(0x71ebff), clamp(y + .42))
      .lerp(new THREE.Color(0xe3d9ff), clamp(1 - Math.abs(z) + 3 * Math.max(0, .9 * z - .44 * x - .85)))));
  const landing = mesh(new THREE.TorusGeometry(1.4, .055, 6, 48), 0xc687ff);
  landing.rotation.x = Math.PI / 2;
  const rays = new THREE.InstancedMesh(globe, new THREE.MeshBasicMaterial({ color: new THREE.Color(2, 1.28, .44) }), 30);
  rays.frustumCulled = false;
  group.add(rays);
  // One batch of spray. On the coil the crests run inward. Rain breaks from
  // three places on the north wall, with a trail and a splash at each hit.
  const spray = new THREE.InstancedMesh(new THREE.SphereGeometry(1, 6, 4),
    new THREE.MeshBasicMaterial({ color: new THREE.Color(.67, 1.19, 1.65) }), 72);
  spray.frustumCulled = false;
  group.add(spray);
  const spark = new THREE.Object3D();
  const source = new THREE.Vector3(), point = new THREE.Vector3(), up = new THREE.Vector3(0, 1, 0);
  function arc(aim, i, k) {
    source.set(CENTER.x + (i - 1) * 7, FIELD.y + 4.7, FIELD.z0);
    point.lerpVectors(source, aim, k);
    point.y = FIELD.y + (1 - k) * (4.7 + k * 12);
    return point;
  }
  return {
    group, pearls,
    update(run, fight, e) {
      const tell = e?.state === 'tell' && e.move, rain = tell === 'rain';
      group.visible = e?.part === 2 || (e?.part === 0 && rain);
      if (!group.visible) return;
      const h = run.hero, tick = e.stateTick;
      throat.visible = tell === 'gulp' && tick < BITE - 15;
      rays.visible = throat.visible && run.charge >= 1;
      if (throat.visible) {
        throat.position.set(MOUTH.x, FIELD.y + 2.55 + .14 * Math.sin(tick * .08), MOUTH.z + 1.42);
        throat.scale.set(1, 1.02, .54);
      }
      if (rays.visible) {
        const yaw = Math.atan2(h.x - MOUTH.x, h.z - MOUTH.z);
        for (let i = 0; i < rays.count; i++) {
          const k = (i / rays.count + tick / 56) % 1, a = i * 2.4 + tick * .08, r = .27 + Math.sin(k * Math.PI) * .63;
          spark.position.lerpVectors(h, throat.position, k);
          spark.position.y += 1 - k + Math.sin(a) * r;
          spark.position.x += Math.cos(a) * r;
          spark.scale.set(.033, .033, .13);
          spark.rotation.y = yaw;
          spark.updateMatrix();
          rays.setMatrixAt(i, spark.matrix);
        }
        rays.instanceMatrix.needsUpdate = true;
      }
      const curl = tell === 'coil' && tick <= COIL;
      current.visible = curl;
      if (curl) {
        current.material.uniforms.beat.value = tick;
        current.material.uniforms.glint.value = COIL - glintOf(run);
        current.material.uniforms.feet.value.set(h.x - CENTER.x, CENTER.z - h.z);
      }
      coil.visible = curl;
      spray.visible = curl || rain;
      if (spray.visible) {
        let count = 0;
        const plume = THREE.MathUtils.smoothstep(tick, 32, COIL - 14);
        for (let j = 0; j < 72; j++) {
          const a = 2.4 * j, size = .03 + .04 * Math.abs(Math.sin(a * 5));
          if (curl) {
            const k = clamp(tick / COIL), leap = (tick / 23 + j * .23) % 1;
            const r = (8.76 - 1.12 * leap) * Math.sqrt(1. - leap);
            const height = .14 + leap * .32 + plume * (.33 + leap + .41 * Math.sin(a)) + .56 * k * k;
            spark.position.set(CENTER.x + Math.cos(a) * r, FIELD.y + .14 + (1 - leap) * height, CENTER.z + Math.sin(a) * r);
            spark.rotation.set(0, -a, 0);
            spark.scale.set(.108 + .068 * Math.sin(a), size * (.31 + 1.14 * plume), .55 * size);
          } else {
            const i = j % 3, age = tick - RAIN[i];
            if (age < -46 || age > 10) continue;
            if (age < 0) {
              const k = clamp(1 + age / 46 - .015 * Math.floor(j / 3));
              spark.position.copy(arc(e.aim, i, k));
              spark.position.x += .37 * Math.sin(a);
              spark.position.y += .34 * Math.cos(a);
            } else {
              const r = .45 + .13 * age;
              spark.position.set(e.aim.x + r * Math.cos(a), FIELD.y + .14 + (10 - age) * (.06 + size), e.aim.z + r * Math.sin(a));
            }
            spark.rotation.set(0, 0, 0);
            spark.scale.set(size, size * 2.2, size);
          }
          spark.updateMatrix();
          spray.setMatrixAt(count++, spark.matrix);
        }
        spray.count = count;
        spray.instanceMatrix.needsUpdate = true;
      }
      if (coil.visible) {
        const scale = 1 + .5 * (1 - clamp(tick / COIL));
        coil.position.set(CENTER.x, FIELD.y, CENTER.z);
        coil.scale.set(scale, scale, 1);
      }
      landing.visible = rain && tick <= RAIN.at(-1);
      if (landing.visible) {
        const left = RAIN.find(at => at >= tick);
        landing.material.color.setHex(left - tick < 5 ? 0xffefff : 0xc687ff);
        landing.position.set(e.aim.x, FIELD.y + .07, e.aim.z);
      }
      drops.forEach((drop, i) => {
        const k = (tick - RAIN[i]) / 46;
        drop.visible = rain && k >= -1 && k < 0;
        if (!drop.visible) return;
        drop.position.copy(arc(e.aim, i, 1 + k));
        drop.quaternion.setFromUnitVectors(up, point.set(source.x - e.aim.x, 16.7 + 24 * k, source.z - e.aim.z).normalize());
        drop.scale.set(.38, 1.1, .38);
      });
      pearls.forEach(({ p, rim }, i) => {
        const spot = e.part === 2 && fight.pearls?.[i];
        p.visible = rim.visible = !!spot;
        if (!spot) return;
        p.position.set(spot.x, spot.y + .64 + .11 * Math.sin(run.tick / 14 + i), spot.z);
        rim.position.set(spot.x, spot.y + .08, spot.z);
      });
    }
  };
}
