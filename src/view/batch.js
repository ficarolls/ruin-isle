// A phone pays for every draw call, more than for its pixels: a model made of parts is drawn as few meshes as it can be.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { stoneSet } from './light.js';

/**
 * Joins the skinned parts of a model that share a parent, a skeleton, a material and a bind pose into one mesh: one
 * draw a pass instead of one a part. Parts that differ in any of these stay as they are. Call it before the model is
 * cloned, so the clones share the joined geometry.
 */
export function joinSkins(root) {
  const sets = new Map();
  root.traverse(o => {
    if (!o.isSkinnedMesh || o.morphTargetInfluences) return;
    const key = `${o.parent.uuid}|${o.material.uuid}|${o.skeleton.bones.map(b => b.uuid).join()}`;
    if (!sets.has(key)) sets.set(key, []);
    sets.get(key).push(o);
  });
  for (const parts of sets.values()) {
    if (parts.length < 2) continue;
    const [first] = parts;
    if (parts.some(o => !o.matrix.equals(first.matrix) || !o.bindMatrix.equals(first.bindMatrix))) continue;
    const geometry = mergeGeometries(parts.map(o => o.geometry));
    if (!geometry) continue;
    const mesh = new THREE.SkinnedMesh(geometry, first.material);
    mesh.name = parts.map(o => o.name).join('+');
    first.matrix.decompose(mesh.position, mesh.quaternion, mesh.scale);
    for (const key of ['castShadow', 'receiveShadow', 'frustumCulled', 'renderOrder', 'visible']) mesh[key] = first[key];
    first.parent.add(mesh);
    mesh.bind(first.skeleton, first.bindMatrix);
    for (const o of parts) {
      o.removeFromParent();
      o.geometry.dispose();
    }
  }
  return root;
}

const placed = new THREE.Matrix4();

/**
 * One mesh from many still pieces of one material: each piece is a geometry and the matrices it stands at, in the space
 * of the group the mesh goes into. A phone pays for every draw much more than for the triangles of one, so a still
 * place is drawn as a few such meshes rather than a draw for every kind of stone. Pieces must share their attributes.
 */
export async function bake(pieces, material, breathe = async () => {}) {
  const parts = [], types = {};
  for (const { geometry } of pieces) {
    for (const [name, attribute] of Object.entries(geometry.attributes)) (types[name] ??= new Set()).add(attribute.array.constructor);
  }
  for (const { geometry, matrices } of pieces) {
    const source = geometry.clone();
    // Packed (quantised) positions cannot be moved in place; an attribute stored two ways cannot be joined.
    for (const [name, attribute] of Object.entries(source.attributes)) {
      if (name === 'position' || name === 'normal' || types[name].size > 1) source.setAttribute(name, floats(attribute));
    }
    for (const matrix of matrices) parts.push(source.clone().applyMatrix4(placed.copy(matrix)));
    source.dispose();
    await breathe();
  }
  const geometry = mergeGeometries(parts);
  for (const part of parts) part.dispose();
  if (!geometry) throw new Error('Pieces to bake do not share their attributes');
  geometry.computeBoundingSphere();
  const mesh = new THREE.Mesh(geometry, material);
  mesh.matrixAutoUpdate = false;
  return mesh;
}

function floats(attribute) {
  if (attribute.array instanceof Float32Array && !attribute.normalized && !attribute.isInterleavedBufferAttribute) return attribute;
  const { count, itemSize } = attribute, array = new Float32Array(count * itemSize);
  for (let i = 0; i < count; i++) for (let k = 0; k < itemSize; k++) array[i * itemSize + k] = attribute.getComponent(i, k);
  return new THREE.BufferAttribute(array, itemSize);
}

const cache = new Map();

/**
 * A model of rigid parts that hang on joints becomes one skinned mesh: each part's joint is its bone, so the joints
 * still move it, and the parts of one material cost one draw a pass. Parts of another material stay as they are.
 * `key` names the rig's build: models of one build share the joined shape.
 */
