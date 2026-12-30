// Both plain pictures live in the same loaded island. Full pictures can
// finish or fail behind the hidden island without changing any inputs.
import * as THREE from 'three';
import { LEVELS } from '../../../levels/index.js';
import { summit, slabs, rails, seats, land } from '../../../levels/summit/index.js';
import { crossing, vista } from './bridge.js';
import { root as span, boards } from '../../../levels/summit/bridge.js';
import { topOf } from '../../../board.js';
import { duel } from './duel.js';
import { pairFor, framePair, handover } from './pair.js';
import { eyeFor } from '../isle/camera.js';
import { camp, campShot, resting } from './cast.js';
import { bridgeBeacons, leadOf, squareFires, stoneStream } from './stone.js';
import { headlands, morning, frameMorning, dawnCut } from './landscape.js';
import { hearthShot } from './hearth-shot.js';
import { warmVillage } from './warm-village.js';
import { crownView } from './closing.js';

export function withSummit(base) {
  // The view already fetches hero.glb. Take copies for the seated poses
  // before makeHero joins the skins of the playable model.
  return { ...base, files: [...base.files, 'hero'], foes: { ...base.foes, husk: 18, soldier: 4 },
    async build(kit, files, breathe) {
      const stage = await base.build(kit, files, breathe);
      const root = new THREE.Group(), home = stage.group, temple = new THREE.Group();
      const mountain = new THREE.Group();
      root.add(home, mountain);
      const evening = await hearthShot(root, home, files, LEVELS.isle.fireAt, seats, breathe);
      const village = kit.credits && warmVillage(kit.credits, stage.creditsHearth, stage.plainHearth, evening.group);
      const kingShot = crownView();
      mountain.visible = false;
      mountain.add(temple, new THREE.HemisphereLight(0xfff2ea, 0xb3a1b6, 1.75));
      const { roof, dissolve } = morning(mountain, files);
      headlands(temple);
      const camera = eyeFor(summit, [{ vista }]), normal = stage.camera;
      const { ground, floor, update, event, shot, reset, heroPose, dispose } = stage;
      const plain = new THREE.Group();
      temple.add(plain);
      const scenery = stoneStream(temple, plain, roof, kit.disposeModel);
      const atFire = campShot();
      let pair = null, seated = false, player, hidden;
      function showPlayer() {
        if (hidden && hidden.body === player) {
          player.group.visible = hidden.group;
          player.world.visible = hidden.world;
        }
        hidden = null;
      }
      const dawn = dawnCut(), gifts = handover();
      function releaseShot() {
        if (!pair && !seated) return;
        kit.rig.shot.free = false;
        kit.rig.shot.on = 0;
        pair = null;
        seated = false;
      }
      const box = new THREE.BoxGeometry(), colors = new Map();
      function block(x, y, z, w, h, d, color, glow = false, group = plain) {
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
      const bowls = [], lightSquare = squareFires(temple);
      for (const z of bridgeBeacons) for (const side of [-1, 1]) {
        const x = side * 4.9;
        block(x, -10, z, 1.6, 10.75, 1.6, 0x413750);
        block(x, .75, z, 1.75, .28, 1.75, 0x806781);
        const flame = block(x, 1, z, .69, 1.24, .69, 0xffbf49, true);
        flame.rotation.z = .3 * side;
        bowls.push({ z, flame });
      }
      const company = camp(temple, files, seats);
      const teacher = resting(files.keeper, 'keeper', { kneel: true });
      const gate = block(0, 0, 87.9, 18, .6, .2, 0x504067, false, temple);
      const sky = new THREE.Mesh(new THREE.SphereGeometry(220, 24, 12),
        new THREE.MeshBasicMaterial({ color: 0x392e5c, side: THREE.BackSide }));
      temple.add(sky);
      block(0, 30, -90, 11, 11, 2, 0xffdc98, true);
      const path = block(-58, 2.95, -253, 4, .24, 1.4, 0xffcb56, true, home);
      const actors = duel(temple, files, teacher), bridge = crossing(temple, files);
      let supported = false, closest = Infinity;
      const surface = (x, z) => land(x, z) ?? (supported ? topOf(span, x, z) : null);
      const refresh = run => {
        const lead = leadOf(run.story?.assists);
        roof.visible = run.stepName === 'dawn' && !pair?.gifts;
        temple.visible = mountain.visible && !roof.visible;
        if (temple.visible) closest = Math.min(closest, run.hero.z);
        const king = scenery.update(run, closest, lead);
        if (temple.visible) {
          actors.draw(run, pair, king);
          company(run, seated);
          lightSquare(closest, lead, !!pair?.king);
          bridge.draw(run);
          supported = boards(run).length > 0;
          for (const { z, flame } of bowls) {
            flame.visible = closest < z + 5 || z === lead;
            flame.scale.y = z === lead ? 2.1 + .3 * Math.cos(run.tick / 8) : 1.24;
          }
        }
        path.visible = run.tale?.phase === 'bridge';
        gate.visible = run.stepName === 'camp';
      };
      return Object.assign(stage, {
        group: root,
        dispose() {
          village?.stop();
          showPlayer();
          evening.dispose();
          kingShot.reset();
          scenery.dispose();
          dispose();
        },
        ground: (x, z) => mountain.visible ? surface(x, z) : ground(x, z),
        floor: (x, z) => mountain.visible ? surface(x, z) ?? -6 : floor(x, z),
        reset(run, fresh) {
          village?.stop();
          releaseShot();
          showPlayer();
          evening.reset();
          kingShot.reset();
          dawn.reset();
          gifts.reset();
          actors.reset();
          atFire(null);
          const up = run.level === 'summit';
          bridge.reset();
          closest = Infinity;
          mountain.visible = up;
          home.visible = !up;
          stage.camera = up ? camera : normal;
          kit.rig.place(stage.camera, stage.ground);
          refresh(run);
          if (!up) reset(run, fresh);
          else kit.shared.uAsh.value.set(0, 0, 0, 0);
        },
        update(run, frame) {
          refresh(run);
          if (!mountain.visible) {
            update(run, frame);
            village?.update(run, frame.live && home.visible);
            if (!evening.active) return showPlayer();
            if (player) {
              if (!hidden) kit.effects.reset();
              if (hidden?.body !== player) hidden = { body: player, group: player.group.visible, world: player.world.visible };
              player.group.visible = player.world.visible = false;
            }
            return;
          }
          // The seated and handover poses have their own body. The fighting
          // kit, its halo and sword trail stay with the playable body.
          if (player && (seated || pair)) player.group.visible = player.world.visible = false;
        },
        event(e, run, calm) {
          if (mountain.visible) {
            if (e.type === 'save' && e.skipped === 'cloak') gifts.skip();
            actors.event(e, run);
            bridge.event(e, run);
          }
          else event(e, run, calm);
        },
        heroPose(run, at, mix, hero) {
          player = hero;
          if (!mountain.visible) return heroPose(run, at, mix, hero);
          return seated || run.stepName === 'dawn' ? { sheathed: true } : pair?.hero;
        },
        spoken(name, run) {
          if (run.level === 'summit') {
            gifts.spoken(name);
            dawn.spoken(name);
            if (run.stepName === 'crown') kingShot.spoken(name);
          }
          evening.spoken(run, name);
        },
        shot(run, rig, ...args) {
          if (run.stepName !== 'crown') kingShot.reset();
          if (run.stepName !== 'dawn') dawn.reset();
          if (!mountain.visible && evening.frame(run, rig, args[2])) return;
          if (!mountain.visible) return shot(run, rig, ...args);
          if (atFire(run, rig)) {
            if (!seated) kit.effects.reset();
            seated = true;
            return;
          }
          const plan = gifts.frame(run), next = pairFor(run);
          if (!next) return releaseShot();
          // Do not carry the winning sword trail into the new picture.
          if (!pair) kit.effects.reset();
          pair = next;
          pair.crownAge = kingShot.age(run);
          pair.gifts = plan;
          if (run.stepName === 'dawn' && !plan) {
            const wide = dawn.frame(run.story.age ?? 0);
            dissolve(wide);
            frameMorning(rig, wide);
          } else framePair(pair, rig);
        }
      });
    }
  };
}
