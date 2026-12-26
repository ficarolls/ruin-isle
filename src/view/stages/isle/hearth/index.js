// The Hearth has always-drawn land, a plain village and a streamed full picture.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { GROUND, HEARTH } from '../../../../levels/isle/hearth/land.js';
import { BASE } from '../shapes.js';
import { inCrown, makeBodyLand } from './land.js';
import { BACK_TREES, FIGURES, FIRE_PLACE, TOWER, TREE, WAKE } from '../../../../levels/isle/hearth/village.js';
import { BOARDS, FIRE_LIGHT } from '../../../../levels/isle/hearth/shell.js';
import { topOf } from '../../../../board.js';
import { MAP_QUARTERS, WAKES, blockMaterial, doorBlocks, staticBlocks } from './blocks.js';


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

const STATIC = staticBlocks();
const MAP_NODES = Object.fromEntries(Object.keys(MAP_QUARTERS).map(part => ['Map' + part[0].toUpperCase() + part.slice(1), part]));
const VILLAGE_COLD = 'vec3 cold = vec3(dot(diffuseColor.rgb, vec3(.30, .55, .15))) * vec3(.66, .72, .86); diffuseColor.rgb = mix(cold, diffuseColor.rgb, mix(.23, 1., step(.5, uLook)));';
const PENNANT_WIND = `
vec3 at = (modelMatrix * vec4(transformed, 1.)).xyz;
float hem = clamp((1. - vStone.r) / .16, 0., 1.);
float breeze = sin(uTime * 2.3 + at.x * .91 + at.z * .72);
vec3 sway = vec3(.058 * breeze, .028 * sin(uTime * 3.1 + at.x), .081 * breeze) * hem;
transformed += inverse(mat3(modelMatrix)) * sway;
`;
const VILLAGER_IDLE = `
vec3 at = (modelMatrix * vec4(transformed, 1.)).xyz;
float phase = uTime * 1.75 + uPerson.x * .44 + uPerson.z * .35;
float upper = smoothstep(.35, .98, (at.y - uPerson.y) / uPerson.w);
float breath = sin(phase);
vec2 sway = vec2(sin(phase * .61), cos(phase * .57)) * .018;
vec3 shift = vec3((at.xz - uPerson.xz) * breath * .025 + sway, breath * .012).xzy;
transformed += inverse(mat3(modelMatrix)) * shift * upper;
`;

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
const underRoof = (x, y, z) => {
  if (Math.abs(x - HEARTH.x) > 40 || Math.abs(z - HEARTH.z) > 40) return false;
  for (const b of ROOFED) { const top = topOf(b, x, z); if (top !== null && y < top + .3 && y > GROUND - 1) return true; }
  return false;
};
const VILLAGE_TREES = [TREE, ...BACK_TREES];
const inVillageCrown = (x, y, z) => VILLAGE_TREES.some(({ crown, y: base = GROUND, x: tx, z: tz }) =>
  y > base + crown.y0 && y < base + crown.y1 && Math.hypot(x - tx, z - tz) < crown.r + .3);
