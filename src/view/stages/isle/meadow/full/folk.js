// The meadow's folk in the picture (rules: src/levels/isle/meadow/folk.js): Granny Odd by her garden, grey stone
// until the fire wakes her; her straw hive, carried in Tavi's arms or lying where it fell, its bees; Nib crouched in
// the thicket's lee; the goat on the crag's path. Models of isle-cast (granny.glb, nib.glb, goat.glb).
import * as THREE from 'three';
import { clone } from 'three/addons/utils/SkeletonUtils.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { GRANNY, HIVE_HOME, NIB, goatAt } from '../../../../../levels/isle/meadow/folk.js';
import { ground } from './land.js';

// Asleep in the ash a body is stone: its colours go to a pale grey, as a statue's.
const STILL = /* glsl */`diffuseColor.rgb = mix(diffuseColor.rgb, vec3(dot(diffuseColor.rgb, vec3(.3, .59, .11)) * .55 + .3), uStill);`;

/** A model of the cast, skinned and posed by clip: `play(name, rate)` cross-fades to it; `still` turns it to stone. */
function body(toon, gltf, name, glow = null) {
  const tall = gltf.scene.userData?.[name]?.tall ?? 1, uniforms = { uStill: { value: 0 } };
  const model = clone(gltf.scene), group = new THREE.Group(), turn = new THREE.Group();
  model.traverse(o => {
    if (!o.isMesh) return;
    o.material = toon({ key: `folk-${name}-${o.material.name}`, map: o.material.map, color: o.material.map ? 0xffffff : o.material.color,
      fade: true, uniforms, head: 'uniform float uStill;\n' + (glow?.head ?? ''), vertexHead: glow?.vertexHead ?? '', vertex: glow?.vertex ?? '',
      albedo: STILL + (glow?.albedo ?? '') });
    o.castShadow = true;
    // Culled by a sphere wide enough for every clip it plays: far off (Granny 125 m below the crag's top) it is drawn
    // neither in the picture nor in the sun's shadow box, which only reaches some 30 m round Tavi.
    if (o.isSkinnedMesh) {
      if (!o.geometry.boundingSphere) o.geometry.computeBoundingSphere();
      o.boundingSphere = o.geometry.boundingSphere.clone();
      o.boundingSphere.radius = o.boundingSphere.radius * 1.6 + .5;
    } else o.frustumCulled = false;
  });
  model.rotation.y = -Math.PI / 2;                       // the models look down +X, the game down +Z
  turn.add(model);
  turn.scale.setScalar(tall);
  group.add(turn);
  const mixer = new THREE.AnimationMixer(model), clips = Object.fromEntries(gltf.animations.map(c => [c.name, c]));
  let now = null;
  return {
    group, uniforms,
    play(clip, rate = 1, once = false) {
      const c = clips[clip];
      if (!c) return;
      const action = mixer.clipAction(c);
      action.timeScale = rate;
      if (now === action) return;
      action.reset();
      action.setLoop(once ? THREE.LoopOnce : THREE.LoopRepeat, Infinity);
      action.clampWhenFinished = once;
      action.play();
      if (now) action.crossFadeFrom(now, .25, false);
      now = action;
    },
    update(dt) { mixer.update(dt); },
    fade(v) { model.traverse(o => { if (o.isMesh && o.material.userData.uniforms.uFade) o.material.userData.uniforms.uFade.value = v; }); }
  };
}

/** A skep of straw: coils narrowing to a round top, a dark door at its foot. */
function skep(toon) {
  const pts = [];
  for (let i = 0; i <= 14; i++) {
    const t = i / 14, r = .3 * Math.sqrt(Math.max(0, 1 - t * t * .92)) + .01;
    pts.push(new THREE.Vector2(r + .012 * Math.sin(t * Math.PI * 14), t * .5));
  }
  const g = new THREE.LatheGeometry(pts, 16);
  const m = new THREE.Mesh(g, toon({ key: 'folk-skep', albedo: /* glsl */`
float coil = .5 + .5 * sin(vAt.y * 88.);
diffuseColor.rgb = mix(vec3(.55, .40, .18), vec3(.80, .64, .32), coil) * (.85 + .2 * vnoise(vAt.xz * 30.));` }));
  m.castShadow = true;
  const door = new THREE.Mesh(new THREE.CircleGeometry(.06, 10), new THREE.MeshBasicMaterial({ color: 0x120c08 }));
  door.position.set(0, .06, .285);
  const hive = new THREE.Group();
  hive.add(m, door);
  return hive;
}

