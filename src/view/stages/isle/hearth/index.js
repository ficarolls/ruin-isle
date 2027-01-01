// The Hearth has always-drawn land, a plain village and a streamed full picture.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { BOX, GROUND, HEARTH } from '../../../../levels/isle/hearth/land.js';
import { BASE } from '../shapes.js';
import { inCrown, makeBodyLand } from './land.js';
import { BACK_TREES, FIGURES, FIRE_PLACE, HOUSES, TOWER, TREE, WAKE } from '../../../../levels/isle/hearth/village.js';
import { BOARDS, DOORS, FIRE_LIGHT, SHELLS, into, out } from '../../../../levels/isle/hearth/shell.js';
import { topOf } from '../../../../board.js';
import { MAP_QUARTERS, blockMaterial, doorBlocks, staticBlocks } from './blocks.js';
import { makePeople } from './people.js';
import { footShut, makeFootSigns } from './foot.js';
import { makeHearthMist } from './mist.js';
import { makePoolMap, poolUniforms, POOL_HEAD, POOL_LIGHT } from './pools.js';


/** The picture of an empty Hearth at `HEARTH`, its ground `GROUND` high: the isle's, and the lab yard's own. */
export const emptyHearth = (HEARTH, GROUND) => ({
  name: 'hearth', grid: true,
  shapes: [{ role: 'ground', disc: { x: HEARTH.x, z: HEARTH.z, r: HEARTH.r }, y0: BASE, y1: GROUND }],
  build({ toon }) {
    const group = new THREE.Group();
    const ring = new THREE.Mesh(new THREE.TorusGeometry(1.4, .35, 8, 24).rotateX(Math.PI / 2).translate(HEARTH.fire.x, GROUND + .2, HEARTH.fire.z),
      toon({ key: 'isle-ring', albedo: 'diffuseColor.rgb = vec3(.36, .35, .37) * (.8 + .3 * vnoise(vAt.xz * 4.));' }));
    ring.castShadow = true;
    const embers = new THREE.Mesh(new THREE.CircleGeometry(1.1, 24).rotateX(-Math.PI / 2).translate(HEARTH.fire.x, GROUND + .08, HEARTH.fire.z),
      toon({ key: 'isle-embers', albedo: 'diffuseColor.rgb = vec3(.1); glow = uNightGlow * vec3(1.6, .82, .32) * (.55 + .45 * vnoise(vAt.xz * 3. + uTime * 1.7));' }));
    group.add(ring, embers);
    return { group };
  }
});

