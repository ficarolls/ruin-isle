// Mother Tide. The water reads the same pose as the model. In the wall only her shadow shows.
// Outside it, the head stays over the guardian the sword can strike, even as the jaw moves.
import * as THREE from 'three';
import { clone } from 'three/addons/utils/SkeletonUtils.js';
import { FIELD, LEAD, TIDE_HITS } from '../../../../levels/isle/shore/tide-guardian.js';
import { CENTER, HALF, inset } from '../../../../levels/isle/shore/narrow.js';
import { CAPSULES, SERPENT_CLIP, makeSpray, makeWalls, wallUniforms } from './water.js';

const lungeAt = TIDE_HITS.burst - LEAD.lunge;
const face = (side, cut) => side < 0 ? FIELD.west + cut : FIELD.east - cut;
const clamp = v => Math.min(1, Math.max(0, v));

function serpent(file, toon, uniforms) {
  const model = clone(file.scene), bones = {}, group = new THREE.Group();
  const flash = { value: 0 }, hero = { value: new THREE.Vector3() };
  model.traverse(o => {
    if (o.isBone) bones[o.name] = o;
    if (!o.isMesh) return;
    o.material = toon({
      key: 'shore-tide-' + o.name, map: o.material.map, color: o.material.map ? 0xffffff : o.material.color,
      ash: false, uniforms: { ...uniforms, uTideHit: flash, uSwimmer: hero },
      head: SERPENT_CLIP.head + 'varying vec3 vMarks; uniform float uTideHit; uniform vec3 uSwimmer;\n',
      vertexHead: 'attribute float _eyes, _sick, _ash;\n',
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
        diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.68, .64, .76), vMarks.z * .55);
        glow += vec3(.65, .18, 1.1) * (vMarks.x * 2. + vMarks.y * .32);
        glow += vec3(.6, .8, .95) * uTideHit;`
    });
    o.material.userData.sightCut = true;
    o.castShadow = o.receiveShadow = true;
    o.frustumCulled = false;
  });
  group.add(model);
  const mixer = new THREE.AnimationMixer(model);
  const clips = Object.fromEntries(file.animations.map(a => [a.name, mixer.clipAction(a).setLoop(THREE.LoopOnce, 1)]));
  const spine = [...Array.from({ length: 24 }, (_, i) => bones['Spine' + (i + 1)]), bones.TailFin];
  const p = new THREE.Vector3(), dir = new THREE.Vector3(), aim = new THREE.Vector3();
  const q = new THREE.Quaternion(), parent = new THREE.Quaternion(), rotation = new THREE.Matrix4();
  const rest = spine.map(b => b.quaternion.clone());
  let action;
  function pose(name, time) {
    if (action !== clips[name]) {
      action?.stop();
      action = clips[name];
      action.clampWhenFinished = true;
      action.play();
    }
    action.time = time;
    mixer.update(0);
  }
  // Lay the articulated spine from the neck back into the sea. Each segment retains its authored length.
  function lay(side, z, time, list) {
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
      if (!list) aim.set(side, .012 * Math.sin(arc * .55 - time * 3), .04 * wave);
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
    hero,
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
      const leap = e.move === 'burst' && e.state === 'tell' ? Math.sin(Math.PI * clamp((tick - lungeAt) / LEAD.lunge)) : 0;
      const y = FIELD.y + (biting ? 1.7 : 1.12) + leap * 2.1 - back * 2.7;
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
  group.add(foam.mesh, wave);
  const spray = makeSpray(u, 900, body.hero.value), breach = spray.material.uniforms.uBreach.value;
  group.add(walls, body.group, spray);
  const list = u.uSerpent.value, [lo, hi] = u.uSerpentBox.value;
  let wonAt, last, way = -1, splashX, splashZ;
  return {
    group,
    update(run, fight, level) {
      if (fight?.state === 'won') wonAt ??= run.tick;
      else wonAt = null;
      u.uFall.value = wonAt == null ? 0 : clamp((run.tick - wonAt) / 180);
      group.visible = run.part === 'shore' && u.uFall.value < 1;
      if (!group.visible) return;
      u.uWallY.value.y = Math.max(level + .4, FIELD.y + 5);
      const e = fight?.state === 'on' && run.enemies.find(f => f.id === fight.id && f.guard === 'tide');
      u.uWallHero.value.set(run.hero.x, run.hero.y + .85, run.hero.z, e ? 1 : 0);
      const cut = inset(fight);
      u.uCorridor.value.set(FIELD.west + cut, FIELD.z0, FIELD.east - cut, FIELD.z1);
      wave.visible = false;
      foam.mesh.visible = false;
      spray.visible = !!e;
      breach.set(0, -100, 0, 0);
      body.group.visible = false;
      for (const c of list) c.set(0, -100, 0, 0);
      if (!e) { last = null; return; }
      body.hero.value.set(run.hero.x, run.hero.y + .85, run.hero.z);
      const t = e.tide, side = t.side;
      if (last !== e) {
        last = e;
        splashX = null;
        way = e.z < (FIELD.z0 + FIELD.z1) / 2 ? -1 : 1;
      }
      if (Math.abs(e.z - e.pz) > .01) way = Math.sign(e.z - e.pz);
      const move = e.state === 'tell' ? e.move : null, tick = run.tick - (e.moveTick ?? 0);
      const back = e.y < FIELD.y ? clamp((e.stateTick + 1) / 15) : 0;
      if (t.out || (back > 0 && back < 1)) {
        body.group.visible = true;
        body.show(e, tick, list, side, back);
      } else if (!back) {
        const press = move === 'cross' ? clamp(tick / (TIDE_HITS.cross - LEAD.lunge)) : move === 'burst' && tick < lungeAt ? tick / lungeAt : move === 'snap' ? clamp(tick / 30) : 0;
        stalk(list, e, side, way, run.tick / 60, press, cut);
      }
      if (move === 'wave') {
        const age = tick - TIDE_HITS.wave;
        // Its crest passes his feet on the low hit, then breaks on the south beach.
        const z = age <= 0 ? THREE.MathUtils.lerp(FIELD.z0, run.hero.z, tick / TIDE_HITS.wave) : run.hero.z + age * .65;
        wave.position.set(CENTER.x, FIELD.y, z);
        wave.visible = z < FIELD.z1;
        wave.material.uniforms.age.value = tick / 60;
      }
      if (move === 'tail') {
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
        foam.mesh.visible = length > 0 && age < 18;
        foam.mesh.position.set(x + side * length * .5, FIELD.y + .085, z);
        foam.mesh.scale.set(side * length, 2.7, 1);
        foam.age.value = clamp((age + 12) / 30);
        foam.press.value = clamp(tick / (TIDE_HITS.tail - 12));
      } else if (t.out) {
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