/** The bees: small warm specks round a point, buzzing wide when angry. One draw. */
function swarm() {
  const N = 48, geo = new THREE.BufferGeometry(), pos = new Float32Array(N * 3), seed = new Float32Array(N);
  for (let i = 0; i < N; i++) seed[i] = i * 7.31 % 1;
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  geo.setAttribute('seed', new THREE.BufferAttribute(seed, 1));
  const uniforms = { uTime: { value: 0 }, uAt: { value: new THREE.Vector3() }, uWide: { value: .4 }, uCount: { value: 0 } };
  const points = new THREE.Points(geo, new THREE.ShaderMaterial({
    uniforms, transparent: true, depthWrite: false,
    vertexShader: /* glsl */`
attribute float seed; uniform float uTime, uWide, uCount; uniform vec3 uAt; varying float vOn;
void main() {
  float a = seed * 40. + uTime * (3. + seed * 4.), b = seed * 17. + uTime * (2.1 + seed * 2.);
  vec3 p = uAt + vec3(sin(a) * cos(b * .7), sin(b) * .6, cos(a * 1.3)) * uWide * (.4 + seed);
  vOn = step(seed * 48., uCount);
  vec4 view = modelViewMatrix * vec4(p, 1.);
  gl_Position = projectionMatrix * view;
  gl_PointSize = vOn * clamp(70. / -view.z, 1.5, 4.);
}`,
    fragmentShader: 'varying float vOn; void main() { if (vOn < .5 || length(gl_PointCoord - .5) > .5) discard; gl_FragColor = vec4(.16, .12, .05, 1.); }'
  }));
  points.frustumCulled = false;
  return { points, uniforms };
}

