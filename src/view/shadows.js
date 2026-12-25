// Lighter shadow bodies. The sun's shadow map is 1024 texels over some 60 m: a body's 24 000 triangles and its quarter
// throw the same shadow there. So each big caster gets a twin that shares its vertices, skeleton and morphs but draws a
// quarter of its triangles (a simplified index list from src/view/shadow-worker.js), and only in the shadow pass: the
// twin lives on a layer the sun's shadow camera sees and the eye does not, and the body itself stops casting. The
// number of draws stays the same. Until a twin is ready the body casts its own shadow, as before.
import * as THREE from 'three';

export const SHADOW_LAYER = 5;
const MOST = 3000;                 // fewer triangles than this are not worth a twin
const SHARE = .25, ERROR = .01;    // a quarter of the triangles, at most 1% of the body's size away from it

const triangles = mesh => (mesh.geometry.index?.count ?? mesh.geometry.attributes.position?.count ?? 0) / 3;
const wanted = o => o.isMesh && !o.isInstancedMesh && o.castShadow && !o.userData.shadowTwin && !o.userData.isShadowTwin &&
  !o.userData.noShadowTwin &&
  triangles(o) >= MOST && !(Array.isArray(o.material) ? o.material : [o.material]).some(m => m.alphaTest > 0 || m.alphaMap);

/**
 * A value per vertex that tells apart what must not be welded: every custom attribute of the model (glTF names them
 * with a leading `_`, as the Watcher's `_piece`, which his depth material reads) and those a mesh names in
 * `userData.shadowSeams`. Null when there are none.
 */
function seams(geometry, named = []) {
  const names = [...new Set([...Object.keys(geometry.attributes).filter(name => name.startsWith('_')), ...named])]
    .filter(name => geometry.attributes[name]);
  if (!names.length) return null;
  const count = geometry.attributes.position.count, keys = new Float64Array(count), seen = new Map();
  for (let v = 0; v < count; v++) {
    let name = '';
    for (const attribute of names.map(n => geometry.attributes[n])) for (let k = 0; k < attribute.itemSize; k++) name += `${attribute.getComponent(v, k)},`;
    if (!seen.has(name)) seen.set(name, seen.size);
    keys[v] = seen.get(name);
  }
  return keys;
}

// One twin geometry per body geometry: a body built again on the same geometry (the streamed Watcher) takes the one
// made before, and it goes when its body geometry goes.
const made = new WeakMap();

/** The geometry that draws `source` with the triangle list `indices`, sharing its vertices. */
function twinGeometry(source, indices) {
  let geometry = made.get(source);
  if (geometry) return geometry;
  geometry = new THREE.BufferGeometry();
  for (const [name, attribute] of Object.entries(source.attributes)) geometry.setAttribute(name, attribute);
  geometry.morphAttributes = source.morphAttributes;
  geometry.morphTargetsRelative = source.morphTargetsRelative;
  const count = source.attributes.position.count;
  geometry.setIndex(new THREE.BufferAttribute(count < 65536 ? Uint16Array.from(indices) : indices, 1));
  if (source.boundingSphere) geometry.boundingSphere = source.boundingSphere.clone();
  if (source.boundingBox) geometry.boundingBox = source.boundingBox.clone();
  made.set(source, geometry);
  const gone = () => { source.removeEventListener('dispose', gone); made.delete(source); geometry.dispose(); };
  source.addEventListener('dispose', gone);
  return geometry;
}

/** The twin of `mesh` that throws its shadow with the triangle list `indices` (shares everything else). */
export function makeTwin(mesh, indices, depth = null) {
  const geometry = twinGeometry(mesh.geometry, indices);
  const material = Array.isArray(mesh.material) ? mesh.material[0] : mesh.material;
  const twin = mesh.isSkinnedMesh ? new THREE.SkinnedMesh(geometry, material) : new THREE.Mesh(geometry, material);
  if (mesh.isSkinnedMesh) {
    twin.bindMode = mesh.bindMode;
    twin.bind(mesh.skeleton, mesh.bindMatrix);
    twin.boundingSphere = mesh.boundingSphere;
  }
  twin.morphTargetInfluences = mesh.morphTargetInfluences;
  twin.morphTargetDictionary = mesh.morphTargetDictionary;
  twin.name = `${mesh.name || 'mesh'} shadow`;
  twin.layers.set(SHADOW_LAYER);
  twin.castShadow = true;
  twin.receiveShadow = false;
  twin.frustumCulled = mesh.frustumCulled;
  // three takes any custom depth material that is not undefined, null too: only a real one is handed on.
  const custom = mesh.customDepthMaterial ?? depth;
  if (custom) twin.customDepthMaterial = custom;
  if (mesh.customDistanceMaterial) twin.customDistanceMaterial = mesh.customDistanceMaterial;
  twin.userData.isShadowTwin = true;
  return twin;
}