// Chimneys smoke as the village wakes: the bakery's from the first fire (from the glide the waiting village shows a
// breath of life), from two fires the two stacks ahead of who comes in by the south gap. Each cap is the highest point
// of its house in public/hearth.glb (tools/hearth.py places the stacks). One mesh, one draw.
const CHIMNEYS = [
  { x: -11.92, y: 9.59, z: -163.91, from: 1 },   // house 5, the bakery
  { x: 9.42, y: 13.48, z: -197.40, from: 2 },    // house 0, the tall one north-east
  { x: -13.22, y: 10.56, z: -194.97, from: 2 }   // house 8, the long one north-west
];
function chimneySmoke() {
  const plane = () => new THREE.PlaneGeometry(1.3, 9, 1, 12).translate(0, 4.5, 0);
  const plume = ({ x, y, z, from }, i) => {
    const g = mergeGeometries([plane(), plane().rotateY(Math.PI / 2)]), n = g.attributes.position.count;
    g.translate(x, y, z);
    g.setAttribute('aBase', new THREE.Float32BufferAttribute(Array.from({ length: n }, () => [x, y, z, from + i * 10]).flat(), 4));
    return g;
  };
  const geometry = mergeGeometries(CHIMNEYS.map(plume));
  const uTime = { value: 0 }, uLook = { value: 0 };
  const mesh = new THREE.Mesh(geometry, new THREE.ShaderMaterial({
    uniforms: { uTime, uLook }, transparent: true, depthWrite: false, side: THREE.DoubleSide,
    vertexShader: /* glsl */`
uniform float uTime, uLook; attribute vec4 aBase; varying vec2 vUv; varying float vPhase;
void main() {
  vUv = uv;
  // aBase.w: the look it smokes from, plus ten times its index (each plume its own sway).
  float from = mod(aBase.w, 10.), seed = floor(aBase.w / 10.);
  vPhase = seed * 2.1;
  vec3 p = position - aBase.xyz;
  float up = p.y / 9.;
  p.x += sin(up * 4. - uTime * .7 + vPhase) * .7 * up + up * up * 2.2;
  p.z += cos(up * 3. - uTime * .5 + vPhase) * .5 * up;
  p.xz *= 1. + up * 1.6;
  p *= step(from - .5, uLook);
  gl_Position = projectionMatrix * modelViewMatrix * vec4(p + aBase.xyz, 1.);
}`,
    fragmentShader: 'uniform float uTime; varying vec2 vUv; varying float vPhase; void main() { float a = (1. - abs(vUv.x - .5) * 2.) * smoothstep(0., .1, vUv.y) * (1. - smoothstep(.45, 1., vUv.y)) * (.75 + .25 * sin(vUv.y * 9. - uTime * 1.3 + vPhase)); gl_FragColor = vec4(vec3(.80, .78, .75), a * .42); }'
  }));
  mesh.name = 'HearthChimneySmoke';
  mesh.renderOrder = 4;
  mesh.frustumCulled = false;
  return {
    mesh,
    update(run, dt) {
      uLook.value = Math.min(4, run.lit?.length ?? 0);
      mesh.visible = uLook.value > 0 && run.part !== 'terrace';
      if (dt > 0) uTime.value += dt;
    }
  };
}

const STATIC = staticBlocks();
const QUARTERS = Object.keys(MAP_QUARTERS);
const MAP_NODES = QUARTERS.map(part => 'Map' + part[0].toUpperCase() + part.slice(1));
const VILLAGE_COLD = 'vec3 cold = vec3(dot(diffuseColor.rgb, vec3(.30, .55, .15))) * vec3(.66, .72, .86); diffuseColor.rgb = mix(cold, diffuseColor.rgb, mix(.23, 1., step(.5, uLook)));';
const SLOT = { head: 'varying float vSlot;\n', vertexHead: 'attribute float aSlot;\n', vertex: 'vSlot = aSlot;' };
const PENNANT_WIND = `
vec3 at = (modelMatrix * vec4(transformed, 1.)).xyz;
float hem = clamp((1. - vStone.r) / .16, 0., 1.);
float breeze = sin(uTime * 2.3 + at.x * .91 + at.z * .72);
vec3 sway = vec3(.058 * breeze, .028 * sin(uTime * 3.1 + at.x), .081 * breeze) * hem;
transformed += inverse(mat3(modelMatrix)) * sway;
`;

function tag(geometry, slot) {
  geometry.setAttribute('aSlot', new THREE.Float32BufferAttribute(new Float32Array(geometry.attributes.position.count).fill(slot), 1));
  return geometry;
}

function atlasGeometry(mesh, withColor = false) {
  const { position, normal, uv, color } = mesh.geometry.attributes;
  const geometry = new THREE.BufferGeometry().setIndex(mesh.geometry.index);
  // The GLB positions and normals are quantized in each mesh's local frame. Decode before baking the transforms.
  for (const [name, source] of [['position', position], ['normal', normal]]) {
    const array = new Float32Array(source.count * 3);
    for (let i = 0; i < source.count; i++) {
      array[i * 3] = source.getX(i);
      array[i * 3 + 1] = source.getY(i);
      array[i * 3 + 2] = source.getZ(i);
    }
    geometry.setAttribute(name, new THREE.BufferAttribute(array, 3));
  }
  geometry.setAttribute('uv', uv);
  if (withColor) {
    const white = () => new THREE.BufferAttribute(new Uint8Array(position.count * 4).fill(255), 4, true);
    geometry.setAttribute('color', color ?? white());
  }
  return geometry.applyMatrix4(mesh.matrixWorld);
}

