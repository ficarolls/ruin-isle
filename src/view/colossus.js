// The guardian on screen. A plain stand-in until the world's rigged statue (guardian.glb) takes its place:
// a block of stone the statue's size, with cold violet eyes, that leans into its blows and kneels.
import * as THREE from 'three';
import { GLINT } from '../enemies.js';

const lerp = (a, b, k) => a + (b - a) * k;

export function makeColossus() {
  const group = new THREE.Group(), body = new THREE.Group();
  const stone = new THREE.MeshStandardMaterial({ color: 0x6b6d78, roughness: .95 });
  const glow = new THREE.MeshBasicMaterial({ color: 0xa98bff });
  const part = (w, h, d, y, x = 0, material = stone) => {
    const mesh = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), material);
    mesh.position.set(x, y, 0);
    mesh.castShadow = material === stone;
    body.add(mesh);
    return mesh;
  };
  part(1.6, 2, 1.1, 1);                 // legs
  part(2.6, 2.2, 1.4, 3.1);             // chest
  part(1.1, 1.1, 1, 4.75);              // head
  const left = part(.8, 2.6, .8, 2.9, 1.8), right = part(.8, 2.6, .8, 2.9, -1.8);
  for (const x of [-.25, .25]) part(.16, .1, .05, 4.85, x, glow).position.z = .51;
  group.add(body);
  let lean = 0, sink = 0;
  return {
    group, materials: [], uniforms: { uBurn: { value: 0 }, uGone: { value: 0 } },
    reset() { lean = sink = 0; body.rotation.set(0, 0, 0); body.position.y = 0; },
    update(e, dt, t, run) {
      const k = 1 - Math.exp(-8 * dt), wind = e.state === 'tell', blow = e.state === 'strike';
      lean = lerp(lean, wind ? -.18 : blow ? .3 : 0, k);
      sink = lerp(sink, e.state === 'kneel' || e.state === 'finish' ? -1.2 : e.state === 'wake' ? -.6 : 0, k);
      body.rotation.x = lean;
      body.position.y = sink;
      const raise = wind && e.move === 'fist' ? -2.4 : wind && e.move === 'sweep' ? -1.2 : 0;
      right.rotation.x = lerp(right.rotation.x, raise, k);
      left.rotation.x = lerp(left.rotation.x, wind && e.move === 'stomp' ? -.6 : 0, k);
      let glint = 0;
      for (const mark of run.marks) if (mark.enemyId === e.id && !mark.done) {
        glint = Math.max(glint, 1 - Math.abs(mark.due - run.tick - GLINT) / 4);
      }
      stone.emissive.setRGB(.22, .12, .36).multiplyScalar(glint * 2);
      glow.color.set(0xa98bff).multiplyScalar((wind ? 1.6 : 1) + glint * 3);
      group.visible = e.state !== 'dead';
    }
  };
}
