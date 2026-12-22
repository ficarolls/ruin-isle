// The eye of the vigil. On the bridge it stands low behind the Keeper and looks along the way to the temple, the storm
// and the moon over it: the first picture. On the square it rises and looks down over the crowd.
import * as THREE from 'three';
import { smoothstep } from '../../../geometry.js';
import { POWERS } from '../../../arsenal.js';
import { BRAZIERS, BRIDGE, COURT, GUARDIAN, PILLARS, ground as land } from '../../../levels/vigil/land.js';

const scratch = new THREE.Vector3(), viewDir = new THREE.Vector3(), pillarDir = new THREE.Vector3();
const heroDir = new THREE.Vector3(), kingDir = new THREE.Vector3(), right = new THREE.Vector3(), up = new THREE.Vector3(), vertical = new THREE.Vector3(0, 1, 0);
const fit = (dir, forward, aspect) => {
  const depth = Math.max(.01, dir.dot(forward));
  return Math.max(Math.abs(dir.dot(up)) / depth, Math.abs(dir.dot(right)) / (depth * aspect));
};
const RAD = Math.PI / 180;
// The temple stands beyond the court's north edge: its face, wings and towers. The eye never goes inside it.
const inTemple = (x, y, z) => z < COURT.north - .3 && Math.abs(x) < 24 && y < COURT.y + 34;
const frame = { wide: 0, foe: null, aim: null };
const caughtPose = {}, finishShotPose = {};
// A conservative sphere around the kneeling and bowing stone rig, including the mantle.
const finishBounds = new THREE.Sphere(new THREE.Vector3(GUARDIAN.x, GUARDIAN.y + 4.5, GUARDIAN.z), 8.2);
const fightFoe = run => run.enemies.find(e => e.type === (run.stepName === 'colossus' ? 'colossus' : 'shadow')) ?? null;
const BRIDGE_VIEW = { pitch: 3 * RAD, length: 8.2, lens: 46, portrait: { length: 8.6, lens: 64, pitch: -4 * RAD } };
const SQUARE_VIEW = { pitch: 24 * RAD, length: 8.4, lens: 50, portrait: { length: 14, lens: 70, pitch: 24 * RAD } };
// How far along the bridge the hero is: 1 on the bridge, 0 once on the square.
const onBridge = run => run.stepName === 'bridge' ? smoothstep(BRIDGE.foot - 2, BRIDGE.foot + 10, run.hero.z) : 0;