function mergeBatch(geometries) {
  const merged = mergeGeometries(geometries);
  for (const geometry of geometries) geometry.dispose();
  return merged;
}

function fireTongues(toon) {
  const tongues = [
    [-.29, .09, .47, 1.73, -.27], [.26, .12, .44, 1.56, .33],
    [-.04, -.18, .56, 2.38, -.21], [.05, .28, .36, 1.26, .28]
  ].map(([x, z, radius, height, curl], i) => {
    const shape = [[.45, 0], [.90, .12], [1, .26], [.78, .46], [.43, .67], [.26, .82], [.10, .94], [0, 1]];
    const g = new THREE.LatheGeometry(shape.map(([r, y]) => new THREE.Vector2(r * radius, y * height)), 9);
    const p = g.attributes.position;
    for (let j = 0; j < p.count; j++) {
      const y = p.getY(j) / height;
      p.setXYZ(j, x + p.getX(j) + curl * y * y, p.getY(j), z + p.getZ(j) + .13 * y * y);
    }
    g.computeVertexNormals();
    g.setAttribute('aPhase', new THREE.Float32BufferAttribute(new Float32Array(p.count).fill(i * 1.8), 1));
    return g;
  });
  const geometry = mergeGeometries(tongues);
  for (const tongue of tongues) tongue.dispose();
  const material = toon({ key: 'hearth-flame', ash: false, vertexHead: 'attribute float aPhase;',
    head: 'varying float vFlameHeight; varying float vFlicker;',
    vertex: `
      float wave = uTime * 7. + aPhase;
      float tip = smoothstep(.11, 1., uv.y);
      transformed.xz += tip * vec2(.13 * sin(wave - uv.y * 3.), .09 * cos(wave * .79 + uv.y * 2.));
      transformed.y *= 1. + tip * (.08 * sin(wave) + .05 * sin(wave * 1.9));
      vFlameHeight = uv.y; vFlicker = .5 + .5 * sin(wave - uv.y * 8.);`,
    albedo: `
      float edge = 1. - max(0., dot(n, v));
      float heat = (1. - smoothstep(.27, 1., vFlameHeight)) * (1. - .66 * edge);
      glow = mix(vec3(1.2, .34, .045), vec3(2.6, 1.78, .71), heat);
      glow *= (.83 + .27 * vFlicker + .26 * heat) * uNightGlow;`,
    after: 'outgoingLight = glow;' });
  return new THREE.Mesh(geometry, material);
}

// The houses' roofs and the tower's floors (not the planks over the roads, which one walks under).
const ROOFED = BOARDS.filter(b => !b.plank);
// Inside the walls everything under the roof; under the eaves' overhang outside them only the roof's thickness (a blind
// player by a wall saw the eye squeezed into the hero's head, looking up at the sky).
const insideWalls = (x, z) => HOUSES.some(h => { const { a, f } = into(h, x, z); return Math.abs(a) < h.w / 2 + .1 && Math.abs(f) < h.d / 2 + .1; }) ||
  Math.hypot(x - TOWER.x, z - TOWER.z) < TOWER.half + .3;
