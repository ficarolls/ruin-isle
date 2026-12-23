// The sleeping village of the Hearth (src/levels/isle/hearth/village.js): houses of whitewashed stone under dark
// tile roofs, their shutters shut, a bell tower, the cold fire place with its ash, five grey figures round it and the
// bench. Simple good forms in a few colours, merged into one shape: one draw for the houses, one for the figures.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { GROUND } from '../../../../levels/isle/hearth/land.js';
import { BENCH, FIGURES, FIRE_PLACE, HOUSES, TOWER } from '../../../../levels/isle/hearth/village.js';

const WALL = [.78, .74, .67], BASE = [.48, .44, .40], ROOF = [.36, .22, .18], WOOD = [.30, .22, .16], SHUT = [.24, .30, .34], STONE = [.46, .44, .42];

/** A geometry with every vertex in colour `c`, moved by `matrix`. */
function painted(g, c, matrix) {
  g = g.index ? g.toNonIndexed() : g;
  if (matrix) g.applyMatrix4(matrix);
  const n = g.attributes.position.count, t = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) t.set(c, i * 3);
  g.setAttribute('_tint', new THREE.BufferAttribute(t, 3));
  g.deleteAttribute('uv');
  return g;
}

/** A pitched roof over w × d, ridge along x, `rise` high, overhanging a little. */
function roof(w, d, rise) {
  const x = w / 2 + .35, z = d / 2 + .45, pts = [
    [-x, 0, -z], [x, 0, -z], [x, rise, 0], [-x, rise, 0], [-x, 0, z], [x, 0, z]
  ];
  const tri = [0, 2, 1, 0, 3, 2, 4, 5, 2, 4, 2, 3, 0, 4, 3, 1, 2, 5];
  const pos = tri.flatMap(i => pts[i]);
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.computeVertexNormals();
  return g;
}

function house(h) {
  const parts = [], at = new THREE.Matrix4().makeRotationY(h.yaw).setPosition(h.x, GROUND, h.z), local = new THREE.Matrix4();
  const put = (g, c, x = 0, y = 0, z = 0, ry = 0) => parts.push(painted(g, c, local.makeRotationY(ry).setPosition(x, y, z).premultiply(at).clone()));
  put(new THREE.BoxGeometry(h.w + .3, .7, h.d + .3), BASE, 0, .2);
  put(new THREE.BoxGeometry(h.w, h.h, h.d), WALL, 0, h.h / 2);
  put(roof(h.w, h.d, h.w * .32), ROOF, 0, h.h);
  // The front, towards the fire: a shut door and two shut windows; a window on the back.
  put(new THREE.BoxGeometry(1.1, 2.1, .14), WOOD, 0, 1.05, h.d / 2 + .02);
  for (const s of [-1, 1]) {
    put(new THREE.BoxGeometry(1.0, 1.1, .12), SHUT, s * h.w * .3, h.h * .58, h.d / 2 + .02);
    put(new THREE.BoxGeometry(1.25, .14, .3), BASE, s * h.w * .3, h.h * .58 - .64, h.d / 2 + .08);
  }
  put(new THREE.BoxGeometry(.9, 1.0, .12), SHUT, h.w * .2, h.h * .6, -h.d / 2 - .02);
  // A chimney, cold.
  put(new THREE.BoxGeometry(.6, 1.6, .6), BASE, -h.w * .28, h.h + h.w * .22, -h.d * .18);
  return parts;
}

function tower() {
  const parts = [], { x, z, half, h } = TOWER;
  parts.push(painted(new THREE.BoxGeometry(half * 2 + .6, 1, half * 2 + .6), BASE, new THREE.Matrix4().setPosition(x, GROUND + .3, z)));
  parts.push(painted(new THREE.BoxGeometry(half * 2, h, half * 2), WALL, new THREE.Matrix4().setPosition(x, GROUND + h / 2, z)));
  // The belfry: four posts and the bell, under a pyramid roof.
  for (const [sx, sz] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) parts.push(painted(new THREE.BoxGeometry(.5, 3, .5), WALL, new THREE.Matrix4().setPosition(x + sx * (half - .25), GROUND + h + 1.5, z + sz * (half - .25))));
  parts.push(painted(new THREE.CylinderGeometry(.35, .9, 1.4, 10, 1, true), [.42, .34, .22], new THREE.Matrix4().setPosition(x, GROUND + h + 1.6, z)));
  parts.push(painted(new THREE.ConeGeometry(half * 1.55, 4, 4).rotateY(Math.PI / 4), ROOF, new THREE.Matrix4().setPosition(x, GROUND + h + 5, z)));
  return parts;
}

