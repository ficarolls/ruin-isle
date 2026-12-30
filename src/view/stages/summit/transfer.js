import * as THREE from 'three';
import { cast, resting } from './cast.js';
import { flight } from './pair.js';

const { PI, sin, cos } = Math;
const gold = 0xffb543, light = 0xffef96, dark = 0x42233f;
const ramp = (age, start, length) => THREE.MathUtils.smoothstep(age, start, start + length);
const lerp = THREE.MathUtils.lerp;

function piece(parent, geometry, color, x, y, z) {
  const mesh = new THREE.Mesh(geometry, new THREE.MeshBasicMaterial({ color, side: THREE.DoubleSide }));
  mesh.position.set(x, y, z);
  parent.add(mesh);
  return mesh;
}

export function circlet() {
  const crown = new THREE.Group();
  crown.name = 'Summit crown';
  piece(crown, new THREE.CylinderGeometry(.34, .3, .13, 12, 1, true), gold, 0, 0, 0);
  const point = new THREE.OctahedronGeometry(.092);
  for (let i = 0; i < 8; i++) {
    const a = PI * i / 4;
    const tooth = piece(crown, point, i % 2 ? gold : light, .33 * sin(a), .13, .33 * cos(a));
    tooth.scale.y = i % 2 ? 1.9 : 2.8;
  }
  return crown;
}

function prison(parent) {
  const cage = new THREE.Group();
  parent.add(cage);
  cage.position.set(2.28, .94, .83);
  cage.scale.setScalar(.77);
  cage.rotation.y = -.54;
  const hoop = new THREE.TorusGeometry(.48, .045, 6, 18);
  piece(cage, new THREE.IcosahedronGeometry(.56, 1), dark, 0, 0, -.15).scale.set(.97, 1.2, .58);
  for (const y of [-.4, .4]) piece(cage, hoop, gold, 0, y, 0).rotation.x = PI / 2;
  const rib = new THREE.TorusGeometry(.48, .022, 5, 12, PI);
  for (const angle of [-1.22, -.75, .75, 1.22]) {
    const arc = piece(cage, rib, gold, 0, 0, 0);
    arc.rotation.set(0, angle - PI / 2, -PI / 2, 'YXZ');
    arc.scale.x = 1.12;
  }
  return cage;
}

function powers(parent) {
  const gifts = Array.from({ length: 4 }, () => new THREE.Group());
  parent.add(...gifts);
  const [hammer, dawn, flame, spear] = gifts;
  const handle = new THREE.CylinderGeometry(.037, .047, 1, 7);
  piece(hammer, handle, light, 0, -.11, 0);
  piece(hammer, new THREE.CylinderGeometry(.2, .2, .59, 6), 0xf4954d, 0, .33, 0).rotation.z = PI / 2;
  for (const s of [-1, 1]) piece(hammer, new THREE.OctahedronGeometry(.22), light, .3 * s, .33, 0).scale.x = .49;
  piece(dawn, new THREE.TorusGeometry(.34, .033, 6, 24), light, 0, 0, 0);
  piece(dawn, new THREE.IcosahedronGeometry(.24, 1), gold, 0, 0, 0);
  for (const i of [-1, 0, 1]) {
    const tongue = piece(flame, new THREE.OctahedronGeometry(.19), i ? 0xff8340 : light, .15 * i, 0, 0);
    tongue.scale.y = i ? 1.6 : 2.66;
    tongue.rotation.z = -.41 * i;
  }
  piece(spear, handle, 0x78dff9, 0, -.1, 0);
  piece(spear, new THREE.OctahedronGeometry(.128), 0xd6ffff, 0, .47, 0).scale.y = 2.12;
  return gifts;
}

