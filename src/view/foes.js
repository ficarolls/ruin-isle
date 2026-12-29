// How enemies look and move. The sim says what they do and when; here that becomes a pose you can read.
import * as THREE from 'three';
import { FOES, makeModelFoe } from './castfoes.js';
import { clone } from 'three/addons/utils/SkeletonUtils.js';
import { joinSkins, skinParts } from './batch.js';
import { stone, toon, shared } from './light.js';
import { bonesOf, shape, soften } from './hero.js';
import { smoothstep } from '../geometry.js';
import { fireCuts } from './effects.js';
import { makeShadow } from './shadow.js';
import { disposeMaps, loadMaps, makeColossus } from './colossus.js';
import { byDeadline } from './warm.js';
import { CROWD, makeHorde } from './horde.js';

const ease = (value, goal, rate, dt) => value + (goal - value) * (1 - Math.exp(-rate * dt));
const lerp = (a, b, t) => a + (b - a) * t;
const out = t => 1 - (1 - t) ** 3;
const burnHead = 'uniform float uBurn; uniform float uGone;\n';
const burn = /* glsl */`
outgoingLight += vec3(1.8, .62, .12) * uBurn * smoothstep(.45, .8, vnoise(vAt.xy * 5. + vec2(0., -uTime * 3.)) );
float gone = vnoise(vAt.xy * 7. + vAt.z * 5.); if (gone < uGone) discard; outgoingLight += vec3(2.4, 1.6, .6) * smoothstep(uGone + .12, uGone, gone) * step(.001, uGone);`;
const life = () => ({ uBurn: { value: 0 }, uGone: { value: 0 } });

function makeBlob() {
  const group = new THREE.Group(), body = new THREE.Group(), uniforms = { ...life(), uSquash: { value: 0 } };
  const shell = new THREE.SphereGeometry(1, 30, 20), p = shell.attributes.position;
  // A drop: flat foot, full belly, a curl on top.
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), y = p.getY(i), z = p.getZ(i), up = Math.max(0, y), low = Math.max(0, -y);
    const k = 1 + low * .18 - up * up * .20;
    p.setXYZ(i, x * k + up ** 5 * .16, (y < 0 ? y * .62 : y * (.88 + up ** 6 * .42)) + .62, z * k - up ** 5 * .10);
  }
  shell.computeVertexNormals();
  const skin = toon({
    key: 'blob', head: burnHead, uniforms, color: 0x8a3f8f,
    vertex: 'transformed.xz *= 1. + .035 * sin(uTime * 5. + transformed.y * 5.); ',
    albedo: /* glsl */`
float low = smoothstep(1.5, .1, vAt.y - vFoot);
diffuseColor.rgb = mix(vec3(.50, .20, .52), vec3(.20, .07, .30), low);
float spots = smoothstep(.62, .70, vnoise(vAt.xz * 5. + vAt.y * 3.)); diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.66, .36, .60), spots * .5);`,
    after: /* glsl */`
float edge = 1. - max(dot(n, v), 0.);
outgoingLight += vec3(1.0, .34, .62) * pow(max(dot(-v, uSun), 0.) * .6 + .4, 2.) * pow(edge, 1.6) * .55;       // light comes through the jelly
outgoingLight += (uSunlight * vec3(1.5 / 1.42, 1.2 / 1.06, 1.1 / .68)) * smoothstep(.965, .985, dot(n, normalize(uSun + v * .9)));
` + burn,
    vertexHead: 'varying float vFoot;\n'
  });
  const compile = skin.onBeforeCompile;
  skin.onBeforeCompile = s => { compile(s); s.fragmentShader = 'varying float vFoot;\n' + s.fragmentShader; s.vertexShader = s.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\nvFoot = modelMatrix[3].y;'); };
  const ball = new THREE.Mesh(shell, skin);
  ball.scale.setScalar(.46);
  ball.castShadow = ball.receiveShadow = true;
  body.add(ball);
  const ink = toon({ key: 'ink', color: 0x1b1026 }), white = toon({ key: 'white', color: 0xffe9c9, after: 'outgoingLight *= 1.15;' });
  const eyes = [-1, 1].map(s => {
    const eye = new THREE.Group(), a = new THREE.Mesh(new THREE.SphereGeometry(.088, 14, 10), white), b = new THREE.Mesh(new THREE.SphereGeometry(.052, 12, 8), ink);
    a.scale.set(.9, 1.15, .5);
    b.position.set(0, -.005, .03);
    b.scale.set(.9, 1.15, .6);
    eye.add(a, b);
    eye.position.set(s * .15, .40, .385);
    eye.rotation.y = s * .30;
    const lid = new THREE.Mesh(new THREE.BoxGeometry(.2, .07, .09), skin);
    lid.position.set(0, .082, .03);
    lid.rotation.z = s * .42;
    eye.add(lid);
    body.add(eye);
    return eye;
  });
  group.add(body);
  for (const [material, key] of [[white, 'blob-white'], [ink, 'blob-ink']]) skinParts(group, material, key);   // both eyes, one draw
  let hop = 0, sit = 0, wide = 0;
  return {
    group, materials: [skin],
    update(e, dt, t) {
      const k = e.stateTicks ? Math.min(1, t / e.stateTicks) : 0;
      let squash = Math.sin(shared.uTime.value * 2.4 + e.id) * .04, up = 0, tip = 0;
      const pace = Math.hypot(e.x - e.px, e.z - e.pz) * 60;
      if (e.state === 'move' && pace > .4) {
        hop = (hop + dt * 2.5) % 1;
        up = Math.sin(hop * Math.PI) * .42;
        squash += hop < .12 ? lerp(.30, 0, hop / .12) : hop > .88 ? lerp(0, .30, (hop - .88) / .12) : -.16 * Math.sin(hop * Math.PI);
      } else if (e.state === 'tell') {
        squash = out(Math.min(1, k * 1.3)) * .46 + Math.sin(t * 1.5) * .025 * k;
        tip = -.16 * k;
      } else if (e.state === 'strike') squash = -.30;
      else if (e.state === 'recover') squash = t < 10 ? lerp(.52, 0, t / 10) : Math.sin((t - 10) * .5) * .10 * Math.exp(-(t - 10) * .12);
      else if (e.state === 'flinch') { squash = -.22 * Math.sin(k * Math.PI); tip = -.4 * (1 - k); }
      else if (e.state === 'sleep') squash = .10 + Math.sin(shared.uTime.value * 1.6 + e.id) * .06;
      else if (e.state === 'spawn') { squash = lerp(-.5, 0, out(k)); up = -(1 - out(k)) * .9; }
      else if (e.state === 'dead') squash = .7 * out(Math.min(1, k * 2));
      sit = ease(sit, squash, 30, dt);
      wide = 1 + sit * .62;
      body.scale.set(wide, 1 - sit, wide);
      body.position.y = up;
      body.rotation.x = tip;
      const blink = e.state === 'sleep' ? .16 : Math.sin(shared.uTime.value * .9 + e.id * 2) > .985 ? .1 : e.state === 'tell' ? 1.25 : 1;
      for (const eye of eyes) eye.scale.y = ease(eye.scale.y, blink, 22, dt);
      // The jump of the lunge itself.
      if (e.state === 'tell' && k > .80) body.position.y = Math.sin((k - .80) / .20 * Math.PI) * .75;
    },
    uniforms
  };
}

