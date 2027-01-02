import * as T from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

// A single faceted mesh used only on the roof. Keep the original circlet
// in the prison and the duel. The flat underside bears on the slab.
export function diadem() {
  const parts = [];
  function metal(shape, base) {
    const g = shape.index ? shape.toNonIndexed() : shape;
    g.computeVertexNormals();
    const n = g.attributes.normal, rgb = [], tint = new T.Color(base);
    for (let i = 0; i < n.count; i++) {
      const light = .48+.52*Math.max(0, n.getY(i)*.8-n.getX(i)*.52+n.getZ(i)*.24);
      rgb.push(tint.r*light, tint.g*light, tint.b*light);
    }
    g.setAttribute('color', new T.Float32BufferAttribute(rgb, 3));
    g.deleteAttribute('uv'); parts.push(g);
  }
  const section = [[.284, -.065], [.33, -.065], [.345, -.046], [.329, -.028], [.344, .043],
    [.354, .057], [.337, .076], [.305, .076], [.284, -.065]];
  metal(new T.LatheGeometry(section.map(p => new T.Vector2(...p)), 16), 0xe4a050);
  for (let i = 0; i < 8; i++) {
    const a = i*Math.PI/4;
    const high = !(i%2);
    metal(new T.OctahedronGeometry(1).scale(.111, high ? .192 : .13, .052)
      .translate(0, high ? .193 : .14, .324).rotateY(a), high ? 0xffc978 : 0xcd8442);
    metal(new T.OctahedronGeometry(.048).scale(.94, 1.24, .53)
      .translate(0, .026, .353).rotateY(a), i%2 ? 0x98435a : 0x61bdc2);
  }
  const mesh = new T.Mesh(mergeGeometries(parts), new T.MeshStandardMaterial({
    vertexColors: true, flatShading: true, roughness: .48, metalness: .18, emissive: 0x251106
  }));
  mesh.receiveShadow = true; mesh.name = 'Summit crown';
  return mesh;
}

// The kerbs are fixed to the actual rim, not the camera or player. Only
// the far side is visible. Never put a false barrier across the top stair
// or doorway. Pillar bases descend below the lip. No flames or extra lights.
export function vespers(release) {
  const sides = [];
  for (const side of [-1, 1]) {
    const pieces = [];
    function add(geometry, tint, x, y, z) {
      const g = geometry.index ? geometry.toNonIndexed() : geometry;
      g.translate(x, y, z);
      const c = new T.Color(tint), rgb = [];
      for (let i = 0; i < g.attributes.position.count; i++) rgb.push(c.r, c.g, c.b);
      g.deleteAttribute('uv'); g.setAttribute('color', new T.Float32BufferAttribute(rgb, 3));
      pieces.push(g);
    }
    const x = side*13.34;
    add(new T.BoxGeometry(.82, 2.9, 14), 0x504960, x, -1.02, 0);
    add(new T.BoxGeometry(.87, .12, 14), 0x84758a, x, .47, 0);
    for (const z of [-6.4, -3.2, 0, 3.2, 6.4]) {
      const h = Math.abs(z) > 5 ? 2.64 : 1.64;
      add(new T.CylinderGeometry(.36, .50, h+.41, 8), 0x645975, x, (h-.41)/2, z);
      add(new T.CylinderGeometry(.46, .33, .21, 8), 0x8a7c89, x, h, z);
      add(new T.CylinderGeometry(.34, .47, .092, 8), 0xb7906d, x, h+.132, z);
      add(new T.CylinderGeometry(.17, .32, .30, 8), 0x756785, x, h+.32, z);
      add(new T.OctahedronGeometry(.125).scale(.52, 2, 1), 0xb9916c, x-side*.358, h-.36, z);
    }
    const mesh = new T.Mesh(mergeGeometries(pieces), new T.MeshStandardMaterial({ vertexColors: true, roughness: 1 }));
    mesh.name = 'Roof cornice '+side; mesh.receiveShadow = true;
    release.add(mesh); sides.push([side, mesh]);
  }
  // A wash on real stone clipped by the rectangular roof. No transparent
  // plane beyond its edge, even if the last hit was in a corner.
  const geo = new T.PlaneGeometry(25.96, 13.96, 32, 18).rotateX(-Math.PI/2);
  const p = geo.attributes.position;
  const rgba = new T.BufferAttribute(new Float32Array(p.count*4), 4);
  geo.setAttribute('color', rgba);
  const pool = new T.Mesh(geo, new T.MeshBasicMaterial({ vertexColors: true,
    transparent: true, depthWrite: false, side: T.FrontSide }));
  pool.name = 'Roof reflected sky'; pool.renderOrder = -2;
  release.add(pool);
  let last;
  return pair => {
    const { origin: o, xAxis: x, zAxis: z } = pair;
    if (last && last.x === o.x && last.z === o.z && last.xAxis === x && last.zAxis === z) return;
    last = {...o, xAxis: x, zAxis: z };
    const yaw = Math.atan2(z, x);
    for (const [side, m] of [...sides, [0, pool]]) {
      m.visible = !side || side*z > .72;
      const dx = -o.x, dz = -58-o.z;
      m.position.set(dx*x+dz*z, side ? 0 : .028, dz*x-dx*z);
      m.rotation.y = yaw;
    }
    const warm = new T.Color(0xffb35a), cool = new T.Color(0x28244f), c = warm.clone();
    for (let i = 0; i < p.count; i++) {
      const dx = p.getX(i)-o.x-x*1.15, dz = p.getZ(i)-58-o.z-z*1.15;
      const glow = Math.exp(-.23*(dx*dx+dz*dz));
      c.copy(cool).lerp(warm, glow);
      rgba.setXYZW(i, c.r, c.g, c.b, .36-.16*glow);
    }
    rgba.needsUpdate = true;
  };
}