// It starts as on the bridge, where the prologue begins: the rig reads these before it first asks frame().
export const camera = {
  ...BRIDGE_VIEW, portrait: { ...BRIDGE_VIEW.portrait },
  frame(run) {
    const k = onBridge(run);
    this.pitch = SQUARE_VIEW.pitch + (BRIDGE_VIEW.pitch - SQUARE_VIEW.pitch) * k;
    this.length = SQUARE_VIEW.length + (BRIDGE_VIEW.length - SQUARE_VIEW.length) * k;
    this.lens = SQUARE_VIEW.lens + (BRIDGE_VIEW.lens - SQUARE_VIEW.lens) * k;
    this.portrait.length = SQUARE_VIEW.portrait.length + (BRIDGE_VIEW.portrait.length - SQUARE_VIEW.portrait.length) * k;
    this.portrait.lens = SQUARE_VIEW.portrait.lens + (BRIDGE_VIEW.portrait.lens - SQUARE_VIEW.portrait.lens) * k;
    this.portrait.pitch = SQUARE_VIEW.portrait.pitch + (BRIDGE_VIEW.portrait.pitch - SQUARE_VIEW.portrait.pitch) * k;
    // Over the crowd the eye stands back and looks down a little, so the whole ring round the hero shows.
    frame.wide = run.stepName === 'horde' ? 1 : 0;
    const type = run.stepName === 'colossus' ? 'colossus' : run.stepName === 'king' ? 'shadow' : null;
    frame.foe = type ? fightFoe(run) : null;
    frame.aimRate = type === 'colossus' ? 8 : 3.5;
    frame.aimOnly = !!frame.foe;
    const hero = run.hero, foe = frame.foe;
    frame.aim = foe ? Math.atan2(foe.x - hero.x, foe.z - hero.z)
      : hero.z < COURT.north + 3 ? Math.PI : null;
    frame.pan = frame.lossView = 0;
    if (type === 'shadow' && foe) {
      this.lens = 66;
      this.portrait.lens = 102;
      this.portrait.length = 12;
      const dying = run.story.powers ? POWERS.findLastIndex(name => !run.story.powers[name]) : -1;
      const age = run.tick - (run.story.lossAt ?? -1000) - (dying === 0 ? run.tuning.king.catch : 0);
      if (dying >= 0 && age >= 0 && age < 120) frame.lossView = smoothstep(0, 25, age) * (1 - smoothstep(87, 120, age));
      this.lens += frame.lossView * 16;
      this.portrait.lens += frame.lossView * 28;
      if (dying >= 0 && age >= 0 && age < 120) {
        frame.pan = frame.lossView;
        frame.beacon = PILLARS[dying];
        frame.beaconLife = run.story.pillars[dying];
      }
    }
    return frame;
  },
  follow(run, yaw, at, to, portrait, lens, hero, blend) {
    const fx = Math.sin(yaw), fz = Math.cos(yaw);
    if (blend.king > .001) {
      const back = portrait ? 9 : 6.3;
      scratch.set(hero.x - fx * back, hero.y + 2.5, hero.z - fz * back);
      at.lerp(scratch, blend.king);
      scratch.set(hero.x + fx * 5, hero.y + 2.4 + frame.lossView * (portrait ? 5 : 2), hero.z + fz * 5);
      to.lerp(scratch, blend.king);
      lens += ((portrait ? 104 + frame.lossView * 28 : 72 + frame.lossView * 16) - lens) * blend.king;
    }
    if (blend.guardian > .001) {
      const gap = Math.hypot(GUARDIAN.x - hero.x, GUARDIAN.z - hero.z);
      const near = 1 - smoothstep(4, 18, gap);
      const ending = frame.foe?.state === 'finish' || frame.foe?.state === 'kneel';
      const back = ending ? 5.7 + near * .6 : 5.7 + near * (portrait ? 2.5 : 1.5);
      const height = .74 + near * .25, tilt = ending ? .25 + near * .28 : .18 + near * (portrait ? .15 : .20);
      const side = -(portrait ? 1.05 : 2.1) * (1 - near * .65);
      scratch.set(hero.x - fx * back + fz * side, hero.y + height, hero.z - fz * back - fx * side);
      at.lerp(scratch, blend.guardian);
      scratch.set(hero.x + fx * 5 + fz * side * .29, hero.y + height + Math.tan(tilt) * (back + 5), hero.z + fz * 5 - fx * side * .29);
      to.lerp(scratch, blend.guardian);
      lens += ((portrait ? 60 : 44) + near * (ending ? (portrait ? 35 : 32) : (portrait ? 21 : 16)) - lens) * blend.guardian;
    }
    return lens;
  },
  look(run, at, to, portrait, lens, aspect) {
    if (frame.pan > 0) {
      // Aim at the falling head of the light with a picture-only tilt. Keep the walking yaw
      // and the position of the eye unchanged, including while a blow has been reserved.
      const beacon = frame.beacon;
      viewDir.copy(to).sub(at);
      const distance = viewDir.length();
      viewDir.normalize();
      pillarDir.set(beacon.x, beacon.y + 2.6 + 460 * frame.beaconLife ** 1.5, beacon.z).sub(at).normalize();
      heroDir.set(run.hero.x, run.hero.y + 1, run.hero.z).sub(at).normalize();
      const king = frame.foe;
      kingDir.set(king.x, land.height(king.x, king.z) + 2.7, king.z).sub(at).normalize();
      scratch.copy(heroDir).add(kingDir).normalize().add(pillarDir).normalize();
      viewDir.lerp(scratch, frame.pan).normalize();
      to.copy(at).addScaledVector(viewDir, distance);
      right.crossVectors(viewDir, vertical).normalize();
      up.crossVectors(right, viewDir).normalize();
      const half = Math.max(fit(heroDir, viewDir, aspect), fit(kingDir, viewDir, aspect), fit(pillarDir, viewDir, aspect));
      const wide = Math.min(158, 2 * Math.atan(half * 1.08) / RAD);
      lens = Math.max(lens, lens + (wide - lens) * frame.pan);
    }
    return lens;
  },
  followTarget(run, hero, blend) {
    blend.guardian = run.stepName === 'colossus' ? 1 : 0;
    blend.king = run.stepName === 'king' && frame.foe ? (1 - smoothstep(12, 22, Math.hypot(frame.foe.x - hero.x, frame.foe.z - hero.z))) * (1 - smoothstep(COURT.south + 2, COURT.south + 8, hero.z)) : 0;
  },
  // The eye stays inside the balustrade: beyond it there is only the drop to the clouds.
  room(x, z, dx, dz, far) {
    for (let s = .3; s < far; s += .3) if (land.walk(x + dx * s, z + dz * s) > 0) return s;
    return far;
  },
  clip(pivot, direction, length) {
    for (let s = .15; s < length + .15; s += .15) {
      const at = Math.min(s, length), px = pivot.x + direction.x * at, pz = pivot.z + direction.z * at, py = pivot.y + direction.y * at;
      // Against the temple the eye stops short of the stone, however close that is: frame() turns it away from there.
      if (inTemple(px, py, pz)) return Math.max(.3, at - .45);
      if (py < land.height(px, pz) + .4) return Math.max(2.4, at - .45);
    }
    return length;
  }
};

