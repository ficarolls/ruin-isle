import assert from 'node:assert/strict';
import test from 'node:test';
import * as THREE from 'three';
import { bake, joinSkins, skinParts } from '../src/view/batch.js';

const near = (a, b, label) => assert.ok(a.distanceTo(b) < 1e-5, `${label}: ${a.toArray()} is not ${b.toArray()}`);
const vertex = (mesh, i) => new THREE.Vector3().fromBufferAttribute(mesh.geometry.attributes.position, i);

test('bake puts every piece where its matrix says, in one mesh', async () => {
  const box = new THREE.BoxGeometry(1, 1, 1), material = new THREE.MeshBasicMaterial();
  const at = [new THREE.Matrix4().makeTranslation(5, 0, 0), new THREE.Matrix4().makeRotationY(Math.PI / 2).setPosition(0, 2, 0)];
  const mesh = await bake([{ geometry: box, matrices: at }], material);
  const count = box.attributes.position.count;
  assert.equal(mesh.geometry.attributes.position.count, count * 2);
  for (const [k, matrix] of at.entries()) {
    for (let i = 0; i < count; i++) near(vertex(mesh, k * count + i), vertex({ geometry: box }, i).applyMatrix4(matrix), `piece ${k} vertex ${i}`);
  }
});

test('skinParts keeps every part on its joint as the joints move', () => {
  const material = new THREE.MeshBasicMaterial(), root = new THREE.Group(), arm = new THREE.Group(), hand = new THREE.Group();
  root.add(arm);
  arm.position.set(1, 2, 0);
  hand.position.set(0, -1, 0);
  const upper = new THREE.Mesh(new THREE.BoxGeometry(.4, 1, .4), material), lower = new THREE.Mesh(new THREE.SphereGeometry(.3, 6, 4), material);
  upper.position.set(0, -.5, 0);
  arm.add(upper, hand);                              // parts join in the order of the tree
  hand.add(lower);
  root.position.set(0, 0, 3);
  const rest = [upper, lower].map(o => o.geometry.attributes.position.count);
  skinParts(root, material);
  const skinned = root.children.find(o => o.isSkinnedMesh);
  assert.ok(skinned, 'one skinned mesh');
  assert.equal(skinned.geometry.attributes.position.count, rest[0] + rest[1]);
  assert.equal(upper.parent, null);
  // Move the joints and compare with where the rigid parts would now be.
  arm.rotation.z = .8;
  hand.rotation.x = -.6;
  root.rotation.y = .3;
  root.updateMatrixWorld(true);
  skinned.skeleton.update();
  for (const [k, part] of [upper, lower].entries()) {
    const joint = k ? hand : arm, local = part.matrix, start = k ? rest[0] : 0;
    for (let i = 0; i < rest[k]; i += 7) {
      const want = vertex(part, i).applyMatrix4(local).applyMatrix4(joint.matrixWorld);
      const got = skinned.applyBoneTransform(start + i, vertex(skinned, start + i)).applyMatrix4(skinned.matrixWorld);
      near(got, want, `part ${k} vertex ${i}`);
    }
  }
});

test('joinSkins makes one mesh of parts that share a skeleton and a material', () => {
  const material = new THREE.MeshBasicMaterial(), bone = new THREE.Bone(), root = new THREE.Group();
  root.add(bone);
  const part = () => {
    const g = new THREE.BoxGeometry(1, 1, 1), n = g.attributes.position.count;
    g.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(new Uint16Array(n * 4), 4));
    g.setAttribute('skinWeight', new THREE.Float32BufferAttribute(new Float32Array(n * 4).map((_, i) => i % 4 ? 0 : 1), 4));
    const mesh = new THREE.SkinnedMesh(g, material);
    root.add(mesh);
    mesh.bind(new THREE.Skeleton([bone]));
    return mesh;
  };
  const other = new THREE.SkinnedMesh(part().geometry.clone(), new THREE.MeshBasicMaterial());
  part();
  root.add(other);
  other.bind(new THREE.Skeleton([bone]));
  joinSkins(root);
  const skinned = root.children.filter(o => o.isSkinnedMesh);
  assert.equal(skinned.length, 2, 'the two parts of one material joined, the other material stays');
  assert.equal(skinned.find(o => o.material === material).geometry.attributes.position.count, 48);
});