// The Hearth's own living circle round its camp fire: from the first rest by the lit fire, wider with every fire lit
// (to the houses' doors, behind the houses, to the fields, to the shore). The isle's colour wave draws it (make.js).
const LIVING = [0, 24, 36, 62, 120];
// The five grey villagers are stand-ins (the driver's word, 26 Dec): they stay stone until rigged models of the same names come.
const GREY_STANDINS = true;
const hearthStory = run => (run.part === 'hearth' ? run.story : run.parts?.hearth?.story) ?? {};
export const hearthView = {
  name: 'hearth',
  fire: run => hearthStory(run).kindled ? { x: FIRE_PLACE.x, z: FIRE_PLACE.z, reach: LIVING[Math.min(4, run.lit?.length ?? 0)], box: { x0: -72, x1: 72, z0: -334, z1: -150 } } : null,
  // the trees' crowns are no place for the eye (in one it saw only leaves)
  // nor a house under its roof (its rooms too: there the eye comes close to the hero instead of going over the roof)
  eyeBlock: (x, y, z) => inVillageCrown(x, y, z) || (x < -20 && inCrown(x, y, z)) || underRoof(x, y, z),
  files: ['hearth'],
  shapes: [{ role: 'ground', geometry: STATIC }],
  build({ toon, cue }) {
    const land = makeBodyLand(toon);
    let bellIn = 9, gullsIn = 14, seed = 3;
    const next = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
    return {
      group: land.group,
      update(run, { dt, camera }) {
        if (camera && run.hero) land.update(camera.position, run.hero);
        if (!(dt > 0) || run.status !== 'play') return;
        if (run.part === 'hearth' && (bellIn -= dt) <= 0) { bellIn = 16 + next() * 12; cue?.({ type: 'bell', x: TOWER.x, z: TOWER.z }); }
        if ((run.part === 'hearth' || run.part === 'meadow') && (gullsIn -= dt) <= 0) {
          gullsIn = 22 + next() * 16;
          cue?.({ type: 'gulls', x: run.hero.x + (next() - .5) * 40, z: run.hero.z + (next() - .5) * 40 });
        }
      }
    };
  },
  async load({ toon, group: stage }, files, breathe) {
    const group = new THREE.Group();
    const material = blockMaterial(toon, 'hearth-blocks');
    const meshes = new Set();
    const add = (name, geometry, mat, cast = true, receive = true) => {
      const mesh = new THREE.Mesh(geometry, mat);
      mesh.name = name;
      mesh.castShadow = cast;
      mesh.receiveShadow = receive;
      group.add(mesh);
      return mesh;
    };
    add('HearthBlocks', staticBlocks({ skip: { houses: true, tower: true, paving: true, props: true, people: true } }), material);
    await breathe();

    const looks = { uLook: { value: 0 } };
    const mapLit = Object.fromEntries(Object.keys(MAP_QUARTERS).map(part => [part, { value: 0 }]));
    const atlas = files.hearth.scene.getObjectByName('Paving').material.map;
    const villageMaterial = (key, options = {}) => toon({ key, map: atlas, ash: false, uniforms: looks,
      head: 'uniform float uLook;\n', albedo: VILLAGE_COLD, ...options });
    const village = villageMaterial('hearth'), houses = villageMaterial('hearth-houses');
    // Lambert multiplies the plaster's vertex tint with the atlas before the Hearth's look tint.
    houses.vertexColors = true;
    // Light the first three houses, then four more, then the rest, in the order the player reaches them.
    const glass = [1, 2, 3].map(look => toon({ key: `hearth-glass-${look}`, map: atlas, ash: false, uniforms: looks,
      head: 'uniform float uLook;\n',
      albedo: `float lit = step(${look - .5}, uLook); glow = diffuseColor.rgb * (1.6 * lit * uNightGlow); diffuseColor.rgb *= mix(.30, 1., lit);` }));
    const pennants = villageMaterial('hearth-pennants', { vertexColors: true, vertex: PENNANT_WIND });
    const lanterns = villageMaterial('hearth-lanterns', { vertexColors: true,
      albedo: 'glow = diffuseColor.rgb * (1. - vStone.g) * (1.9 * uNightGlow);' });
    const lookObjects = [];
    files.hearth.scene.updateMatrixWorld(true);
    files.hearth.scene.traverse(o => {
      if (!o.isMesh) return;
      const part = MAP_NODES[o.name];
      const pane = /^House(\d+)Glass$/.exec(o.name);
      const rank = pane ? WAKE.indexOf(Number(pane[1])) : -1;
      const villager = /^Villager(\d+)(Awake)?$/.exec(o.name);
      const awake = Boolean(villager?.[2]);
      const addedAt = /^Look([234])$/.exec(o.name);
      const figure = villager && FIGURES[Number(villager[1])];
      const awakeMaterial = () => {
        const floor = new THREE.Box3().setFromObject(o).min.y;
        return toon({ key: `hearth-awake-${villager[1]}`, map: atlas, ash: false,
          uniforms: { uPerson: { value: new THREE.Vector4(figure.x, floor, figure.z, figure.tall) } },
          head: 'uniform vec4 uPerson;', vertex: VILLAGER_IDLE });
      };
      // The atlas gives the coast its rim colour. The green channel keeps that rim dark as the quarter lights.
      const mat = part ? toon({ key: `hearth-map-${part}`, map: atlas, ash: false, vertexColors: true,
        uniforms: { uMapLit: mapLit[part] }, head: 'uniform float uMapLit;\n',
        albedo: `
          vec3 gold = mix(vec3(.38, .23, .10), vec3(.54, .35, .15), vStone.g);
          diffuseColor.rgb = mix(diffuseColor.rgb, gold * mix(.67, 1., vStone.g), uMapLit * .45);` })
        : pane ? glass[rank < 3 ? 0 : rank < 7 ? 1 : 2]
          : awake ? awakeMaterial()
            : o.name === 'Pennants' ? pennants
              : o.name === 'Look3' ? lanterns : o.geometry.hasAttribute('color') ? houses : village;
      const mesh = add(o.name, o.geometry, mat, !part && !pane);
      mesh.matrix.copy(o.matrixWorld);
      mesh.matrixAutoUpdate = false;
      meshes.add(mesh);
      if (figure || addedAt) {
        const min = figure ? WAKES[figure.name] : Number(addedAt[1]);
        // The villagers are stand-ins until isle-cast-2's rigged ones come: grey stone only, at every look.
        const showsAt = figure && GREY_STANDINS ? (awake ? Infinity : -Infinity) : figure && !awake ? -min : min;
        lookObjects.push({ mesh, showsAt });
        mesh.visible = showsAt < 0;
      }
    });
    await breathe();

    const doors = doorBlocks().map(d => ({ name: d.name, mesh: add(`HearthDoor-${d.name}`, d.geometry, material, true, false) }));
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
    group.visible = false;
    stage.add(group);
    return { group, meshes, doors, looks, lookObjects, mapLit, flame, column };
  },
  show(full, on) { full.group.visible = on; },
  drop({ group, meshes }) {
    group.removeFromParent();
    const materials = new Set();
    for (const mesh of group.children) {
      if (!meshes.has(mesh)) mesh.geometry.dispose();
      materials.add(mesh.material);
    }
    for (const material of materials) material.dispose();
  },
  reset(full, run) { hearthView.update(full, run); },
  update({ doors, looks, lookObjects, mapLit, flame, column }, run) {
    const hearth = run.part === 'hearth' ? run : run.parts?.hearth;
    for (const d of doors) d.mesh.visible = hearth?.gates?.[`door-${d.name}`] !== 'open';
    const look = Math.min(4, run.lit?.length ?? 0), lit = !!hearth?.story?.kindled;
    flame.visible = column.visible = lit;
    looks.uLook.value = look;
    for (const { mesh, showsAt } of lookObjects) mesh.visible = showsAt < 0 ? look < -showsAt : look >= showsAt;
    for (const [part, uniform] of Object.entries(mapLit)) uniform.value = run.lit?.includes(part) ? 1 : 0;
    if (lit) flame.scale.setScalar(.5 + FIRE_LIGHT[look] / FIRE_LIGHT.at(-1) * 1.1);
  }
};