export { finishPose } from './scene.js';
import { closeCatch, finishPose, setHammerOffset } from './scene.js';

export function heroPose(run, hero, mix = 0, rig) {
  setHammerOffset(run, rig?.hammerImpactOffset);
  const finishing = finishPose(run, hero, mix);
  if (finishing) return finishing;
  const king = run.enemies.find(e => e.type === 'shadow' && e.state === 'catch');
  if (!king || run.stepName !== 'king') return null;
  const dx = king.x - hero.x, dz = king.z - hero.z, d = Math.hypot(dx, dz) || 1;
  const t = king.stateTick + mix;
  const recoil = .52 * smoothstep(18, 34, t) * (1 - smoothstep(52, 70, t));
  const near = closeCatch(run, king);
  caughtPose.x = hero.x - dx / d * recoil;
  caughtPose.z = hero.z - dz / d * recoil;
  caughtPose.yaw = Math.atan2(dx, dz);
  caughtPose.clip = 'Smash';
  caughtPose.moment = .10 + .13 * smoothstep(43, 65, t);
  caughtPose.weapon = t < (near ? 46 : 12) ? 'hammer' : null;
  caughtPose.weaponScale = near ? 1 - smoothstep(38, 46, t) : 1;
  caughtPose.weaponCooling = near ? smoothstep(12, 35, t) : 0;
  return caughtPose;
}

const cuts = new WeakMap();
function allowCut(run, key, want) {
  let last = cuts.get(run);
  if (last && run.tick < last.tick) last = null;
  if (!want) return 0;
  if (last?.key === key) return want;
  if (last && run.tick - last.tick < 900 && !['entrance', 'catch', 'last'].includes(key)) return 0;
  cuts.set(run, { key, tick: run.tick });
  return want;
}

// Angular clearance of the hammer from the court fires, including the bowls' width.
function fireClearance(x, z, hx, hz) {
  const dx = hx - x, dz = hz - z, distance = Math.hypot(dx, dz);
  let clearance = Infinity;
  for (const b of BRAZIERS) {
    const bx = b.x - x, bz = b.z - z, depth = bx * dx + bz * dz;
    if (depth <= 0) continue;
    const gap = Math.abs(bx * dz - bz * dx) / distance;
    clearance = Math.min(clearance, (gap - b.r) / Math.hypot(bx, bz));
  }
  return clearance;
}

