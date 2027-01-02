import * as THREE from 'three';
import { cast } from './cast.js';
import { barriers, progress, root } from '../../../levels/summit/bridge.js';

const stone = 0x514466, rim = 0xb8b1cd, sun = 0xffce68, foam = 0xc5fffa;
const moss = 0x479776, leaf = 0xa0f2a6, sea = 0x368bdc, night = 0x28213f;
const mix = (a, b, t) => a + (b - a) * t;
const rubble = [1.16, 1.73, 2.05, 1.52, 1.08];

// One curling sheet, with the lip turned back over a thin leading edge.
// Its local X points back towards Mother. The feet stay on the causeway.
function breaker(parent) {
  const profile = [[1.54, 0, sea], [.49, .47, 0x2674b9], [.09, .95, 0x39bea9],
    [-.36, 1.13, 0x86e9da], [-.66, .99, foam], [-.74, .72, foam],
    [-.46, .86, 0x51d9d6], [-.23, .7, 0x148fc0], [-.32, .21, sea], [-1.32, 0, 0x95e8e7]];
  const points = [], colors = [], triangles = [];
  for (let j = -20; j <= 20; j++) {
    const z = j / 4, h = (1 - (j / 21) ** 4) * (1.18 + .16 * Math.sin(z * 2.3) + .09 * Math.cos(z * 5));
    for (let i = 0; i < profile.length; i++) {
      const [x, y, tint] = profile[i], a = points.length / 3, b = a - profile.length;
      points.push(x + .06 * z * z, h * y, z);
      colors.push(...new THREE.Color(tint).toArray());
      if (j > -20 && i) triangles.push(b - 1, b, a, a, a - 1, b - 1);
    }
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(points, 3));
  geo.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  geo.setIndex(triangles);
  const sheet = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.DoubleSide }));
  sheet.name = 'Summit breaker';
  sheet.visible = false;
  parent.add(sheet);
  return sheet;
}

// As the eye turns back towards the square it looks through x=4 from
// behind the right lane. Carry the grille onto the pier beyond that ray.
const pier = 6.35;
export function grille(u) {
  const fold = Math.max(0, (u - .6) / .4);
  const t = fold * fold * (3 - 2 * fold);
  return { y: 3.55 * u, scale: 1 - .84 * t, x: pier * t };
}

export function vista(run) {
  const { stepName, story, hero } = run;
  if (stepName === 'ascent') {
    // From either far corner, look at the foot of the steps, not across
    // empty space past the rim. On the stairs look up the flight.
    const ahead = Math.max(0, 1 - Math.abs(hero.x) / 5);
    return { aim: Math.atan2(-hero.x, -Math.max(12 * ahead, hero.z + 14)) };
  }
  if (stepName !== 'wave1' && stepName !== 'wave2') return null;
  const clear = story.started && !run.enemies.some(e => e.hp > 0);
  if (clear) {
    // Once the Watcher has lifted the grille, frame the path around the
    // obstruction. Keep the left passage if the player is already there.
    if (stepName === 'wave2' && progress(run, 'watcher') === 1 && !story.assists.dorn && hero.z > barriers.rubble.z) {
      const side = hero.x < -barriers.rubble.hx ? -1 : 1;
      return { aim: Math.atan2(side * 2.8 - hero.x, -Math.max(4, hero.z - barriers.rubble.z)) };
    }
    const next = stepName === 'wave1' ? barriers.door : barriers.leaf;
    return { aim: Math.atan2(-hero.x, -Math.max(12, hero.z - next.z)) };
  }
  // Room for the helpers at the sides, leaving the player's aim alone in battle.
  return { aim: null, up: -3 };
}