function firePlace() {
  const parts = [], { x, z, r } = FIRE_PLACE;
  for (let i = 0; i < 14; i++) {
    const a = i / 14 * Math.PI * 2;
    const g = new THREE.DodecahedronGeometry(.36, 0).scale(1.2, .8, 1);
    parts.push(painted(g, STONE, new THREE.Matrix4().makeRotationY(a * 3).setPosition(x + Math.cos(a) * r * .82, GROUND + .22, z + Math.sin(a) * r * .82)));
  }
  // The cold ash and two burnt logs.
  parts.push(painted(new THREE.CylinderGeometry(r * .72, r * .78, .16, 18), [.30, .29, .30], new THREE.Matrix4().setPosition(x, GROUND + .08, z)));
  for (const a of [.4, 2.1]) parts.push(painted(new THREE.CylinderGeometry(.13, .15, 1.5, 6).rotateZ(Math.PI / 2), [.10, .09, .09], new THREE.Matrix4().makeRotationY(a).setPosition(x, GROUND + .24, z)));
  // The bench, facing the fire.
  const b = new THREE.Matrix4().makeRotationY(BENCH.yaw).setPosition(BENCH.x, GROUND, BENCH.z);
  parts.push(painted(new THREE.BoxGeometry(BENCH.w, .12, BENCH.d), WOOD, new THREE.Matrix4().setPosition(0, .48, 0).premultiply(b)));
  for (const s of [-1, 1]) parts.push(painted(new THREE.BoxGeometry(.16, .46, BENCH.d * .8), WOOD, new THREE.Matrix4().setPosition(s * BENCH.w * .4, .23, 0).premultiply(b)));
  return parts;
}

/** A figure of grey ash: a hooded body, a head bowed to the fire, the arms folded in. */
function figure() {
  const profile = [[0, 0], [.34, 0], [.36, .2], [.30, .7], [.25, 1.05], [.20, 1.22], [0, 1.25]].map(([x, y]) => new THREE.Vector2(x, y));
  const cloak = new THREE.LatheGeometry(profile, 12);
  const head = new THREE.SphereGeometry(.15, 10, 8).translate(0, 1.36, .05);
  const hood = new THREE.SphereGeometry(.2, 10, 8, 0, Math.PI * 2, 0, Math.PI * .6).translate(0, 1.36, -.02);
  const arms = new THREE.CapsuleGeometry(.09, .42, 3, 6).rotateZ(Math.PI / 2).translate(0, .9, .22);
  return mergeGeometries([cloak, head, hood, arms].map(g => { g = g.index ? g.toNonIndexed() : g; g.deleteAttribute('uv'); return g; }));
}

export function makeVillage(toon) {
  const group = new THREE.Group();
  const geometry = mergeGeometries([...HOUSES.flatMap(house), ...tower(), ...firePlace()]);
  geometry.computeVertexNormals();
  const material = toon({
    key: 'hearth-village', vertexHead: 'attribute vec3 _tint; varying vec3 vTint;\n', vertex: 'vTint = _tint;\n',
    albedo: 'diffuseColor.rgb = vTint * (.9 + .16 * vnoise(vAt.xz * 1.7 + vAt.y * 2.1));\n'
  });
  material.onBeforeCompile = (compile => shader => { compile(shader); shader.fragmentShader = 'varying vec3 vTint;\n' + shader.fragmentShader; })(material.onBeforeCompile);
  const village = new THREE.Mesh(geometry, material);
  village.castShadow = village.receiveShadow = true;
  group.add(village);
  // The five: ash grey whatever the hour, a little lilac in their folds, until the Hearth's fire wakes them.
  const people = new THREE.InstancedMesh(figure(), toon({ key: 'hearth-ash-folk', ash: false, albedo: 'diffuseColor.rgb = mix(vec3(.40, .39, .43), vec3(.62, .60, .62), smoothstep(.2, 1.3, vAt.y - 2.));\n' }), FIGURES.length);
  const m = new THREE.Matrix4(), q = new THREE.Quaternion(), s = new THREE.Vector3(), p = new THREE.Vector3(), Y = new THREE.Vector3(0, 1, 0);
  FIGURES.forEach((f, i) => people.setMatrixAt(i, m.compose(p.set(f.x, GROUND, f.z), q.setFromAxisAngle(Y, f.yaw), s.setScalar(f.tall / 1.42))));
  people.castShadow = true;
  group.add(people);
  return group;
}
