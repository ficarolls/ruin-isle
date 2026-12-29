import test from 'node:test';
import assert from 'node:assert/strict';
import { Group } from 'three';
import { makeKit } from '../src/view/kit.js';

test('the glowing spear leaf seats in the socket, on the back and in the hand', () => {
  const group = new Group(), hand = new Group(), bones = { mixamorigSpine2: new Group(), mixamorigHips: new Group() };
  group.add(hand, ...Object.values(bones));
  const kit = makeKit({ group, hand, bones, height: 1.65, fade: { value: 1 } });
  const spear = group.getObjectByName('Tavi spear');
  const { position, aPart } = spear.geometry.attributes;
  const head = new Set(), shaft = [];
  for (let i = 0; i < position.count; i++) {
    if (aPart.getX(i) === 4) head.add(position.getY(i));
    else shaft.push(position.getY(i));
  }
  assert.equal(position.count / 3, 100);
  const overlap = Math.max(...shaft) - Math.min(...head);
  assert.ok(overlap > .01 && overlap < .02, `socket overlap ${overlap} m`);
  assert.deepEqual([...head].map(y => Math.round(y * 1000)).sort((a, b) => a - b), [1487, 1620, 1658, 1753, 1840]);
  assert.equal(spear.parent.name, 'SpearOnBack');
  kit.hold('spear');
  assert.ok(spear.parent === hand);
  assert.equal(spear.position.y, -.55);
  kit.hold('sword');
  assert.equal(spear.parent.name, 'SpearOnBack');
  assert.equal(spear.position.y, 0);
});