// The simulation drives the poses, even if no picture was drawn during a rescue.
export function crossing(temple, files) {
  const wave = breaker(temple);
  function batch(geometry, count, material = new THREE.MeshStandardMaterial()) {
    const mesh = new THREE.InstancedMesh(geometry, material, count);
    mesh.frustumCulled = false;
    // Its colours stand from the start: with them it is another program than without.
    mesh.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(count * 3), 3);
    temple.add(mesh);
    return mesh;
  }
  const stonework = batch(new THREE.BoxGeometry(), 80);
  const round = batch(new THREE.IcosahedronGeometry(.5, 1), 96);
  const shine = batch(new THREE.IcosahedronGeometry(.5), 96, new THREE.MeshBasicMaterial());
  const rod = batch(new THREE.CylinderGeometry(.47, .5, 1, 9), 24);
  const batches = [stonework, round, shine, rod], company = new Map();
  function enlist(name, clip, at, key = name) {
    if (company.has(key)) return;
    const actor = cast(files[name], name, clip, at);
    temple.add(actor.group);
    company.set(key, actor);
  }
  function act(name, clip, at, x, y, z, yaw, scale = 1, key = name) {
    enlist(name, clip, at, key);
    const actor = company.get(key);
    actor.pose(clip, at);
    const { group } = actor;
    group.visible = true;
    group.position.set(x, y, z);
    group.rotation.y = yaw;
    group.scale.setScalar(scale);
  }
  const pose = new THREE.Object3D(), color = new THREE.Color();
  function put(x, y, z, w, h, d, tint, roll = 0, yaw = 0, mesh = stonework) {
    pose.position.set(x, y, z);
    pose.scale.set(w, h, d);
    pose.rotation.set(0, yaw, roll);
    pose.updateMatrix();
    mesh.setMatrixAt(mesh.count, pose.matrix);
    mesh.setColorAt(mesh.count++, color.setHex(tint));
  }
  function fleck(x, y, z, w, h, d, tint, roll = 0) {
    put(x, y, z, w, h, d, tint, roll, 0, shine);
  }
  function roots(t) {
    if (!t) return;
    const length = 2 * root.hw * t, z = root.pose.z + root.hw - length / 2;
    for (let i = -2; i <= 2; i++) {
      put(i, -.27, z, 1, .54, length, i % 2 ? moss : 0x367860);
      put(i, -.32, z, 1.18, .68, length * 1.12, moss, 0, .06 * i, round);
      for (let j = 0; j < 4; j++) {
        const phase = i + j * 1.8, end = z + (.36 - .24 * j) * length;
        fleck(i + .2 * Math.sin(phase), .025, end, .21, .052, .38 * length, leaf);
        put(i + .28 * Math.cos(phase), .047, end, .47, .11, .22, moss, 0, phase, round);
      }
    }
    act('antler', 'Roots', .22 + .58 * t, 4.73, -.72, 77.2, -1.1, .26);
    put(4.73, -5.4, 77.2, 4.2, 9.8, 5.8, stone, 0, 0, round);
  }
  function opening(run, second) {
    const z = second ? barriers.leaf.z : barriers.door.z;
    const nib = run.friends.nib !== 'gone';
    const u = progress(run, second ? 'watcher' : nib ? 'door' : 'latch');
    if (second) {
      // The portcullis rises in the Watcher's hands. Through the bars the
      // miner is already raising his pick at the smaller wall behind it.
      const { x, y, scale } = grille(u);
      put(x, y + 2.22, z, 8 * scale, .32, .54, stone);
      put(x, y + .16, z, 8 * scale, .28, .54, sun);
      for (let i = -4; i <= 4; i++) put(x + i * scale, y + 1.15, z, .15, 2, .26, stone);
      // The Watcher catches the right end and draws both hands back.
      // Keep even the low elbow outside the playable rail.
      put(pier, -6.3, z - .92, 2.6, 12, 3.4, stone);
      put(pier, -.21, z - .92, 3.2, .42, 3.7, rim);
      act('watcher', 'TearColumn', .39 + .37 * u, pier, 0, z - .92, -1.07, .74);
      return;
    }
    for (const side of [-1, 1]) {
      const x = side * (2 + 4.15 * u);
      put(x, 1.1, z, 4, 2.2, .5, stone);
      for (const y of [.31, 1.88]) put(x, y, z + .26, 4, .12, .08, rim);
      put(x - side * 1.78, 1.1, z + .3, .15, 2.2, .12, u ? sun : rim);
    }
    if (nib) act('nib', 'Peek', .15 + .7 * u, -.65 - 2.6 * u, 2.16 * (1 - u), z + .28, .45, 1.15, 'door');
    else put(0, 1.2, z + .4, Math.max(.01, 3.6 * (1 - u)), .25, .23, sun);
  }
  function breach(run, name, obstruction) {
    const u = progress(run, name), { z } = obstruction;
    const width = Math.min(4, obstruction.hx);
    const split = Math.max(0, (u - .7) / .3);
    if (u < 1) for (let i = -2; i <= 2; i++) {
      const x = i * width * .4 + split * i;
      if (name === 'dorn') {
        // A fallen arch, not another striped gate. The feet still mark
        // the full width of the obstruction and both clear side paths.
        const h = rubble[i + 2], y = -3 * split * split;
        put(x, y + .36, z, width * .395, .72, .5, i % 2 ? 0x6f5c68 : 0x806b72, split * i);
        put(x, y + (h + .72) / 2, z, width * .365, h - .68, .47, i ? 0xa08a89 : 0xbca086, i * (.08 + split));
      } else put(x, 1 - 3 * split * split, z, width * .39, 2.1, .5, i % 2 ? rim : stone, split * i);
    }
    if (name === 'listener') {
      put(-6.24, -5.3, z, 4.8, 10.5, 5, stone, 0, 0, round);
      act('listener', 'Beam', .28 + u * .62, -6.24, -.1, z, 1.45, .74);
      if (u > 0 && u < 1) {
        fleck(-4.9 + 4 * u, 1.66, z + .4, 8 * u, .25, .25, foam);
        fleck(-4.9 + 8 * u, 1.58, z + .4, .47, 2, .5, leaf);
      }
    } else if (run.friends.dorn === 'helped') {
      act('dorn', 'Salute', .26 + .56 * u, -2.2, 0, z + .64, 1.84);
      put(-1.65, 1.37, z + .57, .12, 1.48, .12, 0x893d24, -1.6 * u, 0, rod);
      const a = 1.6 * u;
      for (const i of [-1, 0, 1]) {
        put(-1.65 + .66 * Math.sin(a) + i * .31 * Math.cos(a),
          1.37 + .66 * Math.cos(a) - i * .31 * Math.sin(a) - .08 * i * i,
          z + .57, .54, .23, .25, rim, -a - .46 * i, 0, round);
      }
    }
  }
  function help(run, name, assist) {
    const age = run.tick - assist.at, u = progress(run, name);
    if (age > (name === 'odd' ? 360 : 78)) return;
    const z = assist.z - (name === 'mirel' ? 1.45 : 0), x = name === 'mirel' ? 3.16 : -3.55;
    if (name === 'tide') {
      // The Listener already occupies the near left pier. Mother rises
      // beyond the right rail and her wave travels from her to the crowd.
      const crest = Math.min(1, age / 30);
      act('tide', 'BurstUp', .18 + .82 * age / 78, 4.92,
        -.52 - 5 * (age / 78) ** 4, z - 5.6, -.94, .57);
      wave.visible = age < 50;
      wave.position.set(4 - 8 * crest, .02, z - 4 * (1 - crest));
      wave.scale.set(1, Math.max(.01, 1 - age / 50), .4 + .6 * crest);
    } else if (name === 'mirel') {
      act('mirel', 'Point', age / 78, x, 0, z, -1.68);
      put(x - .63, .83, z - .55, .5, 1.38, .5, night, 1.32, 0, rod);
      for (const sign of [-1, 1]) put(x - .51, .39, z - .55 + sign * .31, .74, .13, .74, 0x8b5945, Math.PI / 2, Math.PI / 2, rod);
    } else if (name === 'odd') {
      act('granny', 'Shoo', Math.min(1, age / 68), x, 0, 67, 1.96);
    } else if (name === 'pip') {
      act('pip', 'Run', (age % 24) / 24, 3.54, 0, 67 - Math.min(5, age * .09), -1.4);
    } else return;
    for (const target of assist.targets) {
      const e = run.enemies.find(e => e.id === target.id && e.hp > 0) ?? target;
      if (name === 'odd') {
        if (!e.hp) continue;
        const flight = Math.min(1, age / 17);
        for (let i = 0; i < 6; i++) {
          const a = i + age * .21;
          fleck(mix(x, e.x, flight) + .56 * Math.sin(a), 1.5 + .19 * Math.cos(a * 2), mix(67, e.z, flight) + .56 * Math.cos(a), .16, .13, .16, sun);
        }
      } else if (name === 'pip') {
        const away = Math.min(1, Math.max(0, (age - 30) / 35));
        if (u < 1) fleck(mix(3.54, e.x, u), 1.2, mix(67 - age * .09, e.z, u), .25, .25, .25, leaf);
        else if (away < 1) fleck(mix(target.x, 4, away), .82 + Math.sin(away * Math.PI), target.z, .32, .68, .4, leaf, away * 5);
      } else if (name === 'mirel' && u < 1) {
        fleck(mix(x - 1, e.x, u), 1.1 + 2 * Math.sin(u * Math.PI), mix(z, e.z, u), .33, .33, .33, foam);
      } else if (u === 1 && age < 43) {
        fleck(target.x, (age - 15) * .065, target.z, .35, .72, .35, foam, age * .14);
      }
    }
  }
  let rescue;
  function draw(run) {
    wave.visible = false;
    for (const mesh of batches) mesh.count = 0;
    for (const { group } of company.values()) group.visible = false;
    if (rescue && run.tick - rescue.at < 48) {
      const { x, y, z } = rescue, t = (run.tick - rescue.at) / 48;
      act('nib', 'Wave', t, x + .75, y + .2 + Math.sin(t * Math.PI), z + .42, -2.1, 1.3);
      for (let i = -2; i <= 2; i++) fleck(x + i * .45, y + 1.3 + t, z - .8 + .12 * i * i, .31, 1.4 * (1 - t), .16, foam);
    }
    const step = run.stepName;
    const first = step === 'wave1', second = step === 'wave2';
    if (step !== 'camp') roots(first ? progress(run, 'antler') : 1);
    if (first || step === 'camp') opening(run, false);
    if (first || second || step === 'camp') {
      opening(run, true);
      breach(run, 'listener', barriers.stone);
      breach(run, 'dorn', barriers.rubble);
    }
    if (first || second) for (const [name, assist] of Object.entries(run.story.assists)) help(run, name, assist);
    for (const mesh of batches) {
      mesh.visible = mesh.count > 0;
      if (mesh.visible) mesh.instanceMatrix.needsUpdate = mesh.instanceColor.needsUpdate = true;
    }
  }
  return {
    draw,
    /** Everyone who helps on the bridge, made one at a time and unseen: each used to be made in the picture that first
     *  showed them. */
    *enlist() {
      for (const [name, clip, key] of [['antler', 'Roots'], ['watcher', 'TearColumn'], ['nib', 'Peek', 'door'], ['nib', 'Wave'],
        ['listener', 'Beam'], ['dorn', 'Salute'], ['tide', 'BurstUp'], ['mirel', 'Point'], ['granny', 'Shoo'], ['pip', 'Run']]) {
        if (!files[name] || company.has(key ?? name)) continue;
        enlist(name, clip, .2, key);
        company.get(key ?? name).group.visible = false;
        yield;
      }
    },
    reset() { rescue = null; },
    event(e, run) {
      if (e.type === 'aid' && e.name === 'nib') rescue = { ...e, at: run.tick };
    }
  };
}
