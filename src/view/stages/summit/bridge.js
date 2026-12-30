import * as THREE from 'three';
import { barriers, progress, root } from '../../../levels/summit/bridge.js';

const stone = 0x514466, rim = 0xb8b1cd, sun = 0xffce68, foam = 0xc5fffa;
const moss = 0x479776, leaf = 0xa0f2a6, sea = 0x368bdc, night = 0x28213f;
const mix = (a, b, t) => a + (b - a) * t;
const rubble = [1.16, 1.73, 2.05, 1.52, 1.08];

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

// One batch for the block helpers and their work. The simulation owns the
// clock and the impacts, including if a picture is missing during a rescue.
export function crossing(temple) {
  const mesh = new THREE.InstancedMesh(new THREE.BoxGeometry(), new THREE.MeshBasicMaterial(), 192);
  mesh.frustumCulled = false;
  temple.add(mesh);
  const pose = new THREE.Object3D(), color = new THREE.Color();
  function put(x, y, z, w, h, d, tint, roll = 0, yaw = 0) {
    pose.position.set(x, y, z);
    pose.scale.set(w, h, d);
    pose.rotation.set(0, yaw, roll);
    pose.updateMatrix();
    mesh.setMatrixAt(mesh.count, pose.matrix);
    mesh.setColorAt(mesh.count++, color.setHex(tint));
  }
  function figure(x, y, z, size, tint) {
    put(x, y + .52 * size, z, .67 * size, 1.04 * size, .54 * size, tint);
    put(x, y + 1.28 * size, z, .51 * size, .5 * size, .51 * size, night);
    put(x, y + 1.3 * size, z + .26 * size, .38 * size, .1 * size, .06 * size, foam);
  }
  function roots(t) {
    if (!t) return;
    const length = 2 * root.hw * t;
    for (let i = -2; i <= 2; i++) {
      const z = root.pose.z + root.hw - length / 2;
      put(i, -.27, z, 1, .54, length, i % 2 ? moss : 0x367860);
      put(i, .012, z, .13, .024, length, leaf);
    }
    figure(3.55, -.7, 79, 1.75, moss);
    for (const side of [-1, 1]) {
      put(3.55 + side * .67, 2.28, 79, .16, 1.5, .16, leaf, -.58 * side);
      put(3.55 + side, 2.52, 79, .7, .13, .14, leaf);
    }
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
      put(pier, -6.3, z + .7, 2.6, 12, 3.4, stone);
      put(pier, -.21, z + .7, 3.2, .42, 3.7, rim);
      figure(pier, 0, z + .7, 2.1, rim);
      for (const side of [-1, 1]) {
        const shoulder = pier + side * .66;
        const grip = mix(3.63, pier, x / pier) + side * .47;
        const high = y + 1.05 - .89 * u;
        const elbow = (grip + shoulder) / 2 + side * .37;
        const bend = (high + 1.91) / 2 - .65 * (1 - u);
        for (const [a, b, c, d] of [[shoulder, 1.91, elbow, bend], [elbow, bend, grip, high]]) {
          put((a + c) / 2, (b + d) / 2, z + .32, .44, Math.hypot(c - a, d - b) + .16, .52, stone, -Math.atan2(c - a, d - b));
        }
        put(grip, high, z + .14, .59, .56, .74, rim);
      }
      return;
    }
    for (const side of [-1, 1]) {
      const x = side * (2 + 4.15 * u);
      put(x, 1.1, z, 4, 2.2, .5, stone);
      for (const y of [.31, 1.88]) put(x, y, z + .26, 4, .12, .08, rim);
      put(x - side * 1.78, 1.1, z + .3, .15, 2.2, .12, u ? sun : rim);
    }
    if (nib) figure(-.65 - 2.6 * u, 1.87 - 1.87 * u, z - .32, .73, night);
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
      figure(-4.65, -.45, z, 1.85, 0x937ada);
      for (const side of [-1, 1]) put(-4.65 + side * .65, 2.28, z, .34, 1.52, .38, rim, -.53 * side);
      if (u > 0 && u < 1) put(-4.1 + 3.8 * u, 1.5, z + .35, .35, 1.65, .35, foam);
    } else if (run.friends.dorn === 'helped') {
      figure(-2.2, 0, z + .64, 1, 0xb98166);
      put(-2.2, 1.6, z + .64, .82, .19, .72, sun);
      put(-1.65, 1.37, z + .57, .16, 1.48, .16, rim, -1.6 * u);
      put(-1.65 + .66 * Math.sin(1.6 * u), 1.37 + .66 * Math.cos(1.6 * u), z + .57, .89, .21, .25, stone, -1.6 * u);
    }
  }
  function help(run, name, act) {
    const age = run.tick - act.at, u = progress(run, name);
    if (age > (name === 'odd' ? 360 : 78)) return;
    const z = act.z, x = name === 'mirel' ? 3.72 : -3.55;
    if (name === 'tide') {
      figure(-4.7, -.48, z, 2, sea);
      for (let i = -5; i <= 5; i++) {
        const top = Math.max(0, 1 - age / 50) * (1.1 + .32 * Math.cos(i));
        if (!top) break;
        const front = -4 + 8 * Math.min(1, age / 30) - .06 * i * i;
        put(front, top / 2, z + i, 1.2, top, 1, sea);
        put(front + .32, top, z + i, .58, .15, 1, foam);
      }
    } else if (name === 'mirel') {
      figure(x, .12, z, 1.1, sea);
      put(x, 1.82, z, 1.1, .2, .5, night);
      put(x - .67, 1.1, z - .55, 1.32, .56, .69, stone, -.23 * (1 - u));
    } else if (name === 'odd') {
      figure(x, 0, 67, 1.05, moss);
      put(x, 1.65, 67, 1.32, .2, .95, sun);
    } else if (name === 'pip') {
      figure(-2.5 - age * .05, .18 + .16 * Math.sin(age * .4), 62, .77, leaf);
    } else return;
    for (const target of act.targets) {
      const e = run.enemies.find(e => e.id === target.id && e.hp > 0) ?? target;
      if (name === 'odd') {
        if (!e.hp) continue;
        const flight = Math.min(1, age / 17);
        for (let i = 0; i < 6; i++) {
          const a = i + age * .21;
          put(mix(x, e.x, flight) + .56 * Math.sin(a), 1.5 + .19 * Math.cos(a * 2), mix(67, e.z, flight) + .56 * Math.cos(a), .16, .13, .16, sun);
        }
      } else if (name === 'pip') {
        const away = Math.min(1, Math.max(0, (age - 30) / 35));
        if (u < 1) put(mix(-2.5, e.x, u), 1.2, mix(62, e.z, u), .25, .25, .25, leaf);
        else if (away < 1) figure(mix(target.x, -6, away), -.63 * away, target.z, .61, night);
      } else if (name === 'mirel' && u < 1) {
        put(mix(x - 1, e.x, u), 1.1 + 2 * Math.sin(u * Math.PI), mix(z, e.z, u), .33, .33, .33, foam);
      } else if (u === 1 && age < 43) {
        put(target.x, (age - 15) * .065, target.z, .35, .72, .35, foam, age * .14);
      }
    }
  }
  let rescue;
  function draw(run) {
    mesh.count = 0;
    if (rescue && run.tick - rescue.at < 48) {
      const { x, y, z } = rescue, t = (run.tick - rescue.at) / 48;
      figure(x + .75, y + .2 + Math.sin(t * Math.PI), z + .42, .76, night);
      for (let i = -2; i <= 2; i++) put(x + i * .45, y + 1.3 + t, z - .8 + .12 * i * i, .31, 1.4 * (1 - t), .16, foam);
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
    if (first || second) for (const [name, act] of Object.entries(run.story.assists)) help(run, name, act);
    mesh.visible = mesh.count > 0;
    if (!mesh.visible) return;
    mesh.instanceMatrix.needsUpdate = mesh.instanceColor.needsUpdate = true;
  }
  return {
    draw,
    reset() { rescue = null; },
    event(e, run) {
      if (e.type === 'aid' && e.name === 'nib') rescue = { ...e, at: run.tick };
    }
  };
}
