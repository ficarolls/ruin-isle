import * as THREE from 'three';
import { cast, giving, resting, wrapOf } from './cast.js';
import { makeLantern, SIZES } from '../../flick.js';
import { kitGeometry } from '../vigil/bridge.js';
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

// The actual cloak from the shore, with its clasp at the neck. Only its
// hem trails the collar. The two worn skins never show during the pass.
function passingCloak(file, parent) {
  const source = file.scene.getObjectByProperty('isMesh', true);
  source.updateWorldMatrix(true, false);
  const geometry = kitGeometry(source);
  geometry.setIndex(geometry.index.clone());
  if (source.parent) geometry.applyMatrix4(source.parent.matrixWorld);
  geometry.computeBoundingBox();
  const { min } = geometry.boundingBox;
  const hem = geometry.attributes.position, rest = hem.array.slice();
  const cloth = new THREE.Mesh(geometry, new THREE.MeshStandardMaterial({
    map: source.material.map, side: THREE.DoubleSide, roughness: 1
  }));
  cloth.name = 'Summit passing cloak';
  cloth.frustumCulled = false;
  parent.add(cloth);
  return t => {
    cloth.visible = t > 0 && t < 1;
    if (!cloth.visible) return;
    // Sweep behind the kneeling Keeper, then settle from the back of
    // his neck. The edge nearest his cheek is already below it on arrival.
    const wave = sin(PI * t), y = lerp(1.29, 1.08, t) + .44 * wave * (1 - ramp(t, .4, .43));
    cloth.position.set(lerp(-.08, 2.56, t), y, -.77 * wave);
    cloth.rotation.set(.1 * wave, (t - .5) * PI, -.12 * wave, 'YXZ');
    const width = .72 + .19 * t;
    cloth.scale.set(width, (y - .09 - .5 * wave) / -min.y, width);
    for (let i = 0; i < hem.count; i++) {
      const x = rest[3 * i], h = rest[3 * i + 1], z = rest[3 * i + 2];
      const tail = Math.max(0, -h / -min.y) ** 2 * wave;
      hem.setXYZ(i, x - .42 * tail, h + .18 * tail * cos(4 * x),
        z + tail * (.13 * sin(11 * x - t * PI) + .32));
    }
    hem.needsUpdate = true;
    geometry.computeVertexNormals();
  };
}

function contact(parent, x, z, w, d) {
  const disc = new THREE.CircleGeometry(1, 16), count = disc.attributes.position.count;
  const shade = new THREE.BufferAttribute(new Float32Array(count * 4), 4);
  for (let i = 0; i < count; i++) shade.setXYZW(i, 1, 1, 1, i ? 0 : .73);
  disc.setAttribute('color', shade);
  const shadow = new THREE.Mesh(disc, new THREE.MeshBasicMaterial({
    color: dark, vertexColors: true, transparent: true, depthWrite: false
  }));
  shadow.rotation.x = -PI / 2;
  shadow.position.set(x, .019, z);
  shadow.scale.set(w, d, 1);
  parent.add(shadow);
  return shadow;
}