export function vigilShot(run, rig, hero, real, calm) {
  const shot = rig.shot, portrait = rig.camera.aspect < 1;
  const foe = run.stepName === 'colossus' || run.stepName === 'king' ? fightFoe(run) : null;
  let want = 0, key;
  if (foe?.type === 'colossus') {
    if (foe.state === 'wake' && foe.stateTick >= 168 && !shot.braced) { shot.braced = true; rig.shake?.(.85); }
    if (foe.state === 'wake' && foe.stateTick < 168) shot.braced = false;
    if (foe.state === 'finish') {
      const t = foe.stateTick, pose = finishPose(run, hero, 0, finishShotPose);
      const fx = Math.sin(pose.yaw), fz = Math.cos(pose.yaw);
      const side = ((run.story.guardian.from ?? hero).z < GUARDIAN.z ? 1 : -1) * (portrait ? 10.5 : 8.5);
      shot.at.set(pose.x - fx * 3.5 - fz * side, pose.y + 1.45, pose.z - fz * 3.5 + fx * side);
      // If the leap comes in from an unusual angle, keep the eye on the square side of the stone.
      if (finishBounds.containsPoint(shot.at)) {
        const { center, radius } = finishBounds;
        shot.at.x = center.x - Math.sqrt(radius ** 2 - (shot.at.y - center.y) ** 2 - (shot.at.z - center.z) ** 2) - .2;
      }
      const brow = pose.brow;
      shot.to.set((pose.x + brow.x) * .5, (pose.y + 1.25 + brow.y) * .5, (pose.z + brow.z) * .5);
      shot.lens = (portrait ? 55 : 42) + (portrait ? 22 : 12) * (1 - smoothstep(30, 48, t));
      want = smoothstep(12, 32, t) * (1 - smoothstep(62, 92, t));
      key = 'finish';
    }
  } else if (foe?.type === 'shadow') {
    const t = foe.stateTick, y = land.height(foe.x, foe.z);
    const dx = hero.x - foe.x, dz = hero.z - foe.z, gap = Math.hypot(dx, dz) || 1;
    const fx = dx / gap, fz = dz / gap;
    if (foe.state === 'wake' && run.story.wakeAt !== null) {
      shot.at.set(foe.x + 3.2, y + 1.55, foe.z + 11);
      shot.to.set(foe.x, y + 4.0, foe.z);
      shot.lens = portrait ? 76 : 57;
      want = smoothstep(0, 18, t) * (1 - smoothstep(foe.stateTicks * .7, foe.stateTicks, t));
      key = 'entrance';
    } else if (foe.state === 'catch' || foe.state === 'tell' && foe.move === 'last') {
      const catching = foe.state === 'catch';
      if (catching && gap > 14) { shot.on = 0; return; }
      const focusGap = gap;
      let side = fx > 0 ? 1 : -1, along = 3;
      const back = Math.max(portrait ? 12 : 8, Math.min(22, focusGap * (portrait ? 1.5 : .85)));
      const mx = foe.x + fx * focusGap * .5, mz = foe.z + fz * focusGap * .5;
      const bottom = Math.min(y, hero.y), top = Math.max(y + 5.7, hero.y + 2.1);
      if (catching) {
        // The raised hammer is behind the Keeper at close range, or in the King's right hand from afar.
        const near = closeCatch(run, foe), reach = near ? gap + 1.1 : 2.1, hand = near ? 0 : .9;
        const hx = foe.x + fx * reach - fz * hand, hz = foe.z + fz * reach + fx * hand;
        const clearance = (s, a) => fireClearance(mx + fx * a - fz * s * back,
          Math.max(COURT.north + .8, mz + fz * a + fx * s * back), hx, hz);
        let best = clearance(side, along);
        if (best < .12) {
          const preferred = side;
          for (const a of [3, 5, 1]) for (const s of [preferred, -preferred]) {
            const gap = clearance(s, a);
            if (gap > best) { best = gap; along = a; side = s; }
          }
        }
      }
      shot.at.set(mx + fx * along - fz * side * back, (bottom + top) * .5 - .9, Math.max(COURT.north + .8, mz + fz * along + fx * side * back));
      shot.to.set(mx, (bottom + top) * .5, mz);
      shot.lens = portrait ? 78 : 57;
      want = smoothstep(0, catching ? 12 : 16, t) * (1 - smoothstep(catching ? 57 : foe.stateTicks - 12, foe.stateTicks, t));
      key = catching ? 'catch' : 'last';
    }
  }
  shot.on = allowCut(run, key, want);
  shot.free = true;
}
