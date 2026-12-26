// The Hearth has always-drawn land, a plain village and a streamed full picture.
import * as THREE from 'three';
import { GROUND, HEARTH } from '../../../../levels/isle/hearth/land.js';
import { BASE } from '../shapes.js';
import { inCrown, makeBodyLand } from './land.js';
import { FIRE_PLACE, TOWER, WAKE } from '../../../../levels/isle/hearth/village.js';
import { BOARDS } from '../../../../levels/isle/hearth/shell.js';
import { topOf } from '../../../../board.js';
import { MAP_QUARTERS, blockMaterial, doorBlocks, lookBlocks, peopleBlocks, staticBlocks } from './blocks.js';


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
      toon({ key: 'isle-embers', albedo: 'diffuseColor.rgb = vec3(.1); glow = vec3(1.6, .82, .32) * (.55 + .45 * vnoise(vAt.xz * 3. + uTime * 1.7));' }));
    group.add(ring, embers);
    return { group };
  }
});

const STATIC = staticBlocks();
const MAP_NODES = Object.fromEntries(Object.keys(MAP_QUARTERS).map(part => ['Map' + part[0].toUpperCase() + part.slice(1), part]));
// The houses' roofs and the tower's floors (not the planks over the roads, which one walks under).
const ROOFED = BOARDS.filter(b => !b.plank);
const underRoof = (x, y, z) => {
  if (Math.abs(x - HEARTH.x) > 40 || Math.abs(z - HEARTH.z) > 40) return false;
  for (const b of ROOFED) { const top = topOf(b, x, z); if (top !== null && y < top + .3 && y > GROUND - 1) return true; }
  return false;
};
const FIRE_LIGHT_R = [0, 6, 9, 12, 15];
export const hearthView = {
  name: 'hearth',
  // the trees' crowns are no place for the eye (in one it saw only leaves)
  // nor a house under its roof (its rooms too: there the eye comes close to the hero instead of going over the roof)
  eyeBlock: (x, y, z) => (x < -20 && inCrown(x, y, z)) || underRoof(x, y, z),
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
    add('HearthBlocks', staticBlocks({ skip: { houses: true, tower: true, paving: true, people: true } }), material);
    await breathe();

    const looks = { uLook: { value: 0 } };
    const mapLit = Object.fromEntries(Object.keys(MAP_QUARTERS).map(part => [part, { value: 0 }]));
    const atlas = files.hearth.scene.getObjectByName('Paving').material.map;
    const villageMaterial = key => toon({ key, map: atlas, ash: false, uniforms: looks, head: 'uniform float uLook;\n',
      albedo: 'vec3 cold = vec3(dot(diffuseColor.rgb, vec3(.30, .55, .15))) * vec3(.66, .72, .86); diffuseColor.rgb = mix(cold, diffuseColor.rgb, mix(.23, 1., step(.5, uLook)));' });
    const village = villageMaterial('hearth'), houses = villageMaterial('hearth-houses');
    // Lambert multiplies the plaster's vertex tint with the atlas before the Hearth's look tint.
    houses.vertexColors = true;
    // Light the first three houses, then four more, then the rest, in the order the player reaches them.
    const glass = [1, 2, 3].map(look => toon({ key: `hearth-glass-${look}`, map: atlas, ash: false, uniforms: looks,
      head: 'uniform float uLook;\n',
      albedo: `float lit = step(${look - .5}, uLook); glow = diffuseColor.rgb * (1.6 * lit); diffuseColor.rgb *= mix(.30, 1., lit);` }));
    files.hearth.scene.updateMatrixWorld(true);
    files.hearth.scene.traverse(o => {
      if (!o.isMesh) return;
      const part = MAP_NODES[o.name];
      const pane = /^House(\d+)Glass$/.exec(o.name);
      const rank = pane ? WAKE.indexOf(Number(pane[1])) : -1;
      const mat = part ? toon({ key: `hearth-map-${part}`, map: atlas, ash: false, uniforms: { uMapLit: mapLit[part] }, head: 'uniform float uMapLit;\n',
        albedo: 'diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.86, .62, .26), uMapLit * .91);' })
        : pane ? glass[rank < 3 ? 0 : rank < 7 ? 1 : 2] : o.geometry.hasAttribute('color') ? houses : village;
      const mesh = add(o.name, o.geometry, mat, !part && !pane);
      mesh.matrix.copy(o.matrixWorld);
      mesh.matrixAutoUpdate = false;
      meshes.add(mesh);
    });
    await breathe();

    const doors = doorBlocks().map(d => ({ name: d.name, mesh: add(`HearthDoor-${d.name}`, d.geometry, material, true, false) }));
    add('HearthLook', lookBlocks(), blockMaterial(toon, 'hearth-look', { look: true, uniforms: looks }));
    add('HearthPeople', peopleBlocks(), blockMaterial(toon, 'hearth-people', { look: true, uniforms: looks }));
    await breathe();

    // The warm air over the camp fire, seen: a soft column of rising shimmer once the fire burns (it lifts a glider).
    // Its outside only: an eye inside it saw half the picture tinted, with a hard seam.
    const column = new THREE.Mesh(new THREE.CylinderGeometry(5.2, 4, 40, 24, 1, true).translate(FIRE_PLACE.x, 2 + 20, FIRE_PLACE.z),
      toon({ key: 'hearth-column', ash: false, transparent: true,
        albedo: 'float rise = fract(vAt.y * .045 - uTime * .35 + vnoise(vec2(atan(vAt.z + 180., vAt.x) * 3., vAt.y * .1)) * .4); diffuseColor.rgb = vec3(1., .78, .45); diffuseColor.a = .10 * smoothstep(40., 4., vAt.y - 2.) * smoothstep(0., 3., vAt.y - 2.) * (.5 + .5 * smoothstep(.4, 1., rise)); glow = vec3(.5, .32, .12) * diffuseColor.a * 4.;' }));
    column.material.depthWrite = false;
    column.name = 'HearthColumn';
    group.add(column);
    // The camp fire: a flame of gold that grows with the fires lit, and its light on the paving.
    const flame = new THREE.Mesh(new THREE.ConeGeometry(.9, 2.4, 10, 1, true).translate(0, 1.2, 0),
      toon({ key: 'hearth-flame', ash: false, albedo: 'diffuseColor.rgb = vec3(1., .66, .25); glow = vec3(2.2, 1.2, .35) * (.7 + .3 * sin(uTime * 9. + vAt.y * 3.));' }));
    flame.position.set(FIRE_PLACE.x, FIRE_PLACE.high - .3, FIRE_PLACE.z);
    flame.name = 'HearthFlame';
    group.add(flame);
    group.visible = false;
    stage.add(group);
    return { group, meshes, doors, looks, mapLit, flame, column };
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
  update({ doors, looks, mapLit, flame, column }, run) {
    const hearth = run.part === 'hearth' ? run : run.parts?.hearth;
    for (const d of doors) d.mesh.visible = hearth?.gates?.[`door-${d.name}`] !== 'open';
    const look = Math.min(4, run.lit?.length ?? 0), lit = !!hearth?.story?.kindled;
    flame.visible = column.visible = lit;
    looks.uLook.value = look;
    for (const [part, uniform] of Object.entries(mapLit)) uniform.value = run.lit?.includes(part) ? 1 : 0;
    if (lit) flame.scale.setScalar(.5 + FIRE_LIGHT_R[look] / 15 * 1.1);
  }
};