const RAIDER_SHAPE = { leg: .96, legs: 1.42, arm: .95, arms: 1.22, body: .84, tall: 1.05, head: .74 };
const SHADE_HEAD = burnHead + `
uniform vec3 uFoot;
uniform vec4 uCuts[3];
uniform float uRising;
`;
const SHADE_VERTEX = `
transformed.x += sin(transformed.y * 14. - uTime * 6.) * uGone * .23;
transformed.y += uGone * (.80 + .65 * vnoise(position.xy * 6.));
`;
const SHADE_CLIP = `
vec3 q = vAt - uFoot;
float smoke = vnoise(q.xz * 4. + vec2(q.y * 4.8, -uTime * 1.65));
float edge = 1. - abs(dot(n,v));
if (q.y < (smoke - .13) * uRising * .31 || smoke < uGone * .94 + smoothstep(.71, 1., edge) * .21) discard;
`;
const SHADE_LIGHT = `
outgoingLight = (outgoingLight - glow) * .4 + glow;
outgoingLight += vec3(.12, .09, .26) * pow(edge, 2.) * (.25 + smoke * .7);
for (int i = 0; i < 3; ++i) {
  vec4 cut = uCuts[i];
  float h = q.y - cut.x;
  float across = dot(q.xz, cut.yz);
  float vein = abs(h - across * .64 + (smoke - .5) * .06);
  outgoingLight += vec3(2., .48, .053) * (1. - smoothstep(.012, .068, vein)) * smoothstep(.75, .23, abs(across)) * cut.w;
}
outgoingLight += vec3(.21, .032, .075) * uBurn * smoke;
`;

function makeSmokePool() {
  const power = { value: 0 };
  const material = toon({ key: 'shade-pool', head: 'uniform float uPower; varying vec2 vPool;',
    uniforms: { uPower: power }, vertex: 'vPool = position.xz;',
    albedo: `
float radius = length(vPool), wisps = vnoise(vPool * 7. - uTime * .65);
float skin = uPower * (1. - smoothstep(.42, 1.26, radius));
if (wisps * .72 + hash1(gl_FragCoord.xy) * .2 > skin) discard;
diffuseColor.rgb = vec3(.077, .056, .115) * (.65 + .75 * wisps);
glow = vec3(.13, .14, .23) * smoothstep(.49,.8,wisps) * skin * .65;` });
  const mesh = new THREE.Mesh(new THREE.CircleGeometry(1.26, 40).rotateX(-Math.PI / 2), material);
  mesh.position.y = .065;
  return { mesh, power };
}

function makeWisps(bones, uniforms) {
  const at = [], index = [];
  for (let w = 0; w < 5; w++) {
    const side = w % 2 ? -1 : 1, x = side * (.18 + w * .025), start = at.length / 3;
    for (let j = 0; j <= 8; j++) {
      const t = j / 8, y = t * (.42 + .075 * w), z = -.10 - t * (.13 + w * .027);
      const mid = x + side * t * .12, width = .083 * (1 - t) + .005;
      at.push(mid - width, y, z, mid + width, y, z);
      if (j) { const i = start + j * 2; index.push(i - 2, i, i - 1, i, i + 1, i - 1); }
    }
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(at, 3));
  geometry.setIndex(index);
  geometry.computeVertexNormals();
  const mesh = new THREE.Mesh(geometry, toon({ key: 'shade-wisp', side: THREE.DoubleSide, head: SHADE_HEAD, uniforms,
    vertex: SHADE_VERTEX + `
transformed.x += position.y * sin(uTime * 5. - position.y * 11. + position.z * 13.) * .43;
transformed.z += position.y * cos(uTime * 3.8 - position.y * 13.) * .48;`,
    albedo: SHADE_CLIP + 'if (smoke < .30) discard; diffuseColor.rgb = vec3(.12,.095,.21) * smoke;',
    after: SHADE_LIGHT }));
  mesh.frustumCulled = false;
  bones.chest.add(mesh);
}