// A small stage fixed to the line between the two feet, independent of
// which side of the arena the winning strike left Tavi on.
export function transfer(parent, files, teacher) {
  const stage = new THREE.Group(), farewell = new THREE.Group(), release = new THREE.Group();
  parent.add(stage);
  stage.add(farewell, release);
  const crown = circlet(), cage = prison(farewell);
  stage.add(crown);
  const heart = piece(farewell, new THREE.IcosahedronGeometry(.14, 1), light, 0, 0, 0);
  const elder = resting(files.orrin, 'orrin', { kneel: true, facing: -1.02 });
  elder.position.set(2.04, 0, .39);
  const rising = cast(files.keeper, 'keeper');
  rising.group.rotation.y = -1.15;
  const robe = rising.group.getObjectByName('Cape');
  if (robe) robe.visible = false;
  farewell.add(elder, rising.group);
  const halves = [-1, 1].map(side => {
    const mask = piece(farewell, new THREE.IcosahedronGeometry(.51, 1), 0x715475, 0, 0, 0);
    mask.scale.set(.56, 1.26, .45);
    piece(mask, new THREE.OctahedronGeometry(.19), gold, -.18 * side, .09, .89).scale.set(1.75, .36, .35);
    return mask;
  });
  const mantle = teacher.getObjectByName('Cape');
  const cloth = piece(release, new THREE.PlaneGeometry(1.14, .96, 10, 6), 0xc34452, 0, 0, 0);
  const folds = cloth.geometry.attributes.position, flat = folds.array.slice();
  const gifts = powers(release);
  const dust = new THREE.InstancedMesh(new THREE.OctahedronGeometry(1), new THREE.MeshBasicMaterial({ color: gold }), 48);
  const matrix = new THREE.Matrix4();
  dust.frustumCulled = false;
  release.add(dust);
  let giftAt;

  function pass(age) {
    const fly = ramp(age, 132, 68), crack = ramp(age, 198, 41);
    const fall = ramp(age, 565, 54), roll = ramp(age, 619, 68), leap = ramp(age, 687, 54), rise = ramp(age, 741, 76);
    heart.visible = fly > 0 && crack < 1;
    heart.position.copy(flight(age));
    heart.scale.setScalar(1 + 2.3 * sin(PI * crack));
    cage.visible = crack < 1;
    cage.scale.setScalar(.77 * (1 - crack));
    halves.forEach((mask, i) => {
      const side = 2 * i - 1;
      mask.visible = crack < 1;
      mask.position.set(2.2 + side * (.25 + .85 * crack), 1.75 - 1.57 * crack * crack, .94 + .45 * crack);
      mask.rotation.set(.15, -.44, -side * (.11 + 1.9 * crack));
      mask.scale.y = .84 - .38 * crack;
    });
    elder.visible = crack > .52;
    // The prisoner behind the king remains at the far shoulder. Rise from
    // the kneel as the crown reaches him, never move the combatant in run.
    const x = .98, z = -1.51;
    teacher.position.set(x, 0, z);
    teacher.rotation.y = -1.15;
    teacher.visible = rise < .5;
    teacher.scale.set(1, 1 + .47 * rise, 1);
    rising.group.visible = !teacher.visible;
    rising.group.position.set(x, 0, z);
    rising.group.scale.y = .45 + .55 * rise;
    const y = lerp(lerp(2.21 - .87 * crack, .34, fall), 1.36 + .53 * rise, leap);
    crown.position.set(2.41 - .37 * crack - .32 * fall - .55 * roll - .19 * leap,
      y + 1.36 * sin(PI * leap), .31 + .08 * crack + .32 * fall - 2.22 * roll);
    crown.rotation.set(0, roll * PI * 2, PI / 2 * (fall - leap), 'ZYX');
    crown.scale.setScalar(1.58 - .66 * crack);
  }

  function give(n, age) {
    const wrap = n === 4 ? ramp(age, 38, 99) : 0, scatter = n === 4 ? ramp(age, 143, 67) : 0;
    const creep = n ? 1 : ramp(age, 0, 120);
    teacher.visible = true;
    teacher.position.set(2.38, 0, 0);
    teacher.rotation.y = -PI / 2;
    teacher.scale.setScalar(1);
    if (mantle) mantle.visible = wrap > .9;
    cloth.visible = n === 4 && wrap < .95;
    if (cloth.visible) {
      cloth.position.set(-.19 + 2.68 * wrap, 1.05 + .81 * sin(wrap * PI), .25);
      cloth.rotation.y = -1.3 + 1.45 * sin(PI * wrap);
      for (let i = 0; i < folds.count; i++) {
        const x = flat[i * 3], y = flat[i * 3 + 1];
        folds.setXYZ(i, x, y - x * x * .38, .12 * sin(x * 11 + age * .09) + .47 * y * sin(wrap * PI));
      }
      folds.needsUpdate = true;
    }
    gifts.forEach((gift, i) => {
      const t = giftAt == null ? 1 : ramp(age - giftAt, 0, 54);
      gift.visible = n === i + 1 && t < 1;
      gift.position.set(.38 + 1.26 * t, 1.13 + 1.53 * t, .53 - .69 * t);
      gift.scale.setScalar((.5 + .64 * sin(PI * t)) * (1 - ramp(t, .76, .24)));
      gift.rotation.z = -.53 + .98 * t;
    });
    crown.position.set(2.24 - 1.43 * creep, 1.27 - 1.13 * creep + .046 * sin(age / 15), .16 + .61 * creep);
    crown.scale.setScalar(.9 * (1 - scatter));
    crown.rotation.set(0, age * .017, .19 * (1 - creep));
    dust.visible = scatter > 0 && scatter < 1;
    if (dust.visible) {
      for (let i = 0; i < dust.count; i++) {
        const angle = i * 2.4, r = .28 + scatter * (1 + i % 5 * .33), size = .074 * (1 - scatter);
        dust.setMatrixAt(i, matrix.makeScale(size, size * 2, size).setPosition(
          .81 + r * cos(angle), .14 + scatter * (1 + i % 7 * .42), .77 + r * sin(angle)));
      }
      dust.instanceMatrix.needsUpdate = true;
    }
  }

  stage.add(teacher);
  return {
    reset() { giftAt = undefined; },
    event(e, run) {
      if (e.type === 'say' && run.stepName === 'let' && /^let(Hammer|Dawn|Flame|Spear)$/.test(e.line)) giftAt = run.story.age;
    },
    draw(run, pair) {
      stage.visible = !!pair;
      if (!pair) return;
      stage.position.copy(run.hero);
      stage.rotation.y = -Math.atan2(pair.zAxis, pair.xAxis);
      farewell.visible = pair.king;
      release.visible = !pair.king;
      if (mantle) mantle.visible = false;
      if (pair.king) pass(run.stepName === 'crown' ? run.story.age ?? 0 : 0);
      else give(run.story.n, run.story.age ?? 0);
    }
  };
}