/** `sun`: the shadow-casting light; `depth`: the depth material the view gives every caster. */
export function makeShadowTwins(sun, depth) {
  sun.shadow.camera.layers.enable(0);
  sun.shadow.camera.layers.enable(SHADOW_LAYER);
  let worker = null, next = 1;
  const waiting = new Map();
  const start = () => {
    if (worker || typeof Worker === 'undefined') return worker;
    try {
      worker = new Worker(new URL('./shadow-worker.js', import.meta.url), { type: 'module' });
    } catch {
      return (worker = false);
    }
    worker.onmessage = ({ data }) => {
      const job = waiting.get(data.id);
      waiting.delete(data.id);
      if (!job) return;
      if (data.failed) job.mesh.userData.shadowTwin = 'failed';
      else if (live(job)) attach(job.mesh, data.indices);
      else delete job.mesh.userData.shadowTwin;
    };
    // A broken worker: its bodies keep their own shadows, and nothing stays waiting on it.
    worker.onerror = () => {
      worker.terminate();
      worker = false;
      for (const { mesh } of waiting.values()) delete mesh.userData.shadowTwin;
      waiting.clear();
    };
    return worker;
  };

  // A reply is used only while its body still stands in a scene on the geometry it was asked for: a stage or a
  // streamed part taken away meanwhile gets no twin.
  const live = ({ mesh, geometry }) => {
    if (mesh.geometry !== geometry || !geometry.attributes.position) return false;
    let o = mesh;
    while (o.parent) o = o.parent;
    return o.isScene === true;
  };

  function attach(mesh, indices) {
    const twin = makeTwin(mesh, indices, depth);
    // A child with no transform of its own: its world matrix is the body's, as the skinning needs.
    mesh.add(twin);
    twin.visible = !off;
    mesh.castShadow = off;
    mesh.userData.shadowTwin = twin;
  }

  let off = false;
  return {
    /** Lab: `false` puts every body's own shadow back, `true` the twins', to compare them. */
    use(on, roots) {
      off = !on;
      for (const root of roots) root?.traverse(o => {
        const twin = o.userData.shadowTwin;
        if (!twin?.isMesh) return;
        twin.visible = on;
        o.castShadow = !on;
      });
    },
    /** Looks for big casters under `roots` that have no twin yet and asks the worker for theirs. */
    scan(roots) {
      for (const root of roots) root?.traverse(o => {
        if (!wanted(o)) return;
        if (made.has(o.geometry)) return attach(o, null);
        if (!start()) return;
        const position = o.geometry.attributes.position, positions = new Float32Array(position.count * 3);
        for (let i = 0; i < position.count; i++) {
          positions[i * 3] = position.getX(i); positions[i * 3 + 1] = position.getY(i); positions[i * 3 + 2] = position.getZ(i);
        }
        const indices = o.geometry.index ? Uint32Array.from(o.geometry.index.array.subarray(0, o.geometry.index.count))
          : Uint32Array.from({ length: position.count }, (_, i) => i);
        const keys = seams(o.geometry, o.userData.shadowSeams), id = next++;
        o.userData.shadowTwin = 'asked';
        waiting.set(id, { mesh: o, geometry: o.geometry });
        worker.postMessage({ id, positions, indices, share: SHARE, error: ERROR, keys },
          [positions.buffer, indices.buffer, ...(keys ? [keys.buffer] : [])]);
      });
    },
    /** Lab: every twin, with the triangles of its body and its own. */
    list(roots) {
      const out = [];
      for (const root of roots) root?.traverse(o => {
        const twin = o.userData.shadowTwin;
        if (twin?.isMesh) out.push({ name: o.name, body: triangles(o), shadow: twin.geometry.index.count / 3, depth: !!twin.customDepthMaterial });
      });
      return out;
    }
  };
}
