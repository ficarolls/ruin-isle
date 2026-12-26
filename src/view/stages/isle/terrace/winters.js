// Memory 2's picture on the terrace, in plain blocks for now (isle-hunt, step B): snow on the floor and falling, the
// hall's warm door behind Halden, the gate the keepers leave by with its two leaves, the three keepers with their bags,
// Orrin's wooden shield over his head and the snow it drops on him, the four bowls he lights. Its own hour: the
// memory's old gold in the door and the bowls against a blue winter dusk.
import * as THREE from 'three';
import { TERRACE } from '../../../../levels/isle/terrace/index.js';
import { KEEPERS, keeperAt, wintersFrame } from '../../../../levels/isle/terrace/winters.js';

/** The winter dusk: the memory's light (passed in) turned blue, the warm left only in the door and the bowls. */
export function winterHour(memory, toward) {
  return {
    ...memory,
    // The sun low before Halden, beyond the gate, through the columns: a cold sky with a warm rim at the sea.
    sun: [toward.x * .96, .07, toward.z * .96],
    skyTop: [.05, .07, .18], middleAway: [.16, .20, .36], middleSun: [.50, .38, .42],
    horizonAway: [.38, .42, .60], horizonSun: [1.0, .62, .45], discColor: [2.4, 1.4, .8],
    sunlight: [.62, .52, .48], skylight: [.30, .38, .62], bounce: [.20, .22, .30], side: [.34, .36, .52],
    haloColor: [.9, .7, .5], halo: [8, .03, 70, .1],
    clouds: { ...memory.clouds, hotSun: [.8, .72, .7], tint: [.78, .84, 1.0] },
    airDensity: [.006, 1.6, .7, 1], moteColor: [1.4, 1.5, 1.8]
  };
}

const CLOAKS = { moss: [.30, .38, .22], slate: [.30, .34, .40], ochre: [.58, .42, .18] };

