// Both plain pictures live in the same loaded island. The one stream can finish
// or fail behind the hidden island without changing a single simulation step.
import * as THREE from 'three';
import { summit, slabs, rails, seats, land } from '../../../levels/summit/index.js';
import { duel } from './duel.js';
import { eyeFor } from '../isle/camera.js';

export function withSummit(base) {
  return { ...base, foes: { ...base.foes, husk: 18, soldier: 4 },
    async build(kit, files, breathe) {
      const stage = await base.build(kit, files, breathe);
      const root = new THREE.Group(), home = stage.group, temple = new THREE.Group();
      root.add(home, temple);
      temple.visible = false;
      const camera = eyeFor(summit), normal = stage.camera;
      const { ground, floor, update, event, shot, reset } = stage;
      const box = new THREE.BoxGeometry(), colors = new Map();
      function block(x, y, z, w, h, d, color, glow = false, group = temple) {
        if (!colors.has(color)) colors.set(color, glow ? new THREE.MeshBasicMaterial({ color }) :
          new THREE.MeshStandardMaterial({ color, emissive: color, emissiveIntensity: .27, roughness: .9 }));
        const m = new THREE.Mesh(box, colors.get(color));
        m.position.set(x, y + h / 2, z);
        m.scale.set(w, h, d);
        m.receiveShadow = !glow;
        group.add(m);
        return m;
      }
      for (const s of slabs) block(s.x, s.y - 2, (s.z0 + s.z1) / 2, s.w, 2, s.z1 - s.z0, 0x918198);
      for (const w of rails) block(w.x, 0, w.z, 2 * w.hx, 1, 2 * w.hz, 0x6a627e);
      for (const z of [74, 56, 42, 28, 12, -12]) for (const side of [-1, 1]) {
        const x = side * 11;
        block(x, -10, z, 2, 10, 2, 0x413750);
        block(x, 0, z, 1, 1.7, 1, 0xffbf49, true);
      }
      block(-4, 0, 98, 1, 1.35, 1, 0xffbf49, true);
      const folk = seats.map(p => block(p.x, 0, p.z, .8, 1.65, .75, 0x52bba7));
      const gate = block(0, 0, 87.9, 18, .6, .2, 0x504067);
      const sky = new THREE.Mesh(new THREE.SphereGeometry(220, 24, 12),
        new THREE.MeshBasicMaterial({ color: 0x392e5c, side: THREE.BackSide }));
      temple.add(sky);
      block(0, 30, -90, 11, 11, 2, 0xffdc98, true);
      const path = block(-58, 2.95, -253, 4, .24, 1.4, 0xffcb56, true, home);
      const actors = duel(temple, block);
      const refresh = run => {
        if (temple.visible) actors(run);
        path.visible = run.tale?.phase === 'bridge';
        gate.visible = run.stepName === 'camp';
        folk.forEach((m, i) => { m.visible = run.friends?.[seats[i].name] === 'helped'; });
      };
      return Object.assign(stage, {
        group: root,
        ground: (x, z) => temple.visible ? land(x, z) : ground(x, z),
        floor: (x, z) => temple.visible ? land(x, z) ?? -6 : floor(x, z),
        reset(run, fresh) {
          const up = run.level === 'summit';
          temple.visible = up;
          home.visible = !up;
          stage.camera = up ? camera : normal;
          kit.rig.place(stage.camera, stage.ground);
          refresh(run);
          if (!up) reset(run, fresh);
          else kit.shared.uAsh.value.set(0, 0, 0, 0);
        },
        update(run, frame) { refresh(run); if (!temple.visible) update(run, frame); },
        event(e, run, calm) { if (!temple.visible) event(e, run, calm); },
        shot(...args) { if (!temple.visible) shot(...args); }
      });
    }
  };
}