const underRoof = (x, y, z) => {
  if (Math.abs(x - HEARTH.x) > 40 || Math.abs(z - HEARTH.z) > 40) return false;
  // Under the eaves' overhang only the roof's own thickness: the eye may stand below it.
  const inside = insideWalls(x, z);
  for (const b of ROOFED) { const top = topOf(b, x, z); if (top !== null && y < top + .3 && y > (inside ? GROUND - 1 : top - .6)) return inside ? 'roof' : 'eave'; }
  return false;
};
// The rooms behind the doors: inside one the eye stands between the hero and the door, looking in (the roof and the
// walls round it left it close behind the head, facing a wall).
const ROOMS = DOORS.map(d => {
  const h = HOUSES[d.house], s = SHELLS[d.house];
  // Just inside the door (the book house's is off the middle): the eye stands toward it from the hero.
  return { h, floor: s.door.base, top: s.door.base + h.eave, door: out(h, s.door.a, s.door.f - .8) };
});
const roomOf = (x, y, z) => ROOMS.find(({ h, floor, top }) => {
  if (y < floor - .5) return false;
  // Up into the roof's hollow, to half a metre under the roof itself (the book house's eaves are 2.6 m).
  let roof = null;
  for (const b of ROOFED) { const t = topOf(b, x, z); if (t !== null && (roof === null || t > roof)) roof = t; }
  if (y > (roof !== null ? Math.max(top, roof - .5) : top)) return false;
  const { a, f } = into(h, x, z);
  return Math.abs(a) < h.w / 2 - .1 && Math.abs(f) < h.d / 2 - .1;
}) ?? null;
// The planks between roofs: the eye keeps out of them (a blind player saw a plank's underside fill the picture), so it
// comes in front of them.
const PLANKS = BOARDS.filter(b => b.plank);
const inPlank = (x, y, z) => PLANKS.some(b => { const top = topOf(b, x, z); return top !== null && Math.abs(y - top) < .5; });
const VILLAGE_TREES = [TREE, ...BACK_TREES];
const inVillageCrown = (x, y, z) => VILLAGE_TREES.some(({ crown, y: base = GROUND, x: tx, z: tz }) =>
  y > base + crown.y0 && y < base + crown.y1 && Math.hypot(x - tx, z - tz) < crown.r + .3);
// The Hearth's own living circle round its camp fire: from the first rest by the lit fire, wider with every fire lit
// (behind the houses, to the gardens, to the fields, to the shore). The isle's colour wave draws it (make.js).
const LIVING = [0, 30, 42, 62, 120];
// After the meadow's fire, before the camp fire takes, the village waits in colour: the square to the house fronts and
// their roofs, a red-and-gold spot in the silver land seen from the glide; the camp fire then grows it to look 1.
const WAITING = 21;
const hearthStory = run => run.part === 'hearth' ? run.story : run.parts?.hearth?.story;
const lookOf = run => Math.min(4, run.lit?.length ?? 0);
const flameScale = look => .5 + FIRE_LIGHT[look] / FIRE_LIGHT.at(-1) * 1.1;
const fireBox = { x0: -72, x1: 72, z0: -334, z1: -150 };
const fires = LIVING.map(reach => ({ x: FIRE_PLACE.x, z: FIRE_PLACE.z, reach, box: fireBox }));
const waiting = { x: FIRE_PLACE.x, z: FIRE_PLACE.z, reach: WAITING, box: fireBox };
const dark = [], lights = FIRE_LIGHT.map((size, look) => [{
  x: FIRE_PLACE.x, y: FIRE_PLACE.high + flameScale(look), z: FIRE_PLACE.z,
  r: Math.min(LIVING[look] || 8, 8 + size * 1.45), strength: 1.15 + size * .17
}]);

