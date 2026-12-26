// Follows the hero from behind. Your hand wins over its own swing; walls and ground push it in, it eases back out.
import * as THREE from 'three';
import { clamp, smoothstep } from './geometry.js';

const smooth = (value, goal, rate, dt) => value + (goal - value) * (1 - Math.exp(-rate * dt));
const wrap = a => Math.atan2(Math.sin(a), Math.cos(a));
const RAD = Math.PI / 180;
// The numbers below are for the apprentice, 1.65 m tall; a taller hero scales the height the eye looks at.
const HERO = 1.65, EYE = 1.35;

export function createCamera() {
  const camera = new THREE.PerspectiveCamera(48, 1, .1, 1400);
  const pivot = new THREE.Vector3(), look = new THREE.Vector3(), offset = new THREE.Vector3(), shake = new THREE.Vector3();
  let yaw = 0, pitch = 20 * RAD, hand = 0, length = 7.5, free = 7.5, spread = 0, trauma = 0, clock = 0, push = 0, foe = 0, squeeze = 0, vista = 0, fast = 0;
  const shot = { on: 0, at: new THREE.Vector3(), to: new THREE.Vector3(), lens: 48, free: false };
  // A held shot (the lab's close look at a face) wins over every place's own shots until it is let go.
  const hold = { on: false, at: new THREE.Vector3(), to: new THREE.Vector3(), lens: 24 };
  const heroAt = new THREE.Vector3(), blend = { king: 0, guardian: 0 }, target = { king: 0, guardian: 0 };
  let rest = 0, untouched = 0, keepSpeed = 0, keeping = false, covered = 0, coverSwing = false, manualCover = false;
  let portrait = false, place, ground, foot = 0, tall = 1;
  // A stage may tilt a tall screen differently (portrait.pitch): there the floor would otherwise fill half the picture.
  const base = () => portrait && place.portrait.pitch !== undefined ? place.portrait.pitch : place.pitch;
  let settling = 0;
  const last = { on: false, warp: null };
  /**
   * The eye's place for a hero put somewhere else at once: the yaw it had, if from there the eye has room at its usual
   * distance (no wall to climb over him) and the foe stands neither before him, nor within 3.2 m of the eye, nor more than
   * 40 degrees outside the frame; else the nearest such yaw (else the one with the most room). Every eased value then stands at its goal.
   */
  function settle(run, x, y, z, boss) {
    pivot.set(x, y + EYE * tall, z);
    foot = y;
    hand = keepSpeed = covered = squeeze = 0; keeping = coverSwing = false;
    // How far behind him the eye stands: the place's own duel eye (place.reach), else the rig's usual distance.
    const duel = place.reach?.(run, portrait);
    const back = duel ?? ((portrait ? place.portrait.length : place.length) + (boss ? 1.5 : 0)) * Math.cos(base() - (boss ? 9 * RAD : 0));
    const half = Math.atan(Math.tan(camera.fov * RAD / 2) * camera.aspect);
    let best = yaw, most = -Infinity;
    for (let i = 0; i <= 24; i++) for (const s of i ? [1, -1] : [1]) {
      const c = wrap(yaw + s * i * 7.5 * RAD), dx = -Math.sin(c), dz = -Math.cos(c);
      const room = place.room(x, z, dx, dz, back + .5, run), ex = x + dx * back, ez = z + dz * back;
      let ok = room >= back + .45;
      if (boss) {
        const sx = x - ex, sz = z - ez, k = clamp(((boss.x - ex) * sx + (boss.z - ez) * sz) / (sx * sx + sz * sz), 0, 1);
        if (Math.abs(wrap(Math.atan2(boss.x - ex, boss.z - ez) - c)) > half + 40 * RAD) ok = false;
        // (His body is wider than the rules' circle: a metre and a half clear of the line.)
        if (Math.hypot(boss.x - ex - sx * k, boss.z - ez - sz * k) < Math.max(1, boss.radius ?? 0) + .5) ok = false;
        // Nor so near the eye that his arm fills the foreground.
        if (Math.hypot(boss.x - ex, boss.z - ez) < 3.2) ok = false;
      }
      if (ok) { yaw = c; settling = 6; return; }
      if (room > most) { most = room; best = c; }
    }
    yaw = best;
    settling = 6;
  }
  return {
    camera, shot, hold,
    /** Direction the picture looks at on the ground: forward is (sin, cos) of it. */
    get yaw() { return yaw; },
    get pitch() { return pitch; },
    get coverSwing() { return coverSwing; },
    /** The limits of a stage, and the floor under a point of it (null over a hole). */
    place(camera, floor) { place = camera; ground = floor; },
    /** The hero's height in metres: the eye follows his chest, wherever that is. */
    body(height) { tall = height / HERO; },
    resize(w, h) {
      camera.aspect = w / h;
      portrait = w < h;
      camera.updateProjectionMatrix();
    },
    reset(hero) {
      yaw = Math.atan2(hero.fx, hero.fz);
      pitch = base();
      hand = 0;
      foot = hero.y;
      pivot.set(hero.x, hero.y + EYE * tall, hero.z);
      spread = foe = squeeze = vista = 0;
      untouched = keepSpeed = covered = 0; keeping = coverSwing = manualCover = false; rest = 0;
      // A new run starts at the usual distance, not at the last one's view from a height.
      length = free = portrait ? place.portrait.length : place.length;
      blend.king = blend.guardian = 0;
      blend.guardianPull = blend.downTick = undefined;
      shot.on = 0;
      shot.free = false;
      last.on = false;
    },
    turn(dx, dy) {
      if (!dx && !dy) return;
      yaw = wrap(yaw - dx);
      pitch = clamp(pitch + dy, -6 * RAD, 62 * RAD);
      hand = 2;
      // A stage that keeps the hand's view (place.still) holds it until that much plain running has passed.
      rest = place?.still?.hold ?? 0;
      untouched = 0; keepSpeed = 0; keeping = false;
      covered = 0; coverSwing = false; manualCover = true;
    },
    /** A scene that hides the play's eye sets the yaw it gives back with: the eye stands there at once (as settle). */
    settleTo(to) {
      yaw = wrap(to); pitch = base();
      hand = keepSpeed = covered = squeeze = 0; keeping = coverSwing = manualCover = false;
      settling = 6;
    },
    shake(amount) { trauma = Math.min(1, trauma + amount); },
    kick(amount) { push = Math.max(push, amount); },
    update(run, x, y, z, dt, calm) {
      const h = run.hero, { wide, foe: boss, vista: far = 0, aim = null, aimRate = 2.5, aimOnly = false } = place.frame(run, calm);
      // Put somewhere else at once by the rules (h.warp: the tick a film gave the pair back): the eye takes its place
      // there at once. Told, not guessed from a distance: a long picture in a roll goes as far.
      if (last.on && (h.warp ?? null) !== last.warp) settle(run, x, y, z, boss);
      Object.assign(last, { on: true, warp: h.warp ?? null });
      // Settling, every eased value stands at its goal: the eye is still within 6 pictures.
      const ease = settling > 0 ? (value, goal) => goal : smooth;
      if (settling > 0) settling--;
      clock += dt;
      hand = Math.max(0, hand - dt);
      // place.still: the eye never turns by itself. What the hand set (yaw and pitch) stays while he fights or stands;
      // only plain running wears it off, and then the eye swings slowly behind his run.
      const still = place.still, pace0 = Math.hypot(h.vx, h.vz);
      if (still) {
        untouched += dt;
        // In a duel (place.keep names the foe) the eye follows him slowly when he leaves the middle 60 % of the picture
        // and the hand has rested 1.5 s: at most 60° a second, easing in and out, until he is back inside. The hand wins
        // at once; the pitch is never pulled.
        const kept = place.keep?.(run);
        // Turn the follow eye under the guardian's wake shot so it is ready when the shot lets go.
        const canKeep = kept && (!(shot.on > 0) || kept.type === 'colossus' && kept.state === 'wake');
        let want = 0;
        const guard = canKeep && place.cover && kept.type === 'colossus' && kept.state !== 'wake';
        const watchCover = place.coverActive?.(run) && !(shot.on > 0);
        if (watchCover) {
          const hiding = place.cover(run, camera.position);
          covered = hiding ? covered + dt : 0;
          if (!hiding && untouched >= .5) manualCover = false;
          if (covered > .25 && untouched >= .5 && !manualCover) coverSwing = true;
          if (guard || coverSwing) {
            const delta = wrap(place.coverYaw(run, yaw) - yaw);
            const clear = !hiding && (!guard || Math.abs(delta) < 3 * RAD);
            if (coverSwing && clear && Math.abs(keepSpeed) < 60 * RAD) coverSwing = false;
            if (coverSwing && !clear) want = clamp(delta * 10, -150 * RAD, 150 * RAD);
            else if (guard && untouched >= 1.5 && !manualCover) want = clamp(delta * 3, -60 * RAD, 60 * RAD);
          }
        } else {
          covered = 0; coverSwing = false;
        }
        if (!guard && !coverSwing && !(watchCover && manualCover) && canKeep && untouched >= 1.5) {
          // Measured from where the follow eye stands (behind him along the yaw), not from a short shot's eye.
          const half = Math.atan(Math.tan(camera.fov * RAD / 2) * camera.aspect), back = length * Math.cos(pitch);
          const ex = pivot.x - Math.sin(yaw) * back, ez = pivot.z - Math.cos(yaw) * back;
          const side = wrap(Math.atan2(kept.x - ex, kept.z - ez) - yaw);
          if (Math.abs(side) > half * .6) keeping = true;
          else if (Math.abs(side) < half * .45) keeping = false;
          if (keeping) want = Math.sign(side) * 60 * RAD;
        } else keeping = false;
        keepSpeed = canKeep || coverSwing ? ease(keepSpeed, want, coverSwing ? 18 : 5, dt) : 0;
        if (!coverSwing) keepSpeed = clamp(keepSpeed, -60 * RAD, 60 * RAD);
        yaw = wrap(yaw + keepSpeed * dt);
        if (rest > 0 && h.state === 'move' && pace0 > 1 && !place.fighting?.(run)) rest = Math.max(0, rest - dt);
        if (rest > 0) hand = Math.max(hand, .01);
      }
      spread = ease(spread, wide ? 1 : 0, 1.6, dt);
      // A high place with a view: the eye stands back, a little higher, with a wider lens.
      vista = ease(vista, far ? 1 : 0, 1.1, dt);
      foe = ease(foe, boss ? 1 : 0, 1.4, dt);
      pivot.x = ease(pivot.x, x + h.vx * .10, 11, dt);
      pivot.z = ease(pivot.z, z + h.vz * .10, 11, dt);
      // The land leads the eye: of a jump it takes a small part, down a hole it goes with him, but not under the stage's water.
      foot = h.state === 'fallen' || h.state === 'held' ? Math.max(y, place.surface ?? -Infinity) : Math.min(y, ground(x, z) ?? foot);
      pivot.y = ease(pivot.y, foot + (y - foot) * .2 + EYE * tall + spread * .1, 7, dt);
      if (!hand) {
        // Swings behind your run, most when you run across the picture, not at all when you run at it.
        const pace = Math.hypot(h.vx, h.vz);
        if (pace > 1 && h.state === 'move' && !(still && place.fighting?.(run))) {
          const side = wrap(Math.atan2(h.vx, h.vz) - yaw);
          yaw = wrap(yaw + Math.sin(side) * (Math.abs(side) > 2.5 ? .15 : 1) * dt * (wide ? .55 : .95) * Math.min(1, pace / 5.5));
        }
        // A stage can name the way to look where its own shapes would close the picture in.
        if (aim !== null && !still) yaw = wrap(yaw + wrap(aim - yaw) * (1 - Math.exp(-aimRate * dt)));
        if (!aimOnly && !still && boss && (boss.state !== 'wake' || boss.type === 'shadow')) {
          // Keeps a large foe in the picture, slowly, so that your own steps still lead.
          const side = wrap(Math.atan2(boss.x - x, boss.z - z) - yaw), off = Math.max(0, Math.abs(side) - .30);
          yaw = wrap(yaw + Math.sign(side) * Math.min(off, 1.2) * dt * 1.7);
        }
        pitch = ease(pitch, base() + (spread * 13 - foe * 9 + vista * 6) * RAD, .9, dt);
      }
      // A stage may open the lens and draw the eye back a little at the full run (place.sprint); never with reduced motion.
      fast = ease(fast, place.sprint && !calm && h.state === 'move' && !h.air ? h.haste : 0, 3, dt);
      const want = (portrait ? place.portrait.length : place.length) + spread * 2.1 + foe * 1.5 + vista * (portrait ? 9 : 7) + fast * (place.sprint?.back ?? 0);
      length = ease(length, want, 2, dt);
      // With a wall at your back the camera climbs and looks down instead of creeping into your hood.
      const back = place.room(pivot.x, pivot.z, -Math.sin(yaw), -Math.cos(yaw), length + .4, run) - .45;
      // place.still: only a real wall lifts it (more than .3 m short), never the free room's own margin, so a low hand stays low.
      const climb = back < length * Math.cos(pitch) - (still ? .3 : 0) ? Math.acos(clamp(back / length, .60, 1)) : pitch;
      if (back < length * .75 && !hand && wide && !still) {
        // Still tight: swing to the side where there is more room.
        const left = place.room(pivot.x, pivot.z, -Math.sin(yaw + .5), -Math.cos(yaw + .5), length + .4, run);
        const right = place.room(pivot.x, pivot.z, -Math.sin(yaw - .5), -Math.cos(yaw - .5), length + .4, run);
        yaw = wrap(yaw + Math.sign(left - right) * (1 - back / (length * .75)) * 2.2 * dt);
      }
      squeeze = ease(squeeze, Math.max(0, climb - pitch), 5, dt);
      const high = pitch + squeeze;
      const cp = Math.cos(high), dx = -Math.sin(yaw) * cp, dy = Math.sin(high), dz = -Math.cos(yaw) * cp;
      offset.set(dx, dy, dz);
      const limit = place.clip(pivot, offset, length, run);
      free = limit < free ? ease(free, limit, 24, dt) : ease(free, limit, 3, dt);
      if (free > limit + .25) free = limit + .25;
      trauma = Math.max(0, trauma - dt * 1.9);
      push = Math.max(0, push - dt * 5);
      const k = calm ? 0 : trauma * trauma;
      shake.set(Math.sin(clock * 51) * .17 + Math.sin(clock * 87) * .08, Math.sin(clock * 63) * .16, Math.sin(clock * 71) * .12).multiplyScalar(k);
      offset.set(dx, dy, dz).multiplyScalar(free - (calm ? 0 : push * .5));
      camera.position.copy(pivot).add(offset);
      // The hero stands a little below the middle so that the land ahead has the picture.
      look.copy(pivot);
      look.y += (.25 + .45 * (1 - spread)) * tall + foe * .75 + vista * 1.6;
      let lens = (portrait ? place.portrait.lens : place.lens) + vista * 10 + fast * (place.sprint?.lens ?? 0);
      if (place.follow) {
        heroAt.set(x, y, z);
        place.followTarget?.(run, heroAt, target);
        blend.king = ease(blend.king, target.king, 6, dt);
        blend.guardian = ease(blend.guardian, target.guardian, 6, dt);
        lens = place.follow(run, yaw, camera.position, look, portrait, lens, heroAt, blend, camera.aspect, dt);
        // The stage's target is still subject to walls, floor and the parapet.
        offset.subVectors(camera.position, pivot);
        const distance = offset.length(), horizontal = Math.hypot(offset.x, offset.z);
        if (distance > 0 && horizontal > 0) {
          const room = place.room(pivot.x, pivot.z, offset.x / horizontal, offset.z / horizontal, horizontal + .45, run);
          offset.divideScalar(distance);
          const allowed = Math.min(distance, Math.max(.15, (room - .35) * distance / horizontal));
          camera.position.copy(pivot).addScaledVector(offset, place.clip(pivot, offset, allowed, run));
          // When pushed close to an edge, aim nearer to the Keeper so he stays within the lens.
          if (allowed < distance * .65) {
            // The rail may leave only centimetres behind the hero. Lift the eye within the same room.
            camera.position.y += Math.min(4, (distance - allowed) * .6);
            look.lerp(pivot, .7 * (1 - allowed / distance));
          }
        }
      }
      if (place.look) lens = place.look(run, camera.position, look, portrait, lens, camera.aspect);
      if (hold.on) {
        shot.on = 1; shot.free = true; shot.lens = hold.lens;
        shot.at.copy(hold.at); shot.to.copy(hold.to);
        hold.was = true;
      } else if (hold.was) { shot.on = 0; shot.free = false; hold.was = false; }
      if (shot.on > 0) {
        const s = smoothstep(0, 1, shot.on);
        camera.position.lerp(shot.at, s);
        look.lerp(shot.to, s);
        lens += (shot.lens - lens) * s;
        if (!shot.free) {
          offset.subVectors(camera.position, pivot);
          const distance = offset.length();
          if (distance > 0) {
            offset.divideScalar(distance);
            camera.position.copy(pivot).addScaledVector(offset, place.clip(pivot, offset, distance, run));
          }
        }
      } else shot.free = false;
      if (place.finishLook) lens = place.finishLook(run, camera.position, look, portrait, lens, camera.aspect, shot.on);
      camera.position.add(shake);
      if (Math.abs(camera.fov - lens) > .01) { camera.fov = lens; camera.updateProjectionMatrix(); }
      camera.lookAt(look);
      camera.updateMatrixWorld();
    }
  };
}
