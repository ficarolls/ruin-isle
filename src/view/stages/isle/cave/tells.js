// The Listener's violet wind-ups share a draw. The sweep lifts a low breaking crest.
// The charge pulls three streams of dust towards the sound, along the line she actually runs.
import * as THREE from 'three';

const STEPS = 48, STRIPS = 3, ROW = STEPS + 1;

export function listenerTells() {
  const geo = new THREE.BufferGeometry(), indices = [];
  const attribute = () => new THREE.BufferAttribute(new Float32Array(STRIPS * ROW * 2 * 3), 3).setUsage(THREE.DynamicDrawUsage);
  const pos = attribute(), color = attribute();
  geo.setAttribute('position', pos);
  geo.setAttribute('color', color);
  for (let j = 0; j < STRIPS; j++) for (let i = 0; i < STEPS; i++) {
    const k = 2 * (j * ROW + i);
    indices.push(k, k + 1, k + 2, k + 1, k + 3, k + 2);
  }
  geo.setIndex(indices);
  const mesh = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({
    vertexColors: true, side: THREE.DoubleSide, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false
  }));
  mesh.visible = mesh.frustumCulled = false;

  function crest(m, t) {
    for (let i = 0; i <= STEPS; i++) {
      const a = (2 * i / STEPS - 1) * m.half, x = Math.sin(a), z = Math.cos(a);
      const edge = Math.min(1, i / 5, (STEPS - i) / 5);
      const r = 1.7 + (m.r - 1.7) * t + .09 * Math.sin(11 * a - 8 * t);
      const y = edge * (.36 + .18 * t + .09 * Math.sin(16 * a + 12 * t) + .08 * Math.cos(31 * a));
      const k = i * 2, lip = k + 2 * ROW, foam = lip + 2 * ROW;
      pos.setXYZ(k, x * (r - .55), 0, z * (r - .55));
      pos.setXYZ(k + 1, x * r, y, z * r);
      pos.setXYZ(lip, x * r, y, z * r);
      pos.setXYZ(lip + 1, x * (r + .09), y * .84, z * (r + .09));
      pos.setXYZ(foam, x * (r - .1), y * .8, z * (r - .1));
      pos.setXYZ(foam + 1, x * (r - .21), y * (i % 3 ? .85 : 1.45), z * (r - .21));
      color.setXYZ(k, 0, 0, 0);
      color.setXYZ(k + 1, .65 * edge, .12 * edge, 1.5 * edge);
      color.setXYZ(lip, 1.5 * edge, .92 * edge, 2 * edge);
      color.setXYZ(lip + 1, .55 * edge, .22 * edge, .9 * edge);
      color.setXYZ(foam, edge, .6 * edge, 1.3 * edge);
      color.setXYZ(foam + 1, 0, 0, 0);
    }
  }

  function trail(m, t) {
    for (let j = 0; j < STRIPS; j++) for (let i = 0; i <= STEPS; i++) {
      const s = i / STEPS, k = 2 * (j * ROW + i);
      // She can stop just a few paces away. Start outside the shoulders so even a
      // short run has a visible direction before the streams meet at the pillar.
      const phase = (s * 2 - t * 3 + 4) % 1;
      const pulse = phase ** 3, fade = Math.min(1, i / 5, (STEPS - i) / 3);
      const side = j - 1, spread = 3.35 * (1 - s ** 3);
      const x = side * spread, y = .24 + (1 - s) * (.45 + 1.35 * Math.abs(side)) + .12 * pulse;
      const w = (.065 + .105 * pulse) * fade, b = (.23 + 1.65 * pulse) * fade;
      pos.setXYZ(k, x - w, y, s * m.length);
      pos.setXYZ(k + 1, x + w, y + (.12 + .21 * pulse) * fade, s * m.length);
      color.setXYZ(k, .72 * b, .22 * b, 1.36 * b);
      color.setXYZ(k + 1, b, .65 * b, 1.45 * b);
    }
  }

  // Three vibrating strings in the air. Each tightens, flares and vanishes on its own beat.
  function fan(e, marks) {
    mesh.position.set(e.x, e.y, e.z);
    mesh.rotation.y = 0;
    color.array.fill(0);
    for (const m of marks) {
      if (m.cast !== e.cast) continue;
      const t = m.t / m.total, w = .085 + .16 * t ** 5;
      for (let i = 0; i <= STEPS; i++) {
        const k = 2 * (m.swing * ROW + i), s = i / STEPS, d = s * m.length;
        const y = 1.1 + .17 * Math.sin(52 * s - 30 * t) * (1 - t);
        const b = (.67 + 2.8 * t ** 6) * (.85 + .25 * Math.cos(32 * s - 41 * t));
        pos.setXYZ(k, m.fx * d - m.fz * w, y - w, m.fz * d + m.fx * w);
        pos.setXYZ(k + 1, m.fx * d + m.fz * w, y + w, m.fz * d - m.fx * w);
        color.setXYZ(k, b * .8, b * .3, b);
        color.setXYZ(k + 1, b, b * .76, b * 1.4);
      }
    }
  }

  function update(e, mark, marks) {
    mesh.visible = !!mark && (e.move === 'sweep' || e.move === 'charge' || e.move === 'beam');
    if (!mesh.visible) return;
    mesh.position.set(mark.x, e.y + .04, mark.z);
    mesh.rotation.y = Math.atan2(mark.fx, mark.fz);
    const t = mark.t / mark.total;
    if (e.move === 'beam') fan(e, marks);
    else if (e.move === 'sweep') crest(mark, t);
    else trail(mark, t);
    pos.needsUpdate = color.needsUpdate = true;
  }
  return { mesh, update };
}
