// Both plain pictures live in the same loaded island. Full pictures can
// finish or fail behind the hidden island without changing any inputs.
import * as THREE from 'three';
import { summit, slabs, rails, seats, land } from '../../../levels/summit/index.js';
import { crossing, vista } from './bridge.js';
import { root as span, boards } from '../../../levels/summit/bridge.js';
import { topOf } from '../../../board.js';
import { duel } from './duel.js';
import { pairFor, framePair, handover } from './pair.js';
import { eyeFor } from '../isle/camera.js';
import { camp, campShot, resting } from './cast.js';
import { threshold } from './camp.js';
import { nightSky } from './night.js';
import { bridgeBeacons, leadOf, squareFires, stoneStream } from './stone.js';
import { headlands, morning, frameMorning, dawnCut } from './landscape.js';
import { hearthShot } from './hearth-shot.js';
import { warmVillage } from './warm-village.js';
import { crownView } from './closing.js';

function glow(group, box, material, x, y, z, w, h, d) {
  const mesh = new THREE.Mesh(box, material);
  mesh.position.set(x, y + h / 2, z);
  mesh.scale.set(w, h, d);
  group.add(mesh);
  return mesh;
}

export function plainTemple(box) {
  const group = new THREE.Group(), matrix = new THREE.Matrix4();
  function blocks(name, color, rows) {
    const material = new THREE.MeshStandardMaterial({ color, emissive: color, emissiveIntensity: .27, roughness: .9 });
    const batch = new THREE.InstancedMesh(box, material, rows.length);
    batch.name = 'Summit plain ' + name;
    batch.receiveShadow = true;
    rows.forEach(([x, y, z, w, h, d], i) => batch.setMatrixAt(i, matrix.makeScale(w, h, d).setPosition(x, y + h / 2, z)));
    // Warm-up temporarily draws only the first block. Cache the whole span now.
    batch.computeBoundingSphere();
    group.add(batch);
  }
  blocks('slabs', 0x918198, slabs.map(s => [s.x, s.y - 2, (s.z0 + s.z1) / 2, s.w, 2, s.z1 - s.z0]));
  blocks('rails', 0x6a627e, rails.map(w => [w.x, 0, w.z, 2 * w.hx, 1, 2 * w.hz]));
  const bowls = [], pillars = [], caps = [], fire = new THREE.MeshBasicMaterial({ color: 0xffbf49 });
  for (const z of bridgeBeacons) for (const side of [-1, 1]) {
    const x = side * 4.9;
    pillars.push([x, -10, z, 1.6, 10.75, 1.6]);
    caps.push([x, .75, z, 1.75, .28, 1.75]);
    const flame = glow(group, box, fire, x, 1, z, .69, 1.24, .69);
    flame.name = 'Summit beacon';
    flame.rotation.z = .3 * side;
    bowls.push(flame);
  }
  blocks('pillars', 0x413750, pillars);
  blocks('caps', 0x806781, caps);

  // The vigil silhouette during streaming. Height is relative to the last
  // tread. Above the court the planes face down the stair (+Z), so an
  // orbit behind the landing sees through the back of the carving.
  const court = slabs.at(-1), face = court.z0 - 3.1;
  const points = [], colors = [], indices = [], tint = new THREE.Color();
  const shade = 0x302941, rock = 0x524766, stone = 0x706180, rim = 0xa092a8;
  const amber = 0xf5ad58, gold = 0xffda87;
  function quad(z, a, b, c, d, ca, cb, cc, cd) {
    const i = points.length / 3;
    for (const [x, y, depth = z] of [a, b, c, d]) points.push(x, y, depth);
    for (const color of [ca, cb, cc, cd]) tint.setHex(color).toArray(colors, colors.length);
    indices.push(i, i + 1, i + 2, i, i + 2, i + 3);
  }
  function panel(x, y, z, width, height, low, high = low, top = width) {
    const w = width / 2, t = top / 2;
    quad(z, [x - w, y], [x + w, y], [x + t, y + height], [x - t, y + height], low, low, high, high);
  }

  // The stair has no solid underside in the plain picture. Recess each
  // buttress beneath its tread, then carry the entire court on a crag.
  const steps = slabs.filter(s => s.y > 0 && s !== court);
  for (let i = 0; i < steps.length; i += 6) {
    const s = steps[i];
    panel(0, -40, s.z0, 15, s.y - court.y + 39.6, shade, rock, s.w - .6);
  }
  panel(0, -45, court.z1 - .3, 42, 44, shade, rock, court.w);
  panel(0, -45, court.z0 + .3, 48, 44, shade, rock, court.w);
  panel(0, -45, face, 48, 45, shade, stone, 34);
  const half = court.w / 2;
  quad(face, [-half, -1, court.z0], [half, -1, court.z0], [17, 0], [-17, 0], shade, shade, rock, rock);
  for (const side of [-1, 1]) {
    for (const [x, z, top, w] of [[10, -79, 16, 18], [18, -74, 8, 14], [24, -71, 3, 12]]) {
      const axis = side * x;
      quad(z, [axis - w, -43], [axis + w, -43], [axis + w * .24, top - 3], [axis - w * .31, top],
        shade, shade, rock, stone);
    }
    const x = side * 11.6, z = face - 7;
    panel(x, -16, z, 8, 40, shade, stone, 4.7);
    panel(x, 24, z + .1, 5.8, .8, rock, rim);
    panel(x, 24.8, z, 4.2, 4.2, shade, stone, 3.8);
    panel(x, 29, z, 5, .5, stone, rim);
    panel(x, 29.5, z, 3.4, 4.4, rock, rim, .16);
    for (const h of [6, 12.5, 19, 25.3]) panel(x, h, z + .2, .62, 2.8, amber, gold);
  }

  // Drum and shallow facets across the round roof.
  const drum = face - 15;
  panel(0, -16, drum, 26, 40, shade, stone, 20);
  panel(0, 24, drum, 20.2, .8, stone, rim);
  const hub = points.length / 3;
  points.push(0, 24.8, drum);
  tint.setHex(rock).toArray(colors, colors.length);
  for (let i = 0; i <= 16; i++) {
    const a = i * Math.PI / 16;
    points.push(8.8 * Math.cos(a), 24.8 + 8.8 * Math.sin(a), drum);
    tint.setHex(i < 6 ? stone : 0x9183a0).toArray(colors, colors.length);
    if (i) indices.push(hub, hub + i, hub + i + 1);
  }
  panel(0, 32.8, drum + .1, 2.8, 3, rock, stone, 1.8);
  panel(0, 33.3, drum + .2, .9, 1.6, amber, gold);

  // A blind arch, 5 m by 8.4 m. The light is recessed and fades into
  // the jambs. No floor or entrance extends past the playable slab.
  const spring = 5.9;
  const arch = (i, r) => [r * Math.cos(i * Math.PI / 12), spring + r * Math.sin(i * Math.PI / 12)];
  panel(0, -.5, face - .6, 16, 11, shade);
  for (const side of [-1, 1]) {
    const x = side * 5.75;
    panel(x, 0, face, 6.5, 15, rock, stone);
    panel(side * 2.85, 0, face + .15, .7, spring, stone, rim);
    panel(side * 6.4, 3.2, face + .1, .7, 5.4, amber, gold);
    for (const dx of [4.6, 8.2]) panel(side * dx, 0, face + .4, 1.6, 14 - dx * .3, shade, stone, 1.15);
  }
  for (let i = 0; i < 12; i++) {
    const a = arch(i, 2.5), b = arch(i + 1, 2.5);
    quad(face, b, a, [a[0], 15], [b[0], 15], rock, rock, stone, stone);
    quad(face + .15, a, arch(i, 3.2), arch(i + 1, 3.2), b, rim, stone, stone, rim);
  }
  panel(0, 15, face, 19.5, 1.1, stone, rim);
  panel(0, 16.1, face, 12, 3.4, rock, stone);
  panel(0, 19.5, face, 13, .7, stone, rim);
  const ring = (i, r) => [r * Math.cos(i * Math.PI / 8), 12.3 + r * Math.sin(i * Math.PI / 8)];
  for (let i = 0; i < 16; i++) {
    quad(face + .2, ring(i, 1.85), ring(i, 2.25), ring(i + 1, 2.25), ring(i + 1, 1.85), shade, rim, rim, shade);
  }
  // Bake the falloff into the 4.8 x 7.4 m light on the back wall. Its
  // edges meet the same dark stone even in a close view from the stair.
  const ember = new THREE.Color(0xe07c38), core = new THREE.Color(gold);
  for (let j = 0; j <= 12; j++) for (let i = 0; i <= 12; i++) {
    const x = i / 6 - 1, y = j / 12, k = points.length / 3;
    const heat = (1 - x * x) * Math.sin(y * Math.PI);
    points.push(2.4 * x, 7.4 * y, face - .45);
    tint.setHex(shade).lerp(ember, heat).lerp(core, heat ** 3).toArray(colors, colors.length);
    if (i && j) indices.push(k - 14, k - 13, k, k - 14, k, k - 1);
  }
  // The seam of the two closed leaves stays dark right through the glow.
  panel(0, 0, face - .3, .1, 7.4, shade, rock);
  panel(0, -.3, face + .6, 6.4, .78, shade, stone);
  const relief = new THREE.BufferGeometry();
  relief.setAttribute('position', new THREE.Float32BufferAttribute(points, 3));
  relief.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  relief.setIndex(indices);
  relief.computeBoundingSphere();
  const hall = new THREE.Mesh(relief, new THREE.MeshBasicMaterial({ vertexColors: true }));
  hall.name = 'Summit sanctuary';
  hall.position.y = court.y;
  group.add(hall);
  return { group, light(closest, lead, tick) {
    for (const flame of bowls) {
      const z = flame.position.z;
      flame.visible = closest < z + 5 || z === lead;
      flame.scale.y = z === lead ? 2.1 + .3 * Math.cos(tick / 8) : 1.24;
    }
  } };
}

