import * as T from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { hands } from './hands.js';

const { sin, cos, PI } = Math;
const ease = T.MathUtils.smoothstep;
const vec = (x, y, z) => new T.Vector3(x, y, z);

// Bearings in the shot, not new map coordinates. The sharp ridgeline, two
// waves, fir and bent grasses are also the four ends of the same light trail.
const homes = [
  [.72, 2.06, -.38, 0xffba57, [[[-5, -1], [-2, 3], [0, 0], [2, 2], [5, -1]]]],
  [1.32, 1.23, -1.14, 0x61deff, [[[-5, 0], [-3, 1], [-1, 0], [1, 1], [3, 0], [5, 1]], [[-3, -2], [0, -1], [3, -2]]]],
  [1.78, 1.95, -.67, 0xff824c, [[[0, -3], [0, 4]], [[-3, -2], [0, 1], [3, -2]], [[-2, 1], [0, 4], [2, 1]]]],
  [1.04, 1.49, -1.38, 0xacf68e, [[[-4, 2], [-2, 1], [0, -3], [2, 0], [4, 1]], [[0, -3], [0, 1], [1, 3]]]]
];

function emblem(parent, i) {
  const [x, y, z, tint, lines] = homes[i], pieces = [];
  for (const line of lines) for (let k = 1; k < line.length; k++) {
    const [a, b] = line[k-1], [c, d] = line[k];
    const geo = new T.PlaneGeometry(.065*Math.hypot(c-a, d-b)+.02, .031);
    geo.rotateZ(Math.atan2(d-b, c-a));
    geo.translate((a+c)*.0325, (b+d)*.0325, 0);
    pieces.push(geo);
  }
  const mesh = new T.Mesh(mergeGeometries(pieces), new T.MeshBasicMaterial({
    color: tint, transparent: true, depthWrite: false, side: T.DoubleSide
  }));
  mesh.position.set(x, y, z); mesh.name = 'Home '+i; mesh.visible = false; parent.add(mesh);
  return mesh;
}

// The jagged outline and colours are shared by eye with the cut to the steps.
// Carry at the near hip, point down. A single opaque batch, never part of an echo.
function brokenBlade(group) {
  const pieces = [];
  function add(shape, hex, x, y, z) {
    const g = shape.index ? shape.toNonIndexed() : shape;
    g.translate(x, y, z);
    const c = new T.Color(hex), colors = new T.BufferAttribute(new Float32Array(3*g.attributes.position.count), 3);
    for (let i = 0; i < colors.count; i++) colors.setXYZ(i, c.r, c.g, c.b);
    for (const key of Object.keys(g.attributes)) if (key !== 'position') g.deleteAttribute(key);
    g.setAttribute('color', colors); pieces.push(g);
  }
  add(new T.OctahedronGeometry(.055), 0xeaa246, 0, .281, 0);
  add(new T.BoxGeometry(.063, .26, .054), 0x713e27, 0, .15, 0);
  add(new T.BoxGeometry(.282, .055, .076), 0xffbb47, 0, 0, 0);
  const blade = [[0, -.071], [.369, -.084], [.296, -.014], [.383, .043], [.338, .079], [0, .071]];
  const outline = new T.Shape(blade.map(([s, w]) => new T.Vector2(w, -s)));
  add(new T.ExtrudeGeometry(outline, { depth: .032, bevelEnabled: false }), 0xf4e3cc, 0, -.024, -.016);
  add(new T.BoxGeometry(.028, .316, .012), 0x796c88, 0, -.174, .018);
  const m = new T.Mesh(mergeGeometries(pieces), new T.MeshStandardMaterial({ vertexColors: true, roughness: .65 }));
  m.name = 'Summit shard'; m.position.set(-.19, .72, .276); m.rotation.z = -.38; m.scale.setScalar(.91);
  m.castShadow = true; group.add(m);
  return m;
}

function seat(form, palm, angle, size) {
  form.rotation.z = angle; form.scale.setScalar(size);
  form.updateMatrixWorld(true);
  let low = Infinity;
  const pt = vec(), base = vec();
  form.traverse(m => {
    if (!m.isMesh) return;
    const attr = m.geometry.attributes.position;
    for (let i = 0; i < attr.count; i++) {
      pt.fromBufferAttribute(attr, i).applyMatrix4(m.matrixWorld);
      if (pt.y < low) { low = pt.y; base.copy(pt); }
    }
  });
  return palm.clone().sub(base).add(vec(0, .002, 0));
}

