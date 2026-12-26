// The Hearth's pictures, for now: its disc of ground and the ring of its camp fire, so its warm air has a source.
import * as THREE from 'three';
import { GROUND, HEARTH } from '../../../../levels/isle/hearth/land.js';
import { BASE } from '../shapes.js';
import { inCrown, makeBodyLand } from './land.js';
import { FIRE_PLACE, TOWER } from '../../../../levels/isle/hearth/village.js';
import { BOARDS } from '../../../../levels/isle/hearth/shell.js';
import { topOf } from '../../../../board.js';
import { MAP_QUARTERS, blockMaterial, doorBlocks, lookBlocks, mapBlocks, peopleBlocks, staticBlocks, windowBlocks } from './blocks.js';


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

// The isle's Hearth: the body of the isle in the meadow's own ground, and the village on its square. Step B of its lane
// (four-fires, isle-hearth): the village in plain blocks from the rules' numbers (blocks.js), which is also its plain
// picture; tools/hearth.py models it again from the same numbers. The camp fire grows by the count of fires lit.
const STATIC = staticBlocks();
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
  files: [],
  shapes: [{ role: 'ground', geometry: STATIC }],
  build({ toon, cue }) {
    const group = new THREE.Group();
    const land = makeBodyLand(toon);
    group.add(land.group);
    const material = blockMaterial(toon, 'hearth-blocks');
    // The blocks themselves are the part's plain picture (`shapes`), drawn always: not drawn twice here.
    const doors = doorBlocks().map(d => {
      const mesh = new THREE.Mesh(d.geometry, material);
      mesh.name = `HearthDoor-${d.name}`;
      mesh.castShadow = true;
      group.add(mesh);
      return { name: d.name, mesh };
    });
    // What changes with the count of fires: lit windows, washing, the market, bunting; the grey people waking; the map
    // in the paving, a gold quarter for each place whose fire burns. One shared pair of uniforms.
    const looks = { uLook: { value: 0 }, uLit: { value: [0, 0, 0, 0] } };
    for (const [name, geometry, how] of [['HearthWindows', windowBlocks(), { look: true, glow: true }], ['HearthLook', lookBlocks(), { look: true }],
      ['HearthPeople', peopleBlocks(), { look: true }], ['HearthMap', mapBlocks(), { lit: true }]]) {
      const mesh = new THREE.Mesh(geometry, blockMaterial(toon, `hearth-${name}`, { ...how, uniforms: looks }));
      mesh.name = name;
      mesh.castShadow = name !== 'HearthMap' && name !== 'HearthWindows';
      mesh.receiveShadow = true;
      group.add(mesh);
    }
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
    let bellIn = 9, gullsIn = 14, seed = 3;
    const next = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
    return {
      group,
      update(run, { dt, camera }) {
        if (camera && run.hero) land.update(camera.position, run.hero);
        const hearth = run.part === 'hearth' ? run : { story: run.parts?.hearth?.story ?? {}, gates: run.parts?.hearth?.gates ?? {} };
        for (const d of doors) d.mesh.visible = hearth.gates?.[`door-${d.name}`] !== 'open';
        const look = Math.min(4, run.lit?.length ?? 0), lit = !!hearth.story?.kindled;
        flame.visible = column.visible = lit;
        looks.uLook.value = look;
        Object.keys(MAP_QUARTERS).forEach((part, k) => { looks.uLit.value[k] = run.lit?.includes(part) ? 1 : 0; });
        if (lit) flame.scale.setScalar(.5 + FIRE_LIGHT_R[look] / 15 * 1.1);
        if (!(dt > 0) || run.status !== 'play') return;
        if (run.part === 'hearth' && (bellIn -= dt) <= 0) { bellIn = 16 + next() * 12; cue?.({ type: 'bell', x: TOWER.x, z: TOWER.z }); }
        if ((run.part === 'hearth' || run.part === 'meadow') && (gullsIn -= dt) <= 0) {
          gullsIn = 22 + next() * 16;
          cue?.({ type: 'gulls', x: run.hero.x + (next() - .5) * 40, z: run.hero.z + (next() - .5) * 40 });
        }
      }
    };
  }
};