export function withSummit(base) {
  // The view already fetches hero.glb. Take copies for the seated poses
  // before makeHero joins the skins of the playable model.
  return { ...base, files: [...base.files, 'hero'], foes: { ...base.foes, husk: 18, soldier: 4 },
    async build(kit, files, breathe) {
      const stage = await base.build(kit, files, breathe);
      const root = new THREE.Group(), home = stage.group, temple = new THREE.Group();
      const mountain = new THREE.Group();
      root.add(home, mountain);
      const evening = await hearthShot(root, home, files, seats, breathe);
      const village = kit.credits && warmVillage(kit.credits, stage.creditsHearth, stage.plainHearth, evening.group);
      const kingShot = crownView();
      mountain.visible = false;
      mountain.add(temple, new THREE.HemisphereLight(0xfff2ea, 0xb3a1b6, 1.75));
      const { roof, dissolve } = morning(mountain, files);
      headlands(temple);
      const camera = eyeFor(summit, [{ vista }]), normal = stage.camera;
      const { ground, floor, update, event, shot, reset, heroPose, dispose } = stage;
      const box = new THREE.BoxGeometry(), plain = plainTemple(box);
      temple.add(plain.group);
      const scenery = stoneStream(temple, plain.group, kit.disposeModel);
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
      const lightSquare = squareFires(temple);
      const company = camp(temple, files, seats);
      const teacher = resting(files.keeper, 'keeper', { kneel: true });
      const gate = threshold(temple);
      temple.add(nightSky());
      const path = glow(home, box, new THREE.MeshBasicMaterial({ color: 0xffcb56 }), -58, 2.95, -253, 4, .24, 1.4);
      const actors = duel(temple, files, teacher), bridge = crossing(temple, files);
      let supported = false, closest = Infinity;
      // The temple's own light makes another program of everything that comes along: Tavi, his kit, the crowd. Drawn first
      // on the step over the bridge they stopped the picture for a second and a half. So once the road to the bridge is
      // open they are readied under that light, a few a picture, behind play.
      let lit = null;
      function readyTemple() {
        const owner = kit.credits?.owner();
        if (lit || !owner?.live || !kit.credits.parallel() || !root.parent) return;
        const live = () => owner.live && kit.credits.owner() === owner && !mountain.visible;
        const nextPicture = () => new Promise(resolve => requestAnimationFrame(() => setTimeout(resolve, 0)));
        lit = ready(live, nextPicture).catch(error => console.warn('The temple was not readied:', error));
      }
      async function ready(live, nextPicture) {
        for (const _ of bridge.enlist()) { await nextPicture(); if (!live()) return; }
        const meshes = [];
        (function collect(o) {
          if (o === home || o === roof || o === evening.group) return;
          if (o.geometry && o.material) meshes.push(o);
          for (const child of o.children) if (child !== o.userData.shadowTwin) collect(child);
        })(root.parent);
        await kit.credits.warmUp(meshes, nextPicture, {
          // (over the bridge already: what is not ready yet is made as it is drawn, as before)
          get live() { return live(); }, batch: 3,
          scene() {
            const was = [mountain, home, temple, roof, evening.group].map(o => [o, o.visible]);
            mountain.visible = temple.visible = true;
            home.visible = roof.visible = evening.group.visible = false;
            return () => { for (const [o, on] of was) o.visible = on; };
          }
        });
      }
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
          plain.light(closest, lead, run.tick);
        }
        path.visible = run.tale?.phase === 'bridge';
        gate.draw(run);
      };
      return Object.assign(stage, {
        group: root,
        dispose() {
          village?.stop();
          showPlayer();
          evening.dispose();
          kingShot.reset();
          actors.reset();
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
          gate.reset();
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
            if (frame.live && run.tale?.phase === 'bridge') readyTemple();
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
          const plan = gifts.frame(run), next = pairFor(run, plan);
          // On the cut the temple becomes hidden before the next draw.
          if (pair?.gifts && !plan) actors.reset();
          if (!next) return releaseShot();
          // Do not carry the winning sword trail into the new picture.
          if (!pair) kit.effects.reset();
          pair = next;
          pair.crownAge = kingShot.age(run);
          if (run.stepName === 'dawn' && !plan) {
            const wide = dawn.frame(run.story.age ?? 0);
            dissolve(wide, rig.camera.aspect);
            frameMorning(rig, wide);
            return 'morning';
          } else framePair(pair, rig);
        }
      });
    }
  };
}