function makeRaider(source, parts, shade = false) {
  const group = new THREE.Group(), inner = new THREE.Group(), model = clone(source.scene), uniforms = life();
  const cuts = shade ? Array.from({ length: 3 }, () => new THREE.Vector4()) : null;
  if (shade) Object.assign(uniforms, { uFoot: { value: group.position }, uRising: { value: 0 }, uCuts: { value: cuts } });
  const skin = shade ? toon({ key: 'shade', head: SHADE_HEAD, uniforms, vertex: SHADE_VERTEX,
    albedo: SHADE_CLIP + 'diffuseColor.rgb = mix(vec3(.035, .025, .067), vec3(.135, .105, .24), smoke);',
    after: SHADE_LIGHT }) : toon({ key: 'raider', head: burnHead, uniforms, after: burn, map: source.map,
    albedo: 'float lichen = vnoise(vAt.xy * 6. + vAt.z * 4.); diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.22, .27, .09), smoothstep(.60, .78, lichen) * smoothstep(-.2, .6, n.y) * .8);' });
  const eye = shade ? toon({ key: 'shade-eye', head: SHADE_HEAD + 'varying vec2 vEye;', uniforms,
    vertex: 'vEye = position.xy;' + SHADE_VERTEX,
    albedo: SHADE_CLIP + 'if (abs(vEye.y - 1.641 - (abs(vEye.x) - .17) * .25) > .023) discard;',
    after: 'outgoingLight = vec3(2.3, .48, .085);' }) :
    toon({ key: 'ember', color: 0xff7a3c, after: 'outgoingLight = vec3(2.6, .95, .30);' });
  model.traverse(o => {
    if (!o.isMesh) return;
    o.material = o.name.includes('Eyes') ? eye : skin;
    o.castShadow = !shade && !o.name.includes('Eyes');      // the eyes sit inside the head's shadow
    o.receiveShadow = true;
    o.frustumCulled = false;
  });
  inner.add(model);
  inner.scale.setScalar(.80);
  group.add(inner);
  const bones = bonesOf(model);
  const blade = shade ? stone({ key: 'shade-blade', moss: 0, head: SHADE_HEAD, uniforms, vertex: SHADE_VERTEX,
    albedo: SHADE_CLIP + 'diffuseColor.rgb = vec3(.033, .025, .055);',
    after: 'outgoingLight += vec3(.74, .18, .048) * vStone.b * (.23 + pow(edge, 2.4));' }) :
    stone({ moss: .8, head: burnHead, uniforms: life(), tint: 0xb9b09c });
  const add = (name, bone, place) => {
    const holder = new THREE.Group(), mesh = parts[name].clone();
    mesh.material = blade;
    mesh.castShadow = !shade && name !== 'r_mask';     // the mask lies on the head and its shadow
    mesh.position.sub(new THREE.Vector3(...mesh.userData.origin));
    holder.add(mesh);
    place(holder);
    bones[bone].add(holder);
    return holder;
  };
  add('r_blade', 'handslotr', h => h.scale.setScalar(1.32));
  if (!shade) add('r_mask', 'head', h => { h.position.set(0, .12, 0); h.scale.setScalar(1.14); });
  const pool = shade ? makeSmokePool() : null;
  if (shade) { group.add(pool.mesh); makeWisps(bones, uniforms); }
  const mixer = new THREE.AnimationMixer(model), actions = {};
  for (const clip of source.clips) actions[clip.name] = mixer.clipAction(clip);
  let current = null;
  let cutSlot = 0, lastCut = null;
  const play = (name, fade = .15, once = false) => {
    const next = actions[name];
    if (current === next) return next;
    next.reset();
    next.setLoop(once ? THREE.LoopOnce : THREE.LoopRepeat);
    next.clampWhenFinished = once;
    next.play();
    if (current) next.crossFadeFrom(current, fade, false);
    return current = next;
  };
  return {
    group, materials: [skin, blade], uniforms,
    reset() {
      if (!shade) return;
      for (const cut of cuts) cut.w = 0;
      cutSlot = 0; lastCut = null;
    },
    update(e, dt, t) {
      const pace = Math.hypot(e.x - e.px, e.z - e.pz) * 60, k = e.stateTicks ? Math.min(1, t / e.stateTicks) : 0;
      let action, speed = 1;
      if (e.state === 'tell' || e.state === 'strike' || (e.state === 'recover' && t < 26)) {
        // Raised slowly and held: the blade hangs still for the last part of the warning, then falls.
        action = play('1H_Melee_Attack_Chop', .12, true);
        const length = action.getClip().duration;
        action.time = (e.state === 'tell' ? .40 * out(Math.min(1, k * 1.7)) : e.state === 'strike' ? .5 : lerp(.5, .95, Math.min(1, t / 26))) * length;
        if (e.state === 'tell' && k > .93) action.time = lerp(.40, .52, (k - .93) / .07) * length;
        speed = 0;
      } else if (e.state === 'spawn' && !shade) { action = play('Skeletons_Awaken_Floor', 0, true); action.time = Math.min(1, k) * action.getClip().duration * .98; speed = 0; }
      else if (e.state === 'dead' && !shade) { action = play('Death_A', .08, true); speed = 1.5; }
      else if (e.state === 'flinch') { action = play('Hit_A', .05, true); speed = 1.6; }
      else if (pace > .3) { action = play('Walking_D_Skeletons', .18); speed = .9 + pace * .22; }
      else action = play('Idle_Combat', .2);
      action.timeScale = speed;
      mixer.update(dt);
      shape(bones, RAIDER_SHAPE);
      inner.position.y = .20;
      inner.rotation.x = e.state === 'tell' ? -.10 * k : e.state === 'strike' || e.state === 'recover' ? .18 * Math.max(0, 1 - t / 30) : 0;
      if (shade) {
        const rising = e.state === 'spawn' ? 1 - smoothstep(0, .94, k) : 0;
        uniforms.uRising.value = rising;
        pool.power.value = e.state === 'spawn' ? Math.min(1, k * 12) * (1 - smoothstep(.50, 1, k)) : 0;
        pool.mesh.visible = pool.power.value > 0;
        inner.position.y -= 2.25 * rising;
        if (e.state === 'dead') inner.position.y += k * k * .95;
        for (const cut of cuts) cut.w = Math.max(0, cut.w - dt / 1.25);
        const hit = fireCuts.get(e);
        if (hit && hit !== lastCut) {
          lastCut = hit;
          cuts[cutSlot++ % cuts.length].set(.98 + .15 * hit.index, hit.fz, -hit.fx, 1);
        }
      }
    }
  };
}

