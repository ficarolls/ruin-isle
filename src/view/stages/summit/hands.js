import { Vector3, Quaternion, Matrix4, Ray, Triangle } from 'three';
import { supports } from './dawn-pose.js';

const v = (x, y, z) => new Vector3(x, y, z);
const pos = b => b.getWorldPosition(v());
const up = v(0, 1, 0);
const q = () => new Quaternion();
const world = b => b.getWorldQuaternion(q()).normalize();
const turn = (b, delta) => {
  b.quaternion.copy(world(b.parent).invert().multiply(delta).multiply(world(b))).normalize();
  b.updateMatrixWorld(true);
};
function aim(b, tip, dir) {
  if (b && tip) turn(b, q().setFromUnitVectors(pos(tip).sub(pos(b)).normalize(), dir.normalize()));
}

// The knuckles define the palm plane, even if the Idle take closes the fingers.
function open(joints, side, inclination) {
  const b = s => joints.get(side+s);
  const wrist = b('Hand'), index = b('HandIndex1'), little = b('HandPinky1');
  const fwd = v(1, inclination, side === 'Right' ? .17 : -.14).normalize();
  const span = v().crossVectors(fwd, up).multiplyScalar(side === 'Right' ? 1 : -1).normalize();
  const normal = v().crossVectors(span, fwd).multiplyScalar(side === 'Right' ? 1 : -1).normalize();
  const axis = (a, b) => new Matrix4().makeBasis(a, b, v().crossVectors(a, b));
  const knuckle = pos(little).sub(pos(index)).normalize();
  const reach = pos(index).lerp(pos(little), .5).sub(pos(wrist));
  reach.addScaledVector(knuckle, -reach.dot(knuckle)).normalize();
  turn(wrist, q().setFromRotationMatrix(axis(span, fwd).multiply(axis(knuckle, reach).transpose())));
  for (const [i, name] of ['Index', 'Middle', 'Ring', 'Pinky', 'Thumb'].entries()) {
    const finger = k => b('Hand'+name+k);
    for (let j = 1; j < 4; j++) aim(finger(j), finger(j+1), fwd.clone()
      .addScaledVector(span, i === 4 ? -.76 : (i-1.5)*.095).addScaledVector(normal, .08*j));
  }
  return pos(index).lerp(pos(little), .5).lerp(pos(wrist), .25);
}

// A vertical ray through the knuckles finds the upper *skin*, not the bone.
// Built once per held pose before the pair frame moves. No per-frame raycasts.
function surface(skin, side, p) {
  const { index, attributes: { skinWeight: w, skinIndex: j } } = skin.geometry;
  const bones = skin.skeleton.bones.map(b => b.name.includes(side+'Hand'));
  const patch = new Set(), points = new Map();
  for (let i = 0; i < w.count; i++) {
    let mass = 0;
    for (let k = 0; k < 4; k++) if (bones[j.getComponent(i, k)]) mass += w.getComponent(i, k);
    if (mass >= .5) patch.add(i);
  }
  const vertex = i => {
    if (!points.has(i)) points.set(i, skin.getVertexPosition(i, v()).applyMatrix4(skin.matrixWorld));
    return points.get(i);
  };
  const ray = new Ray(p.clone().addScaledVector(up, .3), v(0, -1, 0));
  const hit = v(), near = v(), result = v();
  let top = -Infinity, best = Infinity;
  for (let i = 0; i < index.count; i += 3) {
    const a = index.getX(i), b = index.getX(i+1), c = index.getX(i+2);
    if (!patch.has(a) || !patch.has(b) || !patch.has(c)) continue;
    const t = new Triangle(vertex(a), vertex(b), vertex(c));
    if (ray.intersectTriangle(t.a, t.b, t.c, false, hit) && hit.y > top) {
      top = hit.y; result.copy(hit);
    } else if (top === -Infinity) {
      t.closestPointToPoint(ray.origin, near);
      if (near.distanceToSquared(ray.origin) < best) {
        best = near.distanceToSquared(ray.origin); result.copy(near);
      }
    }
  }
  if (!Number.isFinite(top) && !Number.isFinite(best)) throw Error('no palm surface '+side);
  return result;
}

const leadHand = ['Right', 'Left', 'Right', 'Left'];
export function hands(boy) {
  const actor = boy.group, skin = supports(actor).skin, joints = new Map();
  actor.traverse(b => { if (b.isBone) joints.set(b.name.replace(/^mixamorig:?/, ''), b); });
  const arms = [...joints].filter(([n]) => /^(Left|Right)(Arm|ForeArm|Hand)/.test(n)).map(([, b]) => b);
  const take = () => arms.map(b => b.quaternion.clone());
  const idle = take(), restore = () => arms.forEach((b, j) => b.quaternion.copy(idle[j]));
  const poses = leadHand.map((lead, i) => {
    restore();
    boy.pose(1, true);
    actor.updateMatrixWorld(true);
    let centre;
    for (const side of ['Left', 'Right']) {
      const b = s => joints.get(side+s), sign = side === 'Right' ? 1 : -1;
      const main = side === lead;
      const lift = main ? [.46, .15, .38, .32][i] : .12;
      aim(b('Arm'), b('ForeArm'), v(1, main ? -.15 : -.63, sign*(main ? .26 : .39)));
      aim(b('ForeArm'), b('Hand'), v(1, lift, main ? -.22 : sign*.09));
      const p = open(joints, side, main ? .05 : 0);
      if (main) centre = p;
    }
    actor.updateMatrixWorld(true);
    return { rot: take(), palm: surface(skin, lead, centre) };
  });
  restore();
  return { poses, restore, blend(i, f) {
    if (f > 0) arms.forEach((b, k) => b.quaternion.slerp(poses[i].rot[k], f));
  }};
}