export function skinParts(root, material, key) {
  root.updateWorldMatrix(true, true);
  const parts = [];
  root.traverse(o => { if (o.isMesh && !o.isSkinnedMesh && o.material === material && o.parent !== root) parts.push(o); });
  if (parts.length < 2) return root;
  const bones = [...new Set(parts.map(o => o.parent))];
  const inverse = root.matrixWorld.clone().invert(), m = new THREE.Matrix4();
  let geometry = key && cache.get(key);
  if (!geometry) {
    geometry = mergeGeometries(parts.map(o => {
      const g = o.geometry.clone();
      for (const [name, attribute] of Object.entries(g.attributes)) if (name === 'position' || name === 'normal') g.setAttribute(name, floats(attribute));
      g.applyMatrix4(m.multiplyMatrices(inverse, o.matrixWorld));
      const bone = bones.indexOf(o.parent), count = g.attributes.position.count;
      g.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(new Uint16Array(count * 4).fill(0).map((_, i) => i % 4 ? 0 : bone), 4));
      g.setAttribute('skinWeight', new THREE.Float32BufferAttribute(new Float32Array(count * 4).map((_, i) => i % 4 ? 0 : 1), 4));
      return g;
    }));
    if (!geometry) return root;
    if (key) cache.set(key, geometry);
  }
  const mesh = new THREE.SkinnedMesh(geometry, material);
  mesh.name = parts.map(o => o.name).join('+');
  mesh.castShadow = parts.some(o => o.castShadow);
  mesh.receiveShadow = parts.some(o => o.receiveShadow);
  mesh.frustumCulled = false;                       // the bounds of the bind pose say nothing of a pose
  root.add(mesh);
  mesh.updateMatrixWorld(true);
  mesh.bind(new THREE.Skeleton(bones, bones.map(b => b.matrixWorld.clone().invert())), mesh.matrixWorld);
  for (const o of parts) o.removeFromParent();
  return root;
}

/**
 * Still stones of plain stone() materials, each with its own tint, moss and carving light, as one mesh of a stoneSet()
 * material made for them: one draw for all of them in each pass. The stones leave their parents; the mesh goes into `parent`.
 */
export function bakeStones(meshes, parent) {
  parent.updateWorldMatrix(true, true);
  const carves = [...new Set(meshes.map(o => o.material.userData.uniforms.uCarve))], material = stoneSet(carves);
  const inverse = parent.matrixWorld.clone().invert(), m = new THREE.Matrix4();
  const parts = meshes.map(mesh => {
    const g = new THREE.BufferGeometry(), source = mesh.geometry, own = mesh.material.userData.uniforms;
    for (const name of ['position', 'normal', 'color']) g.setAttribute(name, floats(source.attributes[name]));
    g.setIndex(source.index);
    mesh.updateWorldMatrix(true, false);
    g.applyMatrix4(m.multiplyMatrices(inverse, mesh.matrixWorld));
    const count = g.attributes.position.count, look = new Float32Array(count * 4), slot = new Float32Array(count);
    const { r, g: green, b } = own.uTint.value, moss = own.uMoss.value, index = carves.indexOf(own.uCarve);
    for (let i = 0; i < count; i++) {
      look.set([r, green, b, moss], i * 4);
      slot[i] = index;
    }
    g.setAttribute('aLook', new THREE.BufferAttribute(look, 4));
    g.setAttribute('aSlot', new THREE.BufferAttribute(slot, 1));
    return g;
  });
  const geometry = mergeGeometries(parts);
  for (const part of parts) part.dispose();
  if (!geometry) throw new Error('Stones to bake do not share their attributes');
  geometry.computeBoundingSphere();
  const mesh = new THREE.Mesh(geometry, material), values = material.userData.uniforms.uCarves.value;
  mesh.castShadow = meshes.some(o => o.castShadow);
  mesh.receiveShadow = meshes.some(o => o.receiveShadow);
  mesh.onBeforeRender = () => { for (let i = 0; i < carves.length; i++) values[i] = carves[i].value; };
  for (const o of meshes) o.removeFromParent();
  parent.add(mesh);
  mesh.updateMatrixWorld(true);
  return mesh;
}
