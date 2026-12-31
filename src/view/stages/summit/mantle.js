import * as T from 'three';
import { joint, supports } from './dawn-pose.js';
import { plant } from './kneel.js';

const { sin, cos, PI } = Math;
const lerp = T.MathUtils.lerp, ramp = T.MathUtils.smoothstep;
const v = () => new T.Vector3();

// Open only below the yoke. Keep the first four rows clear of the cheek.
function billow(t, h, u) {
  const open = ramp(t, 62, 68)*(1-ramp(t, 90, 104));
  const panel = ramp(h, .20, .48)*(.78+.22*h);
  return .14*open*panel*ramp(u, -.85, 1);
}

// Integral of a smooth acceleration / coast / smooth deceleration. The
// velocity and acceleration vanish at both ends, even on a skipped draw.
function ease(time, a, b, span = .22) {
  const t = T.MathUtils.clamp((time-a)/(b-a), 0, 1);
  const k = Math.min(t, 1-t);
  const u = k/span;
  const part = (k < span ? span*u*u*u*(1-.5*u) : k-.5*span)/(1-span);
  return t <= .5 ? part : 1-part;
}

// Measured in the local space of the pair before the first shot. Neither
// actor is the playable body. Keep their ankle contacts when the shot turns.
function anchors(actor, grounded = false) {
  actor.updateMatrixWorld(true);
  const skin = supports(actor).skin, { skinIndex: j, skinWeight: w } = skin.geometry.attributes;
  const lower = skin.skeleton.bones.map(b => /(Leg|Foot|ToeBase|Toe_End)$/.test(b.name));
  const p = v();
  let floor = Infinity;
  for (let i = 0; i < w.count; i++) {
    let k = 0;
    for (let t = 1; t < 4; t++) if (w.getComponent(i, t) > w.getComponent(i, k)) k = t;
    if (lower[j.getComponent(i, k)]) floor = Math.min(floor, skin.getVertexPosition(i, p).applyMatrix4(skin.matrixWorld).y);
  }
  if (!grounded && Number.isFinite(floor)) actor.position.y += .003-floor;
  actor.updateMatrixWorld(true);
  const neck = joint(actor, 'Neck').getWorldPosition(v());
  const arm = s => joint(actor, s+'Arm').getWorldPosition(v());
  const width = arm('Right').distanceTo(arm('Left'))*.5;
  const cape = actor.getObjectByName('Cape');
  let hem = Infinity;
  for (let i = 0; i < cape.geometry.attributes.position.count; i++)
    hem = Math.min(hem, cape.getVertexPosition(i, p).applyMatrix4(cape.matrixWorld).y);
  return { neck, width, hem: grounded ? .014 : Math.max(.012, hem), base: actor.position.y };
}