function rig(parts, names, material) {
  const made = {};
  for (const [key, name, parent, at] of names) {
    const holder = new THREE.Group(), mesh = parts[name].clone();
    mesh.material = material;
    mesh.castShadow = mesh.receiveShadow = true;
    mesh.position.sub(new THREE.Vector3(...mesh.userData.origin));
    holder.add(mesh);
    holder.position.set(...at);
    holder.userData.home = holder.position.clone();
    (made[parent] ?? made.root ?? (made.root = new THREE.Group())).add(holder);
    made[key] = holder;
  }
  return made;
}

function makeTusker(parts) {
  const uniforms = life(), heat = { value: .25 };
  const skin = stone({ moss: 1.15, carve: heat, head: burnHead, uniforms, after: burn, tint: 0xd8c3b4,
    albedo: 'diffuseColor.rgb = mix(diffuseColor.rgb, vStone.g < .05 ? vec3(.23, .14, .11) : vStone.g > .95 ? vec3(.93, .84, .66) : diffuseColor.rgb, step(vStone.g, .05) + step(.95, vStone.g));' });
  const r = rig(parts, [
    ['body', 't_body', 'root', [0, .86, 0]], ['head', 't_head', 'body', [0, .08, .62]],
    ['fl', 't_leg', 'body', [.30, -.28, .40]], ['fr', 't_leg', 'body', [-.30, -.28, .40]], ['bl', 't_leg', 'body', [.28, -.28, -.48]], ['br', 't_leg', 'body', [-.28, -.28, -.48]]
  ], skin);
  const group = new THREE.Group();
  group.add(r.root);
  r.root.scale.setScalar(1.12);
  const legs = [r.fl, r.fr, r.bl, r.br], leg = [0, 0, 0, 0];
  let stride = 0, low = 0, tilt = 0, shakeHead = 0;
  return {
    group, materials: [skin], uniforms,
    update(e, dt, t) {
      const pace = Math.hypot(e.x - e.px, e.z - e.pz) * 60, k = e.stateTicks ? Math.min(1, t / e.stateTicks) : 0, time = shared.uTime.value;
      stride += dt * (e.state === 'strike' ? 26 : pace * 3.4);
      const swing = e.state === 'strike' ? .95 : Math.min(.6, pace * .25);
      leg[0] = leg[3] = Math.sin(stride) * swing;
      leg[1] = leg[2] = -leg[0];
      let down = 0, nose = 0, roll = 0;
      if (e.state === 'tell') { down = -.13; nose = .42 * out(Math.min(1, k * 2)); leg[0] = Math.sin(t * .42) * .9 * (k > .15 ? 1 : 0); leg[1] = 0; leg[2] = leg[3] = .35; tilt = ease(tilt, .10 - k * .16, 10, dt); }
      else if (e.state === 'strike') { nose = .34; down = Math.abs(Math.sin(stride)) * .12; tilt = ease(tilt, .06, 10, dt); }
      else if (e.state === 'dizzy') { roll = Math.sin(time * 5) * .12; nose = .25 + Math.sin(time * 6.5) * .16; down = -.10; tilt = ease(tilt, 0, 6, dt); }
      else if (e.state === 'spawn') down = -(1 - out(k)) * 1.6;
      else if (e.state === 'dead') { roll = 1.35 * out(Math.min(1, k * 1.8)); down = -.32 * out(Math.min(1, k * 1.8)); }
      else tilt = ease(tilt, 0, 6, dt);
      low = ease(low, down, 18, dt);
      shakeHead = ease(shakeHead, nose, 14, dt);
      r.body.position.y = r.body.userData.home.y + low + Math.sin(time * 2.6) * .015;
      r.body.rotation.set(tilt, 0, roll);
      r.head.rotation.set(shakeHead, e.state === 'dizzy' ? Math.sin(time * 4.4) * .35 : 0, 0);
      for (let i = 0; i < legs.length; i++) legs[i].rotation.x = ease(legs[i].rotation.x, leg[i], 22, dt);
      heat.value = ease(heat.value, e.state === 'tell' ? .5 + k * 1.2 : e.state === 'strike' ? 1.7 : .3, 10, dt);
    }
  };
}

