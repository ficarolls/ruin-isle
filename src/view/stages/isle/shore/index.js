// The wreck coast's picture (isle-shore), its blocks: the land of the rules drawn from the very GRID they walk (the
// beach, the bars, the field, the gut, the reef, the hole, the hall, the rocks), the decks of the wrecks, the tower and
// its three bells, the floater where the rules have it each tick; the isle's one sea carries the tide (water.js); the
// sand is dark and shining where the water has just been and dries behind it. The full picture (step C) replaces
// the blocks; the water, the bells and the floater stay.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { BOUNDS, CROWN, FLOATER, GRID, HALL, HOLE, LEDGE, MAST, TOWER, fineAt, land } from '../../../../levels/isle/shore/land.js';
import { BELLS, FIXED, notesOf } from '../../../../levels/isle/shore/index.js';
import { levels } from '../../../../levels/isle/shore/tide.js';
import { makeDepthTexture, seaGrid, tide, tideSea, TIDE } from './water.js';

/** The colours of the blocks (ash state: the colour wave of the shore's fire, when it comes, wakes them). */
const TINT = { sand: [.74, .69, .58], wet: [.5, .47, .42], reef: [.66, .62, .62], coral: [.8, .76, .78], rock: [.46, .44, .47],
  gut: [.2, .24, .27], deck: [.52, .45, .38], bell: [.62, .5, .3], floater: [.6, .56, .5], crown: [.5, .48, .52] };

/** The land as the rules walk it: GRID's own corners and triangles, 2 m and half a metre where the rules are fine. */
function landGeometry() {
  const parts = [];
  const cells = (x0, x1, z0, z1, step, skip) => {
    const nx = Math.round((x1 - x0) / step), nz = Math.round((z1 - z0) / step), pos = [], tint = [], index = [];
    for (let j = 0; j <= nz; j++) for (let i = 0; i <= nx; i++) {
      const x = x0 + i * step, z = z0 + j * step, y = land(x, z) ?? -20;
      pos.push(x, y, z);
      const role = y > 4.5 ? 'rock' : y > -.2 ? 'sand' : y > -3 ? 'wet' : y < -10 ? 'gut' : Math.abs(x - HOLE.x) < 9 && Math.abs(z - HOLE.z) < 9 ? 'coral' : 'reef';
      tint.push(...TINT[role]);
    }
    for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) {
      const cx = x0 + (i + .5) * step, cz = z0 + (j + .5) * step;
      if (skip?.(cx, cz)) continue;
      const a = j * (nx + 1) + i, b = a + 1, c = a + nx + 1, d = c + 1;
      // The rules' triangles: (a, b, c) where u + v <= 1, then (d, c, b) (land.js triangle).
      index.push(a, c, b, b, c, d);
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute('_tint', new THREE.Float32BufferAttribute(tint, 3));
    g.setIndex(index);
    g.computeVertexNormals();
    parts.push(g.toNonIndexed());
  };
  // The coarse grid, leaving out the fine boxes, and each fine box on its own.
  const S = GRID.step;
  cells(BOUNDS.x0, BOUNDS.x1, BOUNDS.z0, BOUNDS.z1, S, (x, z) => !!fineAt(x, z));
  for (const F of GRID.fine) cells(F.x0, F.x1, F.z0, F.z1, F.step);
  return mergeGeometries(parts);
}

/** A box of one tint, as the plain pictures' blocks. */
function block(x0, x1, y0, y1, z0, z1, colour) {
  const g = new THREE.BoxGeometry(x1 - x0, y1 - y0, z1 - z0).translate((x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2).toNonIndexed();
  const n = g.attributes.position.count, t = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) t.set(colour, i * 3);
  g.deleteAttribute('uv');
  g.setAttribute('_tint', new THREE.BufferAttribute(t, 3));
  return g;
}