// One topology from one worn state to the next. Its border follows the
// collar with a short lag, folds out behind the heads, then comes to rest.
export function mantlePass(parent, boy, teacher) {
  teacher.position.set(2.38, 0, 0); teacher.rotation.y = -PI/2;
  parent.parent.updateMatrixWorld(true);
  const leg = plant(teacher);
  leg.set(true);
  const a = anchors(boy), b = anchors(teacher, true);
  const backSurface = [], body = teacher.getObjectByName('KeeperBody');
  // The back of the shin and the heel extend past the shoulder blades.
  // Use the entire deformed body in the frame of the two stand-ins.
  let rear = -Infinity, far = Infinity;
  for (let i = 0; i < body.geometry.attributes.position.count; i++) {
    const p = body.getVertexPosition(i, v()).applyMatrix4(body.matrixWorld);
    rear = Math.max(rear, p.x);
    far = Math.min(far, p.z);
    if (p.x > b.neck.x+.04 && p.y < b.neck.y+.095 && Math.abs(p.z-b.neck.z) < .56) backSurface.push(p);
  }
  // A once-only back envelope for this held skin, including the belt and
  // the loose dark tabs. The winning pose and the other films never use it.
  const cols = 28;
  const rows = [0, .055, .12, .2, .29, .38, .48, .58, .68, .78, .86, .91, .945, .98, 1];
  const position = new T.BufferAttribute(new Float32Array(3*rows.length*(cols+1)), 3);
  const color = new T.BufferAttribute(new Float32Array(position.array.length), 3);
  const geometry = new T.BufferGeometry(), index = [];
  for (let j = 0; j < rows.length; j++) for (let i = 0; i <= cols; i++) {
    const k = j*(cols+1)+i, u = 2*i/cols-1;
    const c = new T.Color(j === 11 || j === 12 || j === 0 ? 0xffbf58 : 0xbd273c);
    const drop = rows[j];
    c.multiplyScalar(.79+.155*sin(14*u+drop*1.8)+.092*cos(7*u-.6*drop));
    color.setXYZ(k, c.r, c.g, c.b);
    if (j && i) index.push(k-cols-2, k-1, k, k-cols-2, k, k-cols-1);
  }
  geometry.setAttribute('position', position); geometry.setAttribute('color', color); geometry.setIndex(index);
  const cloth = new T.Mesh(geometry, new T.MeshStandardMaterial({ vertexColors: true, side: T.DoubleSide, roughness: 1 }));
  cloth.name = 'Passing mantle'; cloth.frustumCulled = false;
  const clasp = new T.Mesh(new T.OctahedronGeometry(.052), new T.MeshStandardMaterial({ color: 0xffb342 }));
  clasp.name = 'Gold clasp'; clasp.scale.z = .64;
  parent.add(cloth, clasp);
  const fit = [];
  for (const h of rows) for (let i = 0; i <= cols; i++) {
    const u = 2*i/cols-1;
    const ripple = sin(u*14+1.8*h);
    const hem = .015+.018*(1+ripple)+.018*(1+sin(u*6+.8));
    const width = lerp(.145, b.width+.125, ramp(h, 0, .22))+.108*h*h;
    const z = b.neck.z+u*width+.05*h*h;
    const top = b.neck.y+.018-.069*u*u;
    const level = lerp(top, hem, h)-.041*sin(PI*h)*u*u;
    let x = b.neck.x+.084+.31*ramp(h, 0, .21)+.17*h+.29*h**4
      -(.065+.09*ramp(h, 0, .23))*u*u+(.012+.048*h)*ripple;
    for (const p of backSurface) {
      const d = (z-p.z)**2+(level-p.y)**2;
      if (d < .028) x = Math.max(x, p.x+.048-5*d);
    }
    // Keep the irregular hem as the panel turns behind both silhouettes.
    const side = u*(lerp(.145, a.width+.115, ramp(h, 0, .19))+.06*h);
    const back = .09+.21*ramp(h, 0, .23)+h*.21-(.075+.14*ramp(h, 0, .2))*u*u+.031*sin(u*13+h*2);
    const drop = lerp(a.neck.y+.018, a.hem, h)+.022*h*(1+sin(u*13+h*2))-.052*u*u*(1-h);
    const clear = rear+.112+.065*h+.035*u+(.012+.022*h)*ripple;
    const folded = Math.min(-.65, far-.105)-.13*(1-u)-.04*h*(1+ripple);
    fit.push({ x, level, z, clear, folded, startX: a.neck.x-back, startY: drop, startZ: a.neck.z-side });
  }
  let last = -1;
  function draw(elapsed) {
    teacher.position.y = b.base;
    const t = T.MathUtils.clamp(elapsed-ease(elapsed, 18, 32)+ease(elapsed, 32, 60), 8, 107);
    if (last === t) return;
    last = t;
    for (let j = 0; j < rows.length; j++) {
      const h = rows[j], lag = h*h;
      // Lift off Tavi and fold away in -Z. The last row crosses the
      // heel at +68. No row may start its return in Z before that.
      const leave = ease(t, 8, 27+3*lag, .19);
      const carry = ease(t, 18+2*lag, 66+2*lag, .16);
      const lift = ease(t, 8, 45+6*lag);
      const wave = sin(PI*carry);
      const spread = ease(t, 68+lag, 89+lag, .17);
      const fall = ease(t, 69+lag, 89+lag, .18);
      const rest = ease(t, 89+lag, 107, .25);
      for (let i = 0; i <= cols; i++) {
        const u = 2*i/cols-1;
        const k = j*(cols+1)+i;
        const { x, level, z, clear, folded, startX, startY, startZ } = fit[k];
        const fold = sin(u*14+1.8*h+3*carry);
        const peel = .12*ease(t, 8, 20)*(1-carry);
        const bend = wave*(u*(.055+.035*h)+.012*h*fold);
        const high = startY+lift*(.37+.037*h*fold+.05*wave);
        // Spread and lower outside the heel, then approach the fitted
        // surface from +X. No Z interpolation continues through the back.
        position.setXYZ(k,
          lerp(lerp(startX, clear, carry)-peel+bend, x, rest)+billow(elapsed, h, u),
          lerp(high, level, fall),
          lerp(lerp(startZ, folded, leave)-.12*wave, z, spread));
      }
    }
    position.needsUpdate = true;
    geometry.computeVertexNormals();
    geometry.computeBoundingSphere();
    clasp.position.fromBufferAttribute(position, cols/2);
    clasp.rotation.y = PI*ramp(elapsed, 8, 107);
  }
  draw(0);
  return { draw, contact: leg.contact,
    reset() { last = -1; boy.position.y = 0; leg.set(false); },
    stand() { boy.position.y = a.base; leg.set(true); }};
}