export function makeWarden(parts) {
  const uniforms = life(), carve = { value: 0 }, core = { value: 0 };
  const skin = stone({ moss: 1, carve, head: burnHead, uniforms, after: burn, tint: 0x9c8a86 });
  const heart = toon({ key: 'core', color: 0xffa63a, head: 'uniform float uCore;\n', uniforms: { uCore: core }, after: 'float c = pow(max(dot(n, v), 0.), 1.4); outgoingLight = mix(vec3(.16, .09, .06), vec3(2.1, .98, .25) + vec3(1.4, 1.1, .6) * c, uCore);' });
  const r = rig(parts, [
    ['hips', 'w_hips', 'root', [0, 1.72, 0]], ['chest', 'w_chest', 'hips', [0, .22, 0]], ['core', 'w_core', 'chest', [0, .84, .16]], ['head', 'w_head', 'chest', [0, 1.66, .12]],
    ['ar', 'w_upper_r', 'chest', [-1.10, 1.12, 0]], ['fr', 'w_fore_r', 'ar', [-.12, -.82, 0]], ['al', 'w_upper_l', 'chest', [1.10, 1.12, 0]], ['fl', 'w_fore_l', 'al', [.12, -.82, 0]],
    ['lr', 'w_leg_r', 'hips', [-.38, -.16, 0]], ['ll', 'w_leg_l', 'hips', [.38, -.16, 0]]
  ], skin);
  r.core.children[0].material = heart;
  r.core.children[0].castShadow = false;              // the heart burns inside the chest
  const group = new THREE.Group();
  group.add(r.root);
  r.root.scale.setScalar(.92);
  // Every joint eases to a pose: [hips y, hips rx, hips ry, chest rx, chest ry, head rx, ar rx, ar rz, fr rx, al rx, al rz, fl rx, lr rx, ll rx]
  const REST = [0, .04, 0, .06, 0, .05, .10, -.14, -.25, .10, .14, -.25, 0, 0];
  const P = {
    sit: [-.86, .12, 0, .34, 0, .42, .20, -.05, -.75, .20, .05, -.75, -1.45, -1.45],
    up: [.05, -.12, 0, -.28, 0, -.18, -2.65, -.12, -.40, -2.65, .12, -.40, -.1, .1],
    down: [-.42, .34, 0, .55, 0, .10, -1.05, .10, -.05, -1.05, -.10, -.05, -.55, -.35],
    wind: [-.10, .05, -.65, .05, -.95, .0, -.55, -1.20, -.35, -.35, .55, -.9, -.2, .25],
    swept: [-.20, .12, .60, .16, 1.05, .0, -.75, -.60, -.15, -.55, 1.10, -.3, .3, -.25],
    lift: [.02, -.08, 0, -.16, 0, -.2, -2.2, -.5, -.8, -.1, .45, -.4, 0, 0],
    pound: [-.50, .42, 0, .50, 0, .05, -1.35, -.02, .0, -.2, .55, -.6, -.65, -.25],
    tired: [-.55, .30, 0, .62, 0, .62, -.28, -.10, -.30, -.28, .10, -.30, -.75, -.55],
    fall: [-1.20, .55, .1, .75, 0, .75, -.5, -.6, -.4, -.5, .6, -.4, -1.5, -1.2]
  };
  const now = P.sit.slice(), goal = P.sit.slice();
  const set = (pose, k = 1, from = REST) => { for (let i = 0; i < goal.length; i++) goal[i] = lerp(from[i], pose[i], k); };
  let walk = 0, rate = 9;
  return {
    group, materials: [skin], uniforms,
    update(e, dt, t) {
      const k = e.stateTicks ? Math.min(1, t / e.stateTicks) : 0, time = shared.uTime.value, pace = Math.hypot(e.x - e.px, e.z - e.pz) * 60;
      rate = 9;
      let tremble = 0, open = .10, eyes = .9;
      if (e.state === 'wake') { set(P.sit, 1 - smoothstep(.35, .95, k)); rate = 6; tremble = k < .55 ? .022 : .008; eyes = smoothstep(.15, .5, k); open = eyes * .6; if (k > .72) set(P.up, .55 * Math.sin((k - .72) / .28 * Math.PI)); }
      else if (e.state === 'tell' && e.move === 'slam') { set(P.up, out(Math.min(1, k * 1.5))); if (k > .90) { set(P.down); rate = 40; } else tremble = k * .012; }
      else if (e.state === 'tell' && e.move === 'sweep') { set(P.wind, out(Math.min(1, k * 1.5))); if (k > .90) { set(P.swept); rate = 34; } }
      else if (e.state === 'tell') { set(P.lift, out(Math.min(1, k * 1.5))); if (k > .90) { set(P.pound); rate = 40; } }
      else if (e.state === 'strike') { set(e.move === 'sweep' ? P.swept : e.move === 'slam' ? P.down : P.pound); rate = 30; }
      else if (e.state === 'recover') { const p = e.move === 'sweep' ? P.swept : e.move === 'slam' ? P.down : P.pound; set(p, 1 - smoothstep(.35, 1, k)); }
      else if (e.state === 'tired') { set(P.tired); goal[3] += Math.sin(time * 5.2) * .07; open = 1; eyes = .25; rate = 7; }
      else if (e.state === 'dead') { set(P.fall); rate = 6; open = 1 - k; eyes = 0; tremble = .02 * (1 - k); }
      else {
        set(REST);
        walk += dt * pace * 2.6;
        const s = Math.sin(walk), w = Math.min(1, pace / 1.5);
        goal[12] = s * .55 * w; goal[13] = -s * .55 * w; goal[6] += -s * .35 * w; goal[9] += s * .35 * w; goal[0] = Math.abs(Math.cos(walk)) * .07 * w; goal[2] = s * .10 * w; goal[4] = -s * .16 * w;
      }
      const a = 1 - Math.exp(-rate * dt);
      for (let i = 0; i < now.length; i++) now[i] += (goal[i] - now[i]) * a;
      const j = tremble ? Math.sin(time * 83) * tremble : 0;
      r.hips.position.y = 1.72 + now[0];
      r.hips.position.x = j;
      r.hips.rotation.set(now[1], now[2], 0);
      r.chest.rotation.set(now[3], now[4], j);
      r.head.rotation.set(now[5], -now[4] * .6, 0);
      r.ar.rotation.set(now[6], 0, now[7]);
      r.fr.rotation.x = now[8];
      r.al.rotation.set(now[9], 0, now[10]);
      r.fl.rotation.x = now[11];
      r.lr.rotation.x = now[12] - now[1];
      r.ll.rotation.x = now[13] - now[1];
      core.value = ease(core.value, open, 9, dt);
      carve.value = ease(carve.value, e.state === 'tired' ? .15 : eyes, 7, dt);
      r.core.scale.setScalar(1 + core.value * .12 * (1 + Math.sin(time * 6)));
    }
  };
}