export function returns(parent, boy, gifts) {
  const fingers = hands(boy);
  const marks = homes.map((_, i) => emblem(parent, i));
  const angles = [-.31, 0, -.36, -.43], sizes = [.44, .50, .44, .49];
  const via = [vec(.95, 1.93, .28), vec(1.16, 1.69, .18), vec(1.24, 1.83, .13), vec(1.51, 1.88, -.45)];
  const curves = gifts.map((g, i) => {
    g.name = 'Offering '+i;
    const start = seat(g, fingers.poses[i].palm, angles[i], sizes[i]);
    return new T.QuadraticBezierCurve3(start, via[i], marks[i].position.clone());
  });
  const trail = new T.InstancedMesh(new T.OctahedronGeometry(1), new T.MeshBasicMaterial(), 12);
  trail.name = 'Return sparks'; trail.frustumCulled = false;
  parent.add(trail);
  // A faint afterglow at the destination, with no duplicate outline.
  const glints = marks.map((mark, i) => {
    const g = new T.CircleGeometry(.17, 16), c = mark.material.color;
    const rgba = [c.r, c.g, c.b, 1];
    for (let k = 1; k < g.attributes.position.count; k++) rgba.push(c.r, c.g, c.b, 0);
    g.setAttribute('color', new T.Float32BufferAttribute(rgba, 4));
    const glow = new T.Mesh(g, new T.MeshBasicMaterial({ transparent: true, vertexColors: true,
      blending: T.AdditiveBlending, depthWrite: false }));
    glow.name = 'Memory '+i;
    glow.position.copy(mark.position); glow.visible = false; parent.add(glow);
    return glow;
  });
  const matrix = new T.Matrix4(), p = vec();
  const shard = brokenBlade(boy.group);
  // Tavi faces across the shot, so the world-facing hip is his right.
  shard.position.copy(boy.group.worldToLocal(vec(-.15, .72, .302)));
  shard.quaternion.copy(boy.group.quaternion).invert().multiply(new T.Quaternion().setFromAxisAngle(vec(0, 0, 1), -.38));
  function shine(i, t, f) {
    trail.visible = true;
    trail.material.color.copy(marks[i].material.color);
    for (let k = 0; k < trail.count; k++) {
      const s = (1-k/12)*f, u = Math.max(0, t-.017*k);
      curves[i].getPoint(u, p);
      p.x += .041*sin(21*u+k)*s; p.y += .048*cos(14*u+k)*s;
      trail.setMatrixAt(k, matrix.makeScale(.031*s, .047*s, .024*s).setPosition(p));
    }
    trail.instanceMatrix.needsUpdate = true;
  }
  function draw(n, held, dt, echo, echoAge) {
    const flying = dt >= 0 && dt < 54 && n > 0, offer = held > 0 && n < 4;
    const opening = offer ? ease(held, 1, 29) : 0;
    const away = flying ? 1-ease(dt, 6, 32) : 0;
    if (away) fingers.blend(n-1, away);
    if (opening) fingers.blend(n, opening);
    trail.visible = false;
    for (let i = 0; i < 4; i++) {
      const gift = gifts[i], mark = marks[i], now = flying && n === i+1;
      const ready = offer && i === n && held >= 30;
      gift.visible = now || ready;
      // Hold the exact launch pose before the action. No remembered flight on reload.
      if (gift.visible) {
        const t = now ? dt/54 : 0;
        const grow = ready ? ease(held, 29, 43) : 1;
        gift.scale.setScalar(sizes[i]*grow*(1+.21*sin(PI*t))*(1-ease(t, .51, 1)));
        gift.rotation.z = angles[i]+[.3, -.72, .12, -.94][i]*t;
        curves[i].getPoint(t, gift.position);
        if (ready) gift.position.lerp(fingers.poses[i].palm, 1-grow);
        if (now) shine(i, t, ease(t, 0, .13)*(1-ease(t, .91, 1)));
      }
      const late = echo === i && i < n && !now && echoAge < 153;
      // Only the destination breathes again on a queued line. No second weapon.
      const pulse = late ? sin(PI*echoAge/153) : 0;
      const arrival = n === i+1 && dt >= 0 ? ease(dt, 22, 46)*(1-ease(dt, 54, 89)) : 0;
      mark.visible = arrival > .001;
      mark.material.opacity = arrival;
      mark.scale.setScalar(.72+.25*arrival);
      const glint = glints[i];
      glint.visible = pulse > .001 && arrival < .01;
      glint.material.opacity = pulse*((flying || offer) ? .22 : .44);
      glint.scale.setScalar(.48+.25*pulse);
    }
  }
  return { shard, restore: fingers.restore, draw };
}