// A small stage fixed to the line between the two feet, independent of
// which side of the arena the winning strike left Tavi on.
export function transfer(parent, files, teacher) {
  const stage = new THREE.Group(), farewell = new THREE.Group(), release = new THREE.Group();
  parent.add(stage);
  stage.add(farewell, release);
  const boy = giving(files.hero);
  const lamp = makeLantern(files.lantern, files.flick, { value: 1 });
  lamp.group.position.set(.19, .98, .28);
  lamp.group.rotation.y = .46;
  stage.add(boy.group, lamp.group);
  contact(stage, 0, 0, .54, .47);
  contact(farewell, 1.21, -1.69, .91, .61);
  const royal = contact(farewell, 2.79, 0, 1.52, 1.23);
  contact(release, 2.4, 0, .91, .62);
  const crown = circlet(), cage = prison(farewell);
  stage.add(crown);
  const heart = piece(farewell, new THREE.IcosahedronGeometry(.14, 1), light, 0, 0, 0);
  const trail = new THREE.InstancedMesh(new THREE.OctahedronGeometry(1),
    new THREE.MeshBasicMaterial({ color: light }), 13);
  trail.name = 'Summit Flick trail';
  trail.frustumCulled = false;
  farewell.add(trail);
  const elder = resting(files.orrin, 'orrin', { kneel: true, facing: -1.02 });
  elder.position.set(2.04, 0, .39);
  const rising = cast(files.keeper, 'keeper');
  rising.group.rotation.y = -1.15;
  wrapOf(rising.group, false);
  farewell.add(elder, rising.group);
  const halves = [-1, 1].map(side => {
    const mask = piece(farewell, new THREE.IcosahedronGeometry(.51, 1), 0x715475, 0, 0, 0);
    mask.scale.set(.56, 1.26, .45);
    piece(mask, new THREE.OctahedronGeometry(.19), gold, -.18 * side, .09, .89).scale.set(1.75, .36, .35);
    return mask;
  });
  const mantle = wrapOf(teacher, false);
  const cloth = passingCloak(files.cloak, release);
  const gifts = powers(release);
  // No second weapon in the hand. The reflection above the fallen crown
  // carries the shape of the gift while Tavi names its home.
  const echoMaterial = new THREE.MeshBasicMaterial({ color: light, transparent: true, depthWrite: false });
  const echoes = gifts.map(gift => {
    const reflection = gift.clone();
    reflection.traverse(o => { if (o.isMesh) o.material = echoMaterial; });
    release.add(reflection);
    return reflection;
  });
  const dust = new THREE.InstancedMesh(new THREE.OctahedronGeometry(1), new THREE.MeshBasicMaterial({ color: gold }), 48);
  const matrix = new THREE.Matrix4();
  dust.frustumCulled = false;
  release.add(dust);
  let giftAt, lastAge;

  function pass(age) {
    const fly = ramp(age, 132, 68), crack = ramp(age, 198, 41);
    const fall = ramp(age, 565, 54), roll = ramp(age, 619, 68), leap = ramp(age, 687, 54), rise = ramp(age, 741, 76);
    boy.pose(ramp(age, 0, 36) * (1 - fly), true);
    mantle(false);
    const p = flight(age);
    if (age > 0) {
      if (lamp.flick.parent !== farewell) farewell.add(lamp.flick);
      lamp.flick.position.copy(p);
      lamp.flick.scale.setScalar(p.size / SIZES.flick);
      lamp.flick.rotation.y = -1.18 + 2.58 * ramp(age, 110, 36);
    } else if (lamp.flick.parent !== lamp.seatNode) lamp.reseat();
    const dt = lastAge == null || age < lastAge ? 0 : (age - lastAge) / 60;
    lastAge = age;
    lamp.update(dt, { lit: 1 - ramp(age, 0, 38), door: ramp(age, 0, 12),
      home: age < 200, near: 1, posed: 'Sad' });
    // Follow the moving light, not the golden inlay on the arena floor.
    trail.visible = age > 0 && age < 222;
    if (trail.visible) {
      for (let i = 0; i < trail.count; i++) {
        const f = flight(Math.max(0, age - i * 1.7));
        const r = (.105 - .007 * i) * (1 - ramp(age, 200, 22));
        trail.setMatrixAt(i, matrix.makeScale(r, r * 1.36, r).setPosition(f.x, f.y, f.z + .018));
      }
      trail.instanceMatrix.needsUpdate = true;
    }
    heart.visible = fly > .93 && crack < 1;
    heart.position.copy(p);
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
    royal.position.x = lerp(2.79, 2.04, crack);
    royal.scale.set(1.52 - .68 * crack, 1.23 - .6 * crack, 1);
    // The prisoner behind the king remains at the far shoulder. Rise from
    // the kneel as the crown reaches him, never move the combatant in run.
    const x = 1.21, z = -1.69;
    teacher.position.set(x, 0, z);
    teacher.rotation.y = -1.15;
    teacher.visible = rise < .5;
    teacher.scale.set(1, 1 + .47 * rise, 1);
    rising.group.visible = !teacher.visible;
    rising.group.position.set(x, 0, z);
    rising.group.scale.y = .45 + .55 * rise;
    const y = lerp(lerp(2.21 - .68 * crack, .34, fall), 1.65 + .53 * rise, leap);
    crown.position.set(2.41 - .55 * crack - .14 * fall - .55 * roll - .16 * leap,
      y + 1.36 * sin(PI * leap), .31 + .08 * crack + .32 * fall - 2.4 * roll);
    crown.rotation.set(0, roll * PI * 2, PI / 2 * (fall - leap), 'ZYX');
    crown.scale.setScalar(1.58 - .66 * crack);
  }

  function give(n, { age, cloth: elapsed, echo, echoAge }, held) {
    const wrap = n === 4 ? ramp(elapsed, 8, 99) : 0, scatter = n === 4 ? ramp(elapsed, 106, 48) : 0;
    const creep = n ? 1 : ramp(age, 0, 120);
    teacher.visible = true;
    teacher.position.set(2.38, 0, 0);
    teacher.rotation.y = -PI / 2;
    teacher.scale.setScalar(1);
    const reach = giftAt == null ? 0 : 1 - ramp(age - giftAt, 7, 35);
    const lift = ramp(elapsed, 0, 28) * (1 - ramp(wrap, .65, .35));
    boy.pose(Math.max(n === 4 ? lift : ramp(held, 0, 44), reach), wrap === 0);
    lamp.update(0, { door: 1 });
    mantle(wrap === 1);
    cloth(wrap);
    gifts.forEach((gift, i) => {
      const t = giftAt == null ? 1 : ramp(age - giftAt, 0, 54);
      gift.visible = n === i + 1 && t < 1;
      gift.position.set(.38 + 1.26 * t, 1.13 + 1.53 * t, .53 - .69 * t);
      gift.scale.setScalar((.5 + .64 * sin(PI * t)) * (1 - ramp(t, .76, .24)));
      gift.rotation.z = -.53 + .98 * t;
      const reflection = echoes[i];
      reflection.visible = i === echo && i < n && t === 1 && echoAge < 153 && !wrap;
      if (reflection.visible) {
        const u = ramp(echoAge, 0, 153);
        echoMaterial.opacity = .68 * sin(PI * u);
        reflection.scale.setScalar(.45 + .19 * u);
        reflection.position.set(.82, .72 + .44 * u, .78);
        reflection.rotation.z = -.3 + .6 * u;
      }
    });
    crown.position.set(2.09 - 1.28 * creep, 1.65 - 1.51 * creep + .48 * sin(PI * creep), .16 + .61 * creep);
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
    reset() { giftAt = lastAge = undefined; },
    event(e, run) {
      if (e.type === 'say' && run.stepName === 'let' && /^let(Hammer|Dawn|Flame|Spear)$/.test(e.line)) giftAt = run.story.age;
    },
    draw(run, pair) {
      stage.visible = !!(pair?.king || pair?.gifts);
      if (!stage.visible) return;
      stage.position.copy(run.hero);
      stage.rotation.y = -Math.atan2(pair.zAxis, pair.xAxis);
      farewell.visible = pair.king;
      release.visible = !pair.king;
      if (pair.king) pass(run.stepName === 'crown' ? run.story.age ?? 0 : 0);
      else give(run.story.n, pair.gifts, run.buffer.holdTicks ?? 0);
    }
  };
}