export const hearthView = {
  name: 'hearth',
  fire: run => hearthStory(run)?.kindled ? fires[lookOf(run)] : lookOf(run) > 0 ? waiting : null,
  lights: run => hearthStory(run)?.kindled ? lights[lookOf(run)] : dark,
  // the trees' crowns are no place for the eye (in one it saw only leaves)
  // nor a house under its roof; inside a room, though, the eye may stand in the room (its walls still stop it)
  /** Its full picture is asked for from the first leap on, while he glides toward it from the meadow. */
  ahead: run => run.part === 'meadow' && run.hero && run.hero.cloak > 0 && (run.lit?.length ?? 0) > 0,
  /** Its plinths, stairs and walls are drawn as the rules have them (check.py ground): no margin round them for the eye. */
  exactLand: (x, z) => x > BOX.x0 && x < BOX.x1 && z > BOX.z0 && z < BOX.z1,
  /** In a room: the eye's way in (`aim`, the camera's yaw) and a wider lens. */
  room: run => {
    const h = run.hero, room = run.part === 'hearth' && h ? roomOf(h.x, h.y, h.z) : null;
    return room ? { aim: Math.atan2(-(room.door.x - h.x), -(room.door.z - h.z)), lens: 14 } : null;
  },
  eyeBlock: (x, y, z) => inVillageCrown(x, y, z) || (x < -20 && inCrown(x, y, z)) || !roomOf(x, y, z) && underRoof(x, y, z) || inPlank(x, y, z),
  files: ['hearth'],
  shapes: [{ role: 'ground', geometry: STATIC }],
  build({ toon, cue }) {
    const pools = poolUniforms();
    const land = makeBodyLand(toon, pools);
    const smoke = chimneySmoke(), signs = makeFootSigns();
    land.group.add(smoke.mesh, signs.mesh);
    const greeted = new Set();
    let bellIn = 9, gullsIn = 14, seed = 3;
    const next = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
    return {
      group: land.group, pools, greeted,
      reset(run, fresh) { if (fresh) greeted.clear(); },
      update(run, { dt, camera }) {
        if (camera && run.hero) land.update(camera.position, run.hero);
        smoke.update(run, dt);
        signs.update(run, dt);
        if (!(dt > 0) || run.status !== 'play') return;
        if (run.part === 'hearth' && (bellIn -= dt) <= 0) { bellIn = 16 + next() * 12; cue?.({ type: 'bell', x: TOWER.x, z: TOWER.z }); }
        if ((run.part === 'hearth' || run.part === 'meadow') && (gullsIn -= dt) <= 0) {
          gullsIn = 22 + next() * 16;
          cue?.({ type: 'gulls', x: run.hero.x + (next() - .5) * 40, z: run.hero.z + (next() - .5) * 40 });
        }
      }
    };
  },
  async load({ toon, group: stage, optionalModel, disposeModel, warm }, files, breathe, built) {
    const group = new THREE.Group();
    const material = blockMaterial(toon, 'hearth-blocks');
    const add = (name, geometry, mat, cast = false, receive = true) => {
      const mesh = new THREE.Mesh(geometry, mat);
      mesh.name = name;
      mesh.castShadow = cast;
      mesh.receiveShadow = receive;
      group.add(mesh);
      return mesh;
    };
    add('HearthBlocks', staticBlocks({ skip: { houses: true, tower: true, paving: true, props: true, people: true } }), material);
    await breathe();

    const looks = built?.pools ?? poolUniforms();
    const uLit = { value: new Float32Array(QUARTERS.length) };
    const scene = files.hearth.scene;
    const node = name => scene.getObjectByName(name);
    const atlas = node('Paving').material.map;
    const villageMaterial = (key, options = {}) => toon({ key, map: atlas, ash: false, uniforms: looks,
      head: 'uniform float uLook;\n', albedo: VILLAGE_COLD, ...options });
    scene.updateMatrixWorld(true);
    const houses = [atlasGeometry(node('Tower'), true)], windows = [];
    for (const [rank, i] of WAKE.entries()) {
      houses.push(atlasGeometry(node(`House${i}`), true));
      windows.push({ geometry: tag(atlasGeometry(node(`House${i}Glass`)), rank), look: rank < 3 ? 1 : rank < 7 ? 2 : 3 });
      await breathe();
    }
    const square = ['Paving', 'SquareProps', 'Look2', 'Look3', 'Look4'].map((name, i) =>
      tag(atlasGeometry(node(name), true), i < 2 ? 0 : i));
    const texture = makePoolMap(windows, square[3]);
    add('HearthHouses', mergeBatch(houses), villageMaterial('hearth-houses', {
      vertexColors: true, head: POOL_HEAD, albedo: 'diffuseColor.rgb *= vStone.rgb;\n' + VILLAGE_COLD, after: POOL_LIGHT
    }), true);
    add('HearthGlass', mergeBatch(windows.map(w => w.geometry)), villageMaterial('hearth-glass', {
      ...SLOT, head: SLOT.head + 'uniform float uLook;\n',
      albedo: `
        float look = 1. + step(2.5, vSlot) + step(6.5, vSlot);
        float lit = step(look - .5, uLook);
        glow = diffuseColor.rgb * (1.6 * lit * uNightGlow);
        diffuseColor.rgb *= mix(.30, 1., lit);`
    }));
    add('HearthSquare', mergeBatch(square), villageMaterial('hearth-square', {
      vertexColors: true, head: POOL_HEAD, vertexHead: SLOT.vertexHead,
      vertex: 'if (uLook + .5 < aSlot) transformed = vec3(0.);',
      albedo: VILLAGE_COLD + '\nglow = diffuseColor.rgb * (1. - vStone.g) * (1.9 * uNightGlow);',
      after: POOL_LIGHT
    }));
    // The atlas gives the coast its rim colour. The green channel keeps that rim dark as the quarter lights.
    add('HearthMap', mergeBatch(MAP_NODES.map((name, i) => tag(atlasGeometry(node(name), true), i))), villageMaterial('hearth-map', {
      ...SLOT, head: SLOT.head + 'uniform float uLit[4];\n', uniforms: { ...looks, uLit }, vertexColors: true,
      // A lit quarter warms toward gold, not to a flat bright patch: the stone stays a little darker than the paving
      // round it under the fire's light, and the paving's own rings and joints show through it.
      albedo: `
        vec3 gold = mix(vec3(.38, .23, .10), vec3(.54, .35, .15), vStone.g);
        diffuseColor.rgb = mix(diffuseColor.rgb, gold * mix(.67, 1., vStone.g), uLit[int(vSlot + .5)] * .26) * .84;
        vec2 mq = vAt.xz - vec2(${FIRE_PLACE.x.toFixed(1)}, ${FIRE_PLACE.z.toFixed(1)});
        float mr = length(mq), ma = atan(mq.y, mq.x), mring = floor(mr / 1.3);
        float mjoint = max(step(.93, fract(mr / 1.3)), step(.95, fract(ma / 6.2832 * (10. + mring * 5.))));
        diffuseColor.rgb *= 1. - .22 * mjoint;`
    }));
    // The grey people are stone stand-ins at every look, until their rigged models replace them.
    const stone = villageMaterial('hearth');
    const villagers = FIGURES.map(figure => ({ figure,
      stand: add(`HearthStone-${figure.name}`, atlasGeometry(node(`Villager${figure.slot}`)), stone, true)
    }));
    const people = makePeople(group, villagers, optionalModel, disposeModel, built?.greeted ?? new Set(), toon, warm);
    add('TreeCrown', atlasGeometry(node('TreeCrown'), true), villageMaterial('hearth-crown', {
      vertexColors: true, albedo: 'diffuseColor.rgb *= vStone.rgb;\n' + VILLAGE_COLD
    }), true);
    add('Pennants', atlasGeometry(node('Pennants'), true), villageMaterial('hearth-pennants', { vertexColors: true, vertex: PENNANT_WIND }));
    await breathe();

    const doors = doorBlocks(), uOpen = { value: new Float32Array(doors.length) };
    const doorMaterial = blockMaterial(toon, 'hearth-doors', {
      vertexHead: SLOT.vertexHead + 'uniform float uOpen[3];\n',
      vertex: 'vTint = _tint; if (uOpen[int(aSlot)] > .5) transformed = vec3(0.);', uniforms: { uOpen }
    });
    const doorMesh = add('HearthDoors', mergeBatch(doors.map((door, i) => tag(door.geometry, i))), doorMaterial, false, false);
    await breathe();

    // The warm air over the camp fire, seen: a soft column of rising shimmer once the fire burns (it lifts a glider).
    // Its outside only: an eye inside it saw half the picture tinted, with a hard seam.
    const column = new THREE.Mesh(new THREE.CylinderGeometry(5.2, 4, 40, 24, 1, true).translate(FIRE_PLACE.x, 2 + 20, FIRE_PLACE.z),
      toon({ key: 'hearth-column', ash: false, transparent: true,
        albedo: 'float rise = fract(vAt.y * .045 - uTime * .35 + vnoise(vec2(atan(vAt.z + 180., vAt.x) * 3., vAt.y * .1)) * .4); diffuseColor.rgb = vec3(1., .78, .45); diffuseColor.a = .10 * smoothstep(40., 4., vAt.y - 2.) * smoothstep(0., 3., vAt.y - 2.) * (.5 + .5 * smoothstep(.4, 1., rise)); glow = vec3(.5, .32, .12) * diffuseColor.a * (4. * uNightGlow);' }));
    column.material.depthWrite = false;
    column.name = 'HearthColumn';
    group.add(column);
    // The camp fire: a flame of gold that grows with the fires lit, and its light on the paving.
    const flame = fireTongues(toon);
    flame.position.set(FIRE_PLACE.x, FIRE_PLACE.high - .3, FIRE_PLACE.z);
    flame.name = 'HearthFlame';
    group.add(flame);
    const mist = makeHearthMist();
    group.add(mist.mesh);
    group.visible = false;
    stage.add(group);
    return { group, doors: doors.map(d => d.name), doorMesh, uOpen, looks, uLit, texture, flame, column, mist, people };
  },
  show({ group, looks, texture, people }, on) {
    group.visible = on;
    if (on) people.start();
    if (on || looks.uPoolMap.value === texture) looks.uPoolMap.value = on ? texture : null;
  },
  drop({ group, looks, texture, people }) {
    people.dispose();
    group.removeFromParent();
    if (looks.uPoolMap.value === texture) looks.uPoolMap.value = null;
    texture.dispose();
    for (const mesh of group.children) {
      mesh.geometry.dispose();
      mesh.material.dispose();
    }
  },
  reset(full, run) { hearthView.update(full, run); },
  event(full, e, run) {
    if (e.type === 'dash' && run.part === 'hearth' && run.hero.roll) full.people.roll(e, lookOf(run));
    if (e.type === 'hearthFire') full?.people?.fireTook();
    if (e.type === 'folkTalk') full?.people?.turnTo(e.name, e.x, e.z);
    if (e.type === 'folkStartle') full?.people?.startle(e.name);
    if (e.type === 'footShut') footShut();
    if (e.type === 'heartWakes') full?.people?.heartWoke();
  },
  update({ doors, doorMesh, uOpen, looks, uLit, flame, column, mist, people }, run, frame) {
    const hearth = run.part === 'hearth' ? run : run.parts?.hearth;
    for (const [i, name] of doors.entries()) uOpen.value[i] = Number(hearth?.gates?.[`door-${name}`] === 'open');
    doorMesh.visible = uOpen.value.includes(0);
    const look = lookOf(run), lit = !!hearthStory(run)?.kindled;
    people.update(run, look, frame?.dt);
    flame.visible = column.visible = lit;
    looks.uLook.value = look;
    mist.update(look, frame);
    for (const [i, part] of QUARTERS.entries()) uLit.value[i] = Number(run.lit?.includes(part) ?? false);
    if (lit) flame.scale.setScalar(flameScale(look));
  }
};
