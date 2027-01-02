import { Quaternion, Vector3, MathUtils } from 'three';
import { joint, supports } from './dawn-pose.js';

const v = () => new Vector3();
const q = () => new Quaternion();
const at = b => b.getWorldPosition(v());
const spin = b => b.getWorldQuaternion(q()).normalize();
const orient = (bone, world) => bone.quaternion.copy(spin(bone.parent).invert().multiply(world)).normalize();

// Select by weights AND distance to the joint, in metres in the pair's
// space. The forward boot and the hanging trouser hem are not a knee.
export function patches(actor) {
  actor.updateMatrixWorld(true);
  const { skin } = supports(actor), knee = joint(actor, 'RightLeg');
  const { skinWeight: w, skinIndex: j } = skin.geometry.attributes;
  const names = skin.skeleton.bones.map(b => b.name.replace(/^mixamorig:?/, ''));
  const ids = { front: [], rear: [], knee: [] };
  for (let i = 0; i < w.count; i++) {
    let flex = 0, front = 0, rear = 0;
    for (let k = 0; k < 4; k++) {
      const name = names[j.getComponent(i, k)], weight = w.getComponent(i, k);
      if (/^Left(Foot|Toe)/.test(name)) front += weight;
      if (/^Right(Foot|Toe)/.test(name)) rear += weight;
      if (/^Right(UpLeg|Leg)$/.test(name)) flex += weight;
    }
    if (front >= .55) ids.front.push(i);
    if (rear >= .55) ids.rear.push(i);
    if (flex >= .7) ids.knee.push(i);
  }
  const pos = i => skin.getVertexPosition(i, v()).applyMatrix4(skin.matrixWorld);
  function contact(id) {
    actor.updateMatrixWorld(true);
    const centre = at(knee);
    const points = [];
    let low = Infinity;
    for (const i of ids[id]) {
      const p = pos(i);
      if (id === 'knee' && p.distanceToSquared(centre) > .205**2) continue;
      points.push(p);
      low = Math.min(low, p.y);
    }
    if (!Number.isFinite(low)) throw Error('missing '+id+' surface');
    const band = points.filter(p => p.y < low+.015);
    const anchor = band.reduce((sum, p) => sum.add(p), v()).divideScalar(band.length);
    return { low, anchor, count: band.length };
  }
  return contact;
}

// Only the held keeper copy. Correct the shin and thigh independently.
// Preserve boot pitch and the world rotation of the forward shin. No
// scaling, no edits to skin buffers, and no IK in the per-frame path.
export function plant(actor) {
  const contact = patches(actor);
  const rear = joint(actor, 'RightLeg'), boot = joint(actor, 'RightFoot');
  const thigh = joint(actor, 'LeftUpLeg'), shin = joint(actor, 'LeftLeg');
  const joints = [rear, boot, thigh, shin], save = () => joints.map(b => b.quaternion.clone());
  const original = save();
  function tilt(b, end, offset) {
    const from = at(end).sub(at(b)), len = from.length();
    const h = MathUtils.clamp((from.y+offset)/len, -.992, .992);
    const to = from.clone().setY(0).normalize().multiplyScalar(Math.sqrt(1-h*h)).setY(h);
    const preserved = spin(end);
    orient(b, q().setFromUnitVectors(from.normalize(), to).multiply(spin(b)));
    orient(end, preserved);
    actor.updateMatrixWorld(true);
  }
  for (let pass = 0; pass < 4; pass++) {
    const floor = contact('knee').low;
    tilt(rear, boot, floor-contact('rear').low);
    tilt(thigh, shin, contact('knee').low-contact('front').low);
  }
  const seated = save();
  const base = actor.position.y+.003-contact('knee').low;
  let previous;
  return { base, contact, set(active) {
    const pose = active ? seated : original;
    actor.position.y = active ? base : 0;
    if (active === previous) return;
    previous = active;
    joints.forEach((bone, i) => bone.quaternion.copy(pose[i]));
    actor.updateMatrixWorld(true);
  }};
}