/**
 * A guardian with no body of its own yet (the trial, a guardian whose model is still being made): a plain giant of
 * stone, its fists up in the warning of a move and down as it lands, on its knee when stunned, bowed when awake.
 * Each place gives its guardian its real body; this one only keeps the fight visible.
 */
function scaledStandIn(k) {
  const f = makeStandIn();
  f.group.scale.setScalar(k);
  return f;
}
function makeStandIn() {
  const uniforms = life(), carve = { value: 0 };
  const skin = stone({ moss: 0, carve, head: burnHead, uniforms, after: burn, tint: 0x8f8a86 });
  const part = (x, y, z, at, parent) => {
    const m = new THREE.Mesh(new THREE.BoxGeometry(x, y, z), skin);
    m.castShadow = m.receiveShadow = true;
    const joint = new THREE.Group();
    joint.position.set(...at);
    m.position.y = -y / 2;
    joint.add(m);
    parent.add(joint);
    return joint;
  };
  const group = new THREE.Group(), hips = new THREE.Group();
  group.add(hips);
  hips.position.y = 1.3;
  const body = part(1.3, 1.5, .8, [0, 1.5, 0], hips);
  body.children[0].position.y = .75;
  part(.6, .55, .55, [0, 1.6, .05], body).children[0].position.y = .3;
  const arms = [-1, 1].map(side => part(.42, 1.4, .42, [side * .85, 1.35, 0], body));
  const legs = [-1, 1].map(side => part(.5, 1.3, .5, [side * .35, 0, 0], hips));
  let raise = 0, bow = 0, kneel = 0, thrown = 0, shove = 0;
  return {
    group, materials: [skin], uniforms,
    update(e, dt, t, run) {
      const k = e.stateTicks ? Math.min(1, e.stateTick / e.stateTicks) : 0;
      raise = ease(raise, e.state === 'tell' ? (k < .6 ? 1 : -.2) : 0, e.state === 'tell' && k >= .6 ? 30 : 8, dt);
      kneel = ease(kneel, e.state === 'stun' || e.state === 'shift' ? 1 : 0, 6, dt);
      bow = ease(bow, e.state === 'awake' ? 1 : e.state === 'open' ? .5 : 0, 4, dt);
      // Countered: thrown open at once, arms flung wide, body back; it eases back over its opening.
      thrown = e.countered && e.state === 'open' ? (thrown < .5 ? 1 : ease(thrown, .6, 3, dt)) : ease(thrown, 0, 6, dt);
      arms.forEach((a, i) => a.rotation.set(-2.4 * raise * (1 - thrown) - .4 * thrown, 0, (i ? -1 : 1) * 1.5 * thrown));
      hips.position.y = 1.3 - .55 * kneel;
      legs[0].rotation.x = -1.2 * kneel;
      // Shrugging a masher off: a sharp shove of both arms forward and the body behind it.
      const shoving = run && e.shrugAt !== undefined && run.tick - e.shrugAt < 24;
      shove = shoving ? (run.tick - e.shrugAt < 4 ? 1 : ease(shove, 0, 5, dt)) : ease(shove, 0, 8, dt);
      if (shove > .01) arms.forEach(a => { a.rotation.x = -1.5 * shove; a.rotation.z *= 1 - shove; });
      body.rotation.x = .5 * bow + .2 * kneel - .45 * thrown + .35 * shove;
      carve.value = ease(carve.value, e.state === 'awake' ? 1 : .3, 4, dt);
    }
  };
}

// A fighter of rigid parts is drawn as one skinned mesh: a draw for each part costs a phone more than the parts' triangles.
const joined = (foe, key) => (skinParts(foe.group, foe.materials[0], key), foe);

// The larger the body, the weaker its flash: a white giant would light the whole screen.
const FLASH = { warden: .42, shadow: .012, guardian: .35 };
function flashOf(f, e, real, run) {
  if (f.flash) return f.flash(e, run, real);
  const flash = e.flash < 4 ? FLASH[e.type] ?? .9 : 0;
  for (const m of f.materials) m.userData.uniforms.uFlash.value = ease(m.userData.uniforms.uFlash.value, flash, flash ? 60 : 20, real);
}