function thingsGeometry() {
  const parts = FIXED.map(p => block(p.x0, p.x1, Math.max(p.low, -6), p.top, p.z0, p.z1, TINT.deck));
  // The tower's posts and beam over its deck, the three bells hanging under it.
  parts.push(block(TOWER.x - 4.2, TOWER.x - 3.6, TOWER.deck, TOWER.deck + 4, TOWER.z - 4.9, TOWER.z - 4.3, TINT.deck));
  parts.push(block(TOWER.x + 3.6, TOWER.x + 4.2, TOWER.deck, TOWER.deck + 4, TOWER.z - 4.9, TOWER.z - 4.3, TINT.deck));
  parts.push(block(TOWER.x - 4.2, TOWER.x + 4.2, TOWER.deck + 3.6, TOWER.deck + 4, TOWER.z - 4.9, TOWER.z - 4.3, TINT.deck));
  for (const b of Object.values(BELLS)) {
    const g = new THREE.CylinderGeometry(b.r * .55, b.r * 1.05, b.high - b.low, 12).translate(b.x, (b.low + b.high) / 2, b.z).toNonIndexed();
    const n = g.attributes.position.count, t = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) t.set(TINT.bell, i * 3);
    g.deleteAttribute('uv');
    g.setAttribute('_tint', new THREE.BufferAttribute(t, 3));
    parts.push(g);
  }
  // The mast on its isle, and the hall's ruined walls are the land's.
  parts.push(block(MAST.x - .3, MAST.x + .3, MAST.nest, MAST.nest + 9, MAST.z - .3, MAST.z + .3, TINT.deck));
  parts.push(block(CROWN.x0 + 3, CROWN.x0 + 7, CROWN.y, CROWN.y + 1.2, CROWN.z0 + 2, CROWN.z0 + 6, TINT.bell));
  return mergeGeometries(parts);
}

/** The blocks' light (the plain pictures' own), and wet sand: under the water and up to where it stood lately. */
const WET = /* glsl */`
float top = smoothstep(.55, .9, vN.y);
diffuseColor.rgb = vTint * mix(.86, 1.04, top);
float level = tideLevel(vAt.xz);
float under = 1. - smoothstep(level - .05, level + .05, vAt.y);
float drying = (1. - smoothstep(level, max(level + .05, uWetMax * tideMask(vAt.xz) + .1), vAt.y)) * (1. - under);
diffuseColor.rgb *= mix(1., .62, max(under, drying * .9));
// The film of water left on it catches the sky a little.
diffuseColor.rgb += vec3(.05, .06, .07) * drying * top;`;

let built = null;
const once = () => built ??= { land: landGeometry(), things: thingsGeometry() };

/** The shore's floor as its depth texture for the sea's colours (water.js), from the rules' land. */
const depthOnce = (() => { let t = null; return () => t ??= makeDepthTexture((x, z) => land(x, z) ?? -14); })();