export function makeFolk(kit, files) {
  const { toon } = kit, group = new THREE.Group();
  const granny = files.granny && body(toon, files.granny, 'granny');
  // Nib's big eyes glow lilac from inside (as src/lab/cast.js shows him): the first thing one sees of him.
  const nib = files.nib && body(toon, files.nib, 'nib', {
    head: 'varying float vEyes;\n', vertexHead: 'attribute float _eyes;\n', vertex: 'vEyes = _eyes;\n',
    albedo: 'glow += vEyes * smoothstep(.04, .14, diffuseColor.b - diffuseColor.g) * vec3(.9, .5, 1.6) * 1.4;'
  });
  const goat = files.goat && body(toon, files.goat, 'goat');
  const hive = skep(toon), bees = swarm();
  // Her garden: the empty stand where the hive belongs.
  const stand = new THREE.Mesh(new THREE.CylinderGeometry(.34, .4, .5, 8), toon({ key: 'folk-stand', albedo: 'diffuseColor.rgb = vec3(.42, .32, .22) * (.85 + .2 * vnoise(vAt.xz * 9.));' }));
  stand.position.set(HIVE_HOME.x, GRANNY.y + .25, HIVE_HOME.z);
  stand.castShadow = true;
  // A stool beside her, and the root that leans over Nib's clearing.
  const wood = toon({ key: 'folk-wood', albedo: 'diffuseColor.rgb = vec3(.36, .25, .16) * (.8 + .3 * vnoise(vAt.xz * 7. + vAt.y * 3.));' });
  // Its seat and three legs are one mesh: four draws, and four more for their shadows, were one each.
  const parts = [new THREE.CylinderGeometry(.24, .24, .07, 10).translate(0, .42, 0)];
  for (let i = 0; i < 3; i++) {
    const a = i / 3 * Math.PI * 2;
    parts.push(new THREE.CylinderGeometry(.03, .035, .42, 5).translate(Math.cos(a) * .15, .21, Math.sin(a) * .15));
  }
  const stool = new THREE.Mesh(mergeGeometries(parts), wood);
  for (const g of parts) g.dispose();
  stool.position.set(GRANNY.x - 1.1, GRANNY.y, GRANNY.z + .5);
  stool.castShadow = true;
  const rootCurve = new THREE.CatmullRomCurve3([[-1.6, -.2, .9], [-.9, .7, .5], [0, 1.25, 0], [.9, .9, -.6], [1.7, -.1, -1]].map(([x, y, z]) => new THREE.Vector3(NIB.x + x, (ground(NIB.x, NIB.z) ?? 4.7) + y, NIB.z + z)));
  const root = new THREE.Mesh(new THREE.TubeGeometry(rootCurve, 24, .16, 7), toon({ key: 'folk-root', albedo: 'diffuseColor.rgb = mix(vec3(.18, .13, .10), vec3(.34, .26, .18), vnoise(vAt.xz * 5. + vAt.y * 8.));' }));
  root.castShadow = true;
  group.add(hive, bees.points, stand, stool, root);
  if (granny) { granny.group.position.set(GRANNY.x, GRANNY.y, GRANNY.z); granny.group.rotation.y = Math.atan2(GRANNY.fx, GRANNY.fz); group.add(granny.group); }
  if (nib) { nib.group.position.set(NIB.x, ground(NIB.x, NIB.z) ?? 4.7, NIB.z); group.add(nib.group); }
  if (goat) group.add(goat.group);
  let waveAt = -1, buttAt = -1, scrapeAt = -1, last = null, gone = 0;

  return {
    group,
    event(e) {
      if (e.type === 'nib' && e.state === 'wave') waveAt = 0;
      // Its warning: head down, a hoof scraping twice; then the butt.
      if (e.type === 'goat' && e.state === 'tell') { scrapeAt = 0; buttAt = -1; }
      if (e.type === 'goat' && e.state === 'butt') { buttAt = 0; scrapeAt = -1; }
    },
    update(run, { dt, time }) {
      const story = run.story, folk = run.friends ?? {}, hero = run.hero;
      const lit = run.lit?.includes('meadow');
      // Granny: stone until the fire; then she talks to whoever comes near, and huffs at a dropped hive.
      if (granny) {
        granny.uniforms.uStill.value = lit ? Math.max(0, granny.uniforms.uStill.value - dt * .6) : 1;
        const near = Math.hypot(hero.x - GRANNY.x, hero.z - GRANNY.z) < 6;
        granny.play(!lit ? 'Idle' : story.hive?.state === 'angry' ? 'Huff' : near ? 'Talk' : 'Idle', lit ? 1 : 0);
        granny.update(dt);
      }
      // The hive: in his arms, where it lies, or home on its stand.
      const h = story.hive;
      if (h) {
        if (h.state === 'carried') hive.position.set(hero.x + hero.fx * .42, hero.y + .78, hero.z + hero.fz * .42);
        else if (h.state === 'home') hive.position.set(HIVE_HOME.x, GRANNY.y + .5, HIVE_HOME.z);
        else hive.position.set(h.x, h.y, h.z);
        hive.rotation.y = h.state === 'carried' ? Math.atan2(hero.fx, hero.fz) : 0;
        bees.uniforms.uTime.value = time;
        const angry = h.state === 'angry';
        bees.uniforms.uAt.value.set(angry ? h.bx : hive.position.x, angry ? h.by : hive.position.y + .5, angry ? h.bz : hive.position.z);
        bees.uniforms.uWide.value = angry ? 1.3 : .45;
        bees.uniforms.uCount.value = !lit ? 0 : angry ? 48 : h.state === 'home' ? 18 : 8;
      }
      // Nib: hides, waves once to one who leaves him be, then peeks; struck, he goes to dust.
      if (nib) {
        if (folk.nib === 'gone') { if (gone < 1) { gone = Math.min(1, gone + dt * 1.5); nib.fade(1 - gone); nib.group.visible = gone < 1; } }
        else if (gone > 0) { gone = 0; nib.fade(1); nib.group.visible = true; }
        else {
          const dx = hero.x - NIB.x, dz = hero.z - NIB.z;
          nib.group.rotation.y = Math.atan2(dx, dz);
          // From afar he watches, eyes first; closer he hides; one who comes to him and leaves him be is waved at.
          const d = Math.hypot(dx, dz);
          if (waveAt >= 0) { waveAt += dt; nib.play('Wave', 1, true); if (waveAt > 2.4) waveAt = -1; }
          else nib.play(story.nib?.waved || d > 7 ? 'Peek' : 'Hide');
        }
        if (gone < 1) nib.update(dt);
      }
      // The goat: where the rules walk it, turned along its way; head down to butt.
      if (goat && story.goat) {
        const g = story.goat, at = goatAt(g.s);
        goat.group.position.set(at.x, at.y, at.z);
        goat.group.rotation.y = Math.atan2(at.fx * g.dir, at.fz * g.dir);
        const moving = last !== null && Math.abs(g.s - last) > 1e-4;
        last = g.s;
        if (buttAt >= 0) { buttAt += dt; goat.play('Butt', 1.2, true); if (buttAt > 1.1) buttAt = -1; }
        else if (scrapeAt >= 0) { scrapeAt += dt; goat.play('Graze', 2.4); if (scrapeAt > 1.2) scrapeAt = -1; }
        else goat.play(moving ? 'Trot' : g.wait ? 'Graze' : 'Look', moving ? .8 : 1);
        goat.update(dt);
      }
    }
  };
}