export function buildWinters({ toon }) {
  const group = new THREE.Group();
  group.visible = false;
  const f = wintersFrame(), y0 = TERRACE.y, yaw = v => Math.atan2(v.x, v.z);
  const stone = toon({ key: 'winter-stone', albedo: 'diffuseColor.rgb = vec3(.56, .52, .50);' });
  const wood = toon({ key: 'winter-wood', albedo: 'diffuseColor.rgb = vec3(.36, .24, .14);' });
  const snowMat = toon({ key: 'winter-snow', albedo: 'diffuseColor.rgb = vec3(.86, .90, .98);' });
  const warm = new THREE.MeshBasicMaterial({ color: new THREE.Color(2.2, 1.3, .5) });

  // Snow lies on the floor: a thin disc over it.
  const snow = new THREE.Mesh(new THREE.CylinderGeometry(TERRACE.r - .05, TERRACE.r - .05, .04, 48), snowMat);
  snow.position.set(TERRACE.x, y0 + .02, TERRACE.z);
  snow.receiveShadow = true;
  group.add(snow);

  // The hall's door behind Halden: a dark stone frame with warm light in it.
  const door = new THREE.Group();
  door.add(new THREE.Mesh(new THREE.BoxGeometry(3.4, 4.6, .6).translate(0, 2.3, 0), stone));
  const light = new THREE.Mesh(new THREE.PlaneGeometry(2.2, 3.4).translate(0, 1.7, .31), warm);
  door.add(light);
  const out0 = Math.hypot(f.hall.x - TERRACE.x, f.hall.z - TERRACE.z);
  const back = { x: TERRACE.x + (f.hall.x - TERRACE.x) / out0 * (TERRACE.r + .6), z: TERRACE.z + (f.hall.z - TERRACE.z) / out0 * (TERRACE.r + .6) };
  door.position.set(back.x, y0, back.z);
  door.rotation.y = Math.atan2(TERRACE.x - back.x, TERRACE.z - back.z);
  group.add(door);

  // The gate in the balustrade: two posts, a lintel, two leaves that swing shut.
  const gate = new THREE.Group(), out = { x: f.out.x - f.gate.x, z: f.out.z - f.gate.z }, side = Math.hypot(out.x, out.z);
  const across = { x: -out.z / side, z: out.x / side };
  for (const s of [-1, 1]) {
    const post = new THREE.Mesh(new THREE.BoxGeometry(.5, 3.2, .5).translate(0, 1.6, 0), stone);
    post.position.set(across.x * s * 1.1, 0, across.z * s * 1.1);
    gate.add(post);
  }
  const lintel = new THREE.Mesh(new THREE.BoxGeometry(2.8, .4, .55).translate(0, 3.3, 0), stone);
  lintel.rotation.y = Math.atan2(across.x, across.z) - Math.PI / 2;
  gate.add(lintel);
  const leaves = [-1, 1].map(s => {
    const hinge = new THREE.Group();
    hinge.position.set(across.x * s * .85, 0, across.z * s * .85);
    const leaf = new THREE.Mesh(new THREE.BoxGeometry(.85, 2.6, .12).translate(-s * .42, 1.3, 0), wood);
    hinge.add(leaf);
    hinge.userData.s = s;
    gate.add(hinge);
    return hinge;
  });
  gate.position.set(f.gate.x, y0, f.gate.z);
  group.add(gate);
  const base = Math.atan2(across.x, across.z) - Math.PI / 2;

  // The keepers: a cloaked body, a head, a bag on the back.
  const keepers = KEEPERS.map((name, i) => {
    const k = new THREE.Group(), tall = i === 2 ? .86 : 1;
    const cloak = toon({ key: `winter-${name}`, albedo: `diffuseColor.rgb = vec3(${CLOAKS[name].join(', ')});` });
    k.add(new THREE.Mesh(new THREE.ConeGeometry(.42, 1.5 * tall, 10).translate(0, .75 * tall, 0), cloak));
    k.add(new THREE.Mesh(new THREE.SphereGeometry(.17, 10, 8).translate(0, 1.62 * tall, 0), toon({ key: 'winter-skin', albedo: 'diffuseColor.rgb = vec3(.70, .52, .40);' })));
    k.add(new THREE.Mesh(new THREE.BoxGeometry(.5, .55, .3).translate(0, 1.05 * tall, -.32), wood));
    k.visible = false;
    group.add(k);
    return k;
  });

  // Orrin's shield over his head, and the snow on it (then on him).
  const shield = new THREE.Mesh(new THREE.CylinderGeometry(.55, .55, .08, 20), wood);
  const cap = new THREE.Mesh(new THREE.SphereGeometry(.42, 12, 6, 0, Math.PI * 2, 0, Math.PI / 2).scale(1, .5, 1), snowMat);
  group.add(shield, cap);

  // The four bowls on the balustrade and their flames.
  const bowls = f.bowls.map(b => {
    const bowl = new THREE.Mesh(new THREE.CylinderGeometry(.32, .2, .3, 12), stone);
    bowl.position.set(b.x, y0 + 1.35, b.z);
    const flame = new THREE.Mesh(new THREE.ConeGeometry(.18, .5, 8).translate(0, .4, 0), warm);
    flame.position.copy(bowl.position);
    flame.visible = false;
    group.add(bowl, flame);
    return flame;
  });

  // Falling snow round the terrace.
  const COUNT = 600, pos = new Float32Array(COUNT * 3), seed = i => (Math.sin(i * 12.9898) * 43758.5453) % 1;
  for (let i = 0; i < COUNT; i++) {
    const a = Math.abs(seed(i)) * Math.PI * 2, r = Math.sqrt(Math.abs(seed(i + 1))) * (TERRACE.r + 6);
    pos.set([TERRACE.x + Math.cos(a) * r, y0 + Math.abs(seed(i + 2)) * 12, TERRACE.z + Math.sin(a) * r], i * 3);
  }
  const flakes = new THREE.Points(new THREE.BufferGeometry().setAttribute('position', new THREE.BufferAttribute(pos, 3)),
    new THREE.PointsMaterial({ color: 0xe8eefc, size: .07, transparent: true, opacity: .85, depthWrite: false }));
  flakes.frustumCulled = false;
  group.add(flakes);

  let shut = 0;
  return {
    group,
    update(run, dt = 1 / 60) {
      const s = run.part === 'terrace' && run.story?.n === 2 ? run.story : null;
      group.visible = !!s;
      if (!s) return;
      keepers.forEach((k, i) => {
        const at = keeperAt(s, i);
        k.visible = !!at;
        if (!at) return;
        k.position.set(at.x, y0 + Math.abs(Math.sin(run.tick * .18 + i)) * .04, at.z);
        k.rotation.y = Math.atan2(at.fx, at.fz);
      });
      shut = Math.min(1, Math.max(0, shut + (s.gate === 'shut' ? 1 : -1) * dt * 1.5));
      for (const hinge of leaves) hinge.rotation.y = base + hinge.userData.s * (1 - shut) * 1.4;
      const orrin = run.enemies.find(e => e.type === 'orrin');
      const kneel = s.phase === 'lesson';
      shield.visible = !!orrin && kneel;
      if (orrin) {
        shield.position.set(orrin.x, y0 + (kneel ? 1.45 : 1.9), orrin.z);
        // The snow on the shield, then on his head after the second fall, until he shakes it off when they talk.
        const onHead = s.phase === 'snow';
        cap.visible = kneel && s.hits < 2 || onHead;
        cap.position.set(orrin.x, y0 + (onHead ? 1.82 : 1.5), orrin.z);
        cap.scale.setScalar(kneel ? 1 - s.hits * .4 : 1);
      } else cap.visible = false;
      bowls.forEach((flame, i) => { flame.visible = s.lit > i; flame.scale.y = .9 + .2 * Math.sin(run.tick * .3 + i * 2); });
      const p = flakes.geometry.attributes.position;
      for (let i = 0; i < COUNT; i++) {
        let y = p.getY(i) - dt * .9;
        if (y < y0) y += 12;
        p.setY(i, y);
      }
      p.needsUpdate = true;
    }
  };
}