export const shoreView = {
  name: 'shore',
  // The pillar of light of its fire before the Crown's bowl is lit.
  pillar: { x: (CROWN.x0 + CROWN.x1) / 2, y: CROWN.y, z: (CROWN.z0 + CROWN.z1) / 2 },
  fire: { x: (CROWN.x0 + CROWN.x1) / 2, y: CROWN.y + 1.5, z: (CROWN.z0 + CROWN.z1) / 2, reach: 230, box: { x0: BOUNDS.x0, z0: BOUNDS.z0, x1: BOUNDS.x1, z1: -300 } },
  foes: { crab: 4, drowned: 3, soldier: 1 }, files: ['husk', 'crab', 'drowned'],
  shapes: () => [{ geometry: once().things }],
  /** What the shore draws of its own all the time: the tide on the isle's sea, the floater where the rules put it. */
  build({ tinted, sea }) {
    const group = new THREE.Group();
    group.name = 'shore-own';
    // The land, with its own light on it: dark and shining under the water and where the water has just been, drying.
    const wetMax = { value: 0 };
    const ground = new THREE.Mesh(once().land, tinted('shore-land', { head: `varying vec3 vTint; varying vec3 vN;\n${TIDE}uniform float uWetMax;\n`, uniforms: { ...tide, uWetMax: wetMax }, albedo: WET }));
    ground.name = 'shore-land';
    ground.castShadow = ground.receiveShadow = true;
    group.add(ground);
    // The isle's one sea carries the tide: its grid thicker over the bay, its face and depth from the rules.
    if (sea) {
      sea.geometry.dispose();
      sea.geometry = seaGrid(4);
      tideSea(sea, depthOnce());
    }
    // The isle's body lays a sea floor of its own over the bay (hearth's drawing): the shore's land takes its box.
    const root = () => { let r = group; while (r.parent) r = r.parent; return r; };
    const hideBody = () => root().traverse(o => {
      if (o.name !== 'isle-body' || o.userData.shoreCut) return;
      const p = o.geometry.attributes.position, v = new THREE.Vector3();
      o.updateWorldMatrix(true, false);
      for (let i = 0; i < p.count; i++) {
        v.fromBufferAttribute(p, i).applyMatrix4(o.matrixWorld);
        if (v.z < BOUNDS.z1 - .5 && v.z > BOUNDS.z0 && Math.abs(v.x) < BOUNDS.x1) p.setY(i, p.getY(i) - 40);
      }
      p.needsUpdate = true;
      o.userData.shoreCut = true;
    });
    // The Dawn on its stone at the bottom of its hole: a small sun, warm gold, until it is taken.
    const dawn = new THREE.Mesh(new THREE.SphereGeometry(.55, 20, 12), new THREE.MeshBasicMaterial({ color: 0xffd27a }));
    dawn.position.set(HOLE.x, HOLE.y + 1.1, HOLE.z);
    dawn.name = 'shore-dawn';
    group.add(dawn);
    const floater = new THREE.Mesh(block(-FLOATER.beam / 2, FLOATER.beam / 2, -5, 0, -FLOATER.long / 2, FLOATER.long / 2, TINT.floater), tinted('shore-floater'));
    floater.name = 'shore-floater';
    floater.castShadow = floater.receiveShadow = true;
    group.add(floater);
    return {
      group,
      update(run) {
        hideBody();
        const s = notesOf(run);
        if (!s?.tide) return;
        const l = levels(s.tide);
        tide.uTide.value.set(l.ahead, l.behind, l.front, l.crest);
        // The highest the water stood lately, falling slowly: what lies between it and the water now is wet sand drying.
        wetMax.value = Math.max(l.behind, l.ahead, wetMax.value - 1 / (60 * 25));
        dawn.visible = s.dawn !== 'taken';
        const pose = s.floater.pose;
        if (pose) {
          floater.position.set(pose.x, pose.y, pose.z);
          floater.rotation.set(0, -pose.yaw - Math.PI / 2, 0);
        }
      }
    };
  },
  /** The gold light in the Dawn's hole (where to go, seen at low water from the bars); the Crown's bowl when lit. */
  lights(run) {
    const s = notesOf(run), out = [];
    if (s && s.dawn !== 'taken') out.push({ x: HOLE.x, y: HOLE.y + 2, z: HOLE.z, r: 16, strength: 2.6, color: [1, .8, .42], steady: true });
    return out;
  },
  /** The eye keeps out of the decks and the Crown Rock (the eye grid comes with the full picture). */
  eyeBlock(x, y, z) {
    if (x >= CROWN.x0 && x <= CROWN.x1 && z >= CROWN.z0 && z <= CROWN.z1 && y < CROWN.y + .5) return true;
    if (Math.abs(x - TOWER.x) <= 4.5 && z >= TOWER.z - 5 && z <= TOWER.z - 1 && y < TOWER.deck + .3 && y > TOWER.rock) return true;
    return false;
  }
};
export { LEDGE, HALL, TIDE };
