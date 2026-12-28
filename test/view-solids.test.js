import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { drawnAt } from '../src/view/solids.js';

const here = (mesh, fit = 0) => drawnAt(mesh, {}, [[0, 0, 0]], { near: 0, fit })[0];

test('the underside of an open sheet is not a room, but a solid has opposite exits', () => {
  const sheet = new THREE.Mesh(new THREE.PlaneGeometry(4, 4));
  sheet.position.z = 5;
  assert.equal(here(sheet), null);
  assert.equal(here(sheet, .35), null);
  const box = new THREE.Mesh(new THREE.BoxGeometry(10, 6, 10));
  box.name = 'stone';
  assert.deepEqual(here(box), ['stone', 4]);
  assert.deepEqual(here(box, .35), ['stone', 4]);
  box.position.z = 6;
  assert.equal(here(box), null);
});

test('separate instances of one open sheet cannot enclose the player', () => {
  const sheets = new THREE.InstancedMesh(new THREE.PlaneGeometry(4, 4), new THREE.MeshBasicMaterial(), 2);
  sheets.setMatrixAt(0, new THREE.Matrix4().makeTranslation(0, 0, 5));
  sheets.setMatrixAt(1, new THREE.Matrix4().makeRotationY(Math.PI).setPosition(0, 0, -5));
  assert.equal(here(sheets), null);
});

test('a narrow tip between heights and spokes touches the cylinder only within its radius', () => {
  const tip = new THREE.Mesh(new THREE.BoxGeometry(.01, .01, .01));
  tip.name = 'root';
  tip.position.set(.337, .78, .07);
  assert.deepEqual(here(tip, .35), ['root', 4]);
  tip.position.x = .36;
  assert.equal(here(tip, .35), null);
  tip.position.set(.2, 1.61, .07);
  assert.equal(here(tip, .35), null);
});

test('an inner obstacle cannot hide the far sides of an enclosing body', () => {
  const group = new THREE.Group();
  const trunk = new THREE.Mesh(new THREE.BoxGeometry(12, 6, 12));
  trunk.name = 'trunk';
  const root = new THREE.Mesh(new THREE.BoxGeometry(1, 4, 1));
  root.position.x = 2;
  const second = root.clone();
  second.position.set(0, 0, 2);
  group.add(trunk, root, second);
  assert.deepEqual(here(group, .35), ['trunk', 4]);
});

test('the far exit of a wide body counts even from an off-centre point', () => {
  const wide = new THREE.Mesh(new THREE.BoxGeometry(44, 6, 44));
  wide.name = 'wide';
  wide.position.set(9, 0, 9);
  const cache = {}, points = [[0, 0, 0], [9, 9, 0], [-14, 0, 0]];
  const check = () => drawnAt(wide, cache, points, { fresh: true, fit: .35 });
  assert.deepEqual(check(), [['wide', 4], ['wide', 4], null]);
  wide.visible = false;
  assert.deepEqual(check(), [null, null, null]);
});

test('separate open faces in one merged mesh do not enclose a body', () => {
  const side = () => new THREE.PlaneGeometry(4, 4);
  const pair = new THREE.Mesh(mergeGeometries([
    side().translate(0, 0, 5), side().rotateY(Math.PI).translate(0, 0, -5)
  ]));
  assert.equal(here(pair), null);
  assert.equal(here(pair, .35), null);
});

test('an open arc is not a solid even between two opposite back faces', () => {
  const arc = new THREE.Mesh(new THREE.CylinderGeometry(30, 30, 8, 48, 1, true, .3, Math.PI * 1.8));
  assert.equal(here(arc), null);
  assert.equal(here(arc, .35), null);
  const tube = new THREE.Mesh(new THREE.CylinderGeometry(30, 30, 8, 48, 1, true));
  tube.name = 'tube';
  assert.deepEqual(here(tube), ['tube', 4]);
});