export async function makeFoes({ kinds, parts, files, ground, cue, stage, effects, hammer, spear }, breathe) {
  const group = new THREE.Group(), live = new Map(), spare = {};
  let source;
  if (kinds.raider || kinds.shade) {
    const raider = files.raider, geometries = new Set();
    let map;
    raider.scene.traverse(o => {
      if (o.isMesh) { map ??= o.material.map; geometries.add(o.geometry); }
    });
    for (const geometry of geometries) await soften(geometry, breathe);
    joinSkins(raider.scene);
    source = { scene: raider.scene, map, clips: raider.animations };
  }
  const meshes = { ...parts };
  for (const file of Object.values(files)) file.scene.traverse(o => { if (o.isMesh) meshes[o.name] ??= o; });
  const make = { blob: makeBlob, raider: () => makeRaider(source, meshes), tusker: () => joined(makeTusker(meshes), 'tusker'), warden: () => joined(makeWarden(meshes), 'warden'),
    shade: () => makeRaider(source, meshes, true), shadow: () => makeShadow(files.shadow, ground, cue, hammer, effects, spear),
    colossus: (body = files['guardian-body']) => makeColossus(body, stage.guardian, effects, hammer), guardian: makeStandIn,
    // The cave's blind (isle-cave) stand as blots until their models' files come (castfoes.js, isle-cast-2).
    ringer: makeBlob, digger: makeBlob,
    // The forest's foes until their models come (isle-cast-2): the stand-in of boxes, small for the thornling, tall
    // for the pretender.
    thornling: () => scaledStandIn(.45), pretender: () => scaledStandIn(1.5),
    // The isle's foes and guardians with models of their own (castfoes.js), where their files are loaded.
    ...Object.fromEntries(Object.entries(FOES).filter(([, f]) => files[f.file]).map(([name, f]) => [name, () => makeModelFoe(name, files[f.file])])) };
  // A guardian with a model of its own is drawn by it; any other by the stand-in of boxes.
  const kindOf = e => e.type === 'guardian' && make[e.guard] ? e.guard : e.type;
  function makeBody(type) {
    const f = make[type]();
    f.type = type;
    group.add(f.group);
    if (f.world) group.add(f.world);
    return f;
  }
  let disposed = false, attaching = null, attached = null, mapsLoad = null, mapsChoice = null;
  // Bodies built from a later file, in the group (so a warm-up can draw them unseen) but not yet in the pool.
  const waiting = [];
  // The blocks that landed, kept apart from any body: a guardian not yet drawn (his file still on the wire, or his body
  // still being readied) shows their craters when he comes. [event, the run's guardian story]
  const landed = [];
  // The crowd is not a pool of bodies: it is one mesh of instances.
  const horde = CROWD.some(type => kinds[type]) ? makeHorde(files.husk, CROWD.reduce((sum, type) => sum + (kinds[type] ?? 0), 0), ground) : null;
  if (horde) group.add(horde.mesh);
  for (const [type, count] of Object.entries(kinds)) {
    if (CROWD.includes(type)) continue;
    spare[type] = [];
    // The guardian's body ships in its own file, after the first picture; its bodies join the pool with it (attach).
    if (type === 'colossus' && !files['guardian-body']) continue;
    for (let i = 0; i < count; i++) {
      await breathe();
      const f = makeBody(type);
      f.group.visible = false;
      if (f.world) f.world.visible = false;
      spare[type].push(f);
    }
  }
  // The run each body was last drawn for: only the same run's corpse hands its body to the ruin.
  const seen = new Set(), drewRun = new WeakMap();
  function park(id, f) {
    f.group.visible = false;
    f.reset?.();
    if (f.world) f.world.visible = false;
    spare[f.type].push(f);
    live.delete(id);
  }
  return {
    group, live,
    /**
     * A file that came after the first picture: the bodies made from it are built aside, all at once, and wait hidden
     * in the group, out of the pool, until `publish`: no picture draws one before it is readied. Asking again gives the
     * same bodies; a pool disposed meanwhile takes none of them.
     */
    attach(name, file, wait = async () => {}) {
      if (name !== 'guardian-body' || !kinds.colossus || files['guardian-body']) return Promise.resolve([]);
      return attaching ??= (async () => {
        const made = [];
        try {
          for (let i = 0; i < kinds.colossus; i++) {
            await wait();
            if (disposed) break;
            const f = make.colossus(file);
            f.type = 'colossus';
            f.group.visible = false;
            if (f.world) f.world.visible = false;
            made.push(f);
          }
        } catch (error) {
          for (const f of made) f.dispose?.();
          attaching = null;
          throw error;
        }
        if (disposed) { for (const f of made) f.dispose?.(); return []; }
        for (const f of made) { group.add(f.group); if (f.world) group.add(f.world); waiting.push(f); }
        attached = file;
        return made;
      })();
    },
    /** The attached bodies join the pool: from the next picture on a guardian of the rules takes one. */
    publish(made) {
      if (disposed || !attached) return;
      for (const f of made) {
        const at = waiting.indexOf(f);
        if (at < 0) continue;
        waiting.splice(at, 1);
        spare.colossus.push(f);
      }
      files['guardian-body'] = attached;
    },
    /** Starts the download of the guardian's optional maps, once; a failure is null. */
    fetchMaps(load) {
      if (mapsChoice) return mapsChoice;
      return mapsLoad ??= kinds.colossus ? loadMaps(!!stage.guardian?.phone, load) : Promise.resolve(null);
    },
    /**
     * Mapped or plain stone, chosen once: maps that come after `ms` are thrown away, never put on a body. Only the
     * choice is kept; the download itself is let go once chosen.
     */
    chooseMaps(ms) {
      return mapsChoice ??= byDeadline(this.fetchMaps(), ms, disposeMaps).then(maps => { mapsLoad = null; return maps; });
    },
    dispose() {
      disposed = true;
      // A download nobody chose yet is let go when it comes.
      if (mapsLoad && !mapsChoice) mapsLoad.then(disposeMaps);
      mapsLoad = null;
      landed.length = 0;
      for (const f of [...(spare.colossus ?? []), ...waiting, ...live.values()]) f.dispose?.();
    },
    reset() {
      for (const [id, f] of live) park(id, f);
      horde?.reset();
    },
    event(e, run) {
      if (e.type === 'blockLand' && e.enemyType === 'colossus') {
        landed.push([e, run.story.guardian]);
        if (landed.length > 8) landed.shift();
      }
      for (const f of live.values()) f.event?.(e, run);
    },
    update(run, mix, dt, real, camera) {
      seen.clear();
      // The finished statue is stone scenery even after the rules have removed its corpse.
      const ruin = stage.guardian?.ruin?.(run);
      for (const e of run.enemies) seen.add(e.id);
      if (ruin) seen.add(ruin.id);
      // The rules' corpse becomes the ruin: its body goes on as it is, never reset, so the stones broken off him (the
      // forearm left standing in the floor, the slabs) stay where they lie instead of falling again from his kneel.
      if (ruin && !live.has(ruin.id)) for (const [id, f] of live) if (f.type === ruin.type && !seen.has(id) && drewRun.get(f) === run) { live.delete(id); live.set(ruin.id, f); break; }
      for (const [id, f] of live) if (!seen.has(id)) park(id, f);
      horde?.update(run, mix, dt);
      for (let i = 0; i < run.enemies.length + Number(!!ruin); i++) {
        const e = run.enemies[i] ?? ruin;
        if (horde && CROWD.includes(e.type)) continue;
        // Their stages pose these guardians with the moving ground or water around them.
        if (e.guard === 'antler' || e.guard === 'listener' || e.guard === 'tide' || run.level === 'summit' && e.guardian) continue;
        let f = live.get(e.id);
        if (!f) {
          // A guardian's stand-in is made when the fight comes: no place keeps one ready.
          const kind = kindOf(e);
          if (e.type === 'guardian' && !spare[kind]?.length) (spare[kind] ??= []).push(makeBody(kind));
          f = spare[kind]?.pop();
          // A guardian whose body file has not come yet stays unseen for those frames; the rules go on.
          if (!f && e.type === 'colossus' && !files['guardian-body']) continue;
          if (!f) throw new Error(`Foe pool ran out of ${kind}`);
          f.group.visible = true;
          if (f.world) f.world.visible = true;
          live.set(e.id, f);
          f.yaw = Math.atan2(e.fx, e.fz);
          // A guardian drawn for the first time in this fight takes the blocks that landed before (it skips doubles).
          if (e.type === 'colossus') for (const [ev, story] of landed) if (story === run.story.guardian) f.event?.(ev, run);
        }
        const x = lerp(e.px, e.x, mix), z = lerp(e.pz, e.z, mix);
        const goal = Math.atan2(e.fx, e.fz), d = Math.atan2(Math.sin(goal - f.yaw), Math.cos(goal - f.yaw));
        // The guardian's turns are whole steps of his clips: the picture takes the rules' facing as it is.
        if (e.type === 'colossus') {
          const g = e.gait?.at >= run.tick - 1 ? e.gait : null;
          f.yaw = g ? g.pyaw + Math.atan2(Math.sin(goal - g.pyaw), Math.cos(goal - g.pyaw)) * mix : goal;
        }
        else f.yaw += d * (1 - Math.exp(-(e.type === 'warden' ? 7 : e.type === 'shadow' ? 9 : 13) * dt));
        // On the isle a foe stands at its own height (on a deck, a bridge), not on the land under it; the colossus on its stage.
        f.group.position.set(x, e.type === 'colossus' ? stage.guardian.y : (e.y ?? ground(x, z) ?? f.group.position.y) + (e.lift ?? 0), z);
        f.group.rotation.y = f.yaw;
        f.x = x; f.z = z;
        f.updateMaps?.(real);
        drewRun.set(f, run);
        f.update(e, dt, e.stateTick + mix, run, camera);
        if (e.type === 'colossus') continue; // its own struck piece lights, never the shared stone
        if (e.type === 'shadow') { flashOf(f, e, real, run); continue; }
        f.uniforms.uBurn.value = ease(f.uniforms.uBurn.value, e.burn > 0 ? 1 : 0, 8, dt);
        f.uniforms.uGone.value = e.state === 'dead' ? smoothstep(e.type === 'warden' || e.type === 'guardian' ? .55 : .35, 1, (e.stateTick + mix) / e.stateTicks) * 1.05 : 0;
        flashOf(f, e, real, run);
      }
      // The guardian's maps can finish fading while he is still offstage.
      for (const f of spare.colossus ?? []) f.updateMaps(real);
      for (const f of waiting) f.updateMaps(real);
    }
  };
}
