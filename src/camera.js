// Follows the hero from behind. Your hand wins over its own swing; walls and ground push it in, it eases back out.
import * as THREE from 'three';
import { clamp, smoothstep } from './geometry.js';

const smooth = (value, goal, rate, dt) => value + (goal - value) * (1 - Math.exp(-rate * dt));
const wrap = a => Math.atan2(Math.sin(a), Math.cos(a));
const RAD = Math.PI / 180;
// The numbers below are for the apprentice, 1.65 m tall; a taller hero scales the height the eye looks at.
const HERO = 1.65, EYE = 1.35;
// A great foe (Old Antler, the Listener): tall GREAT m or more. Within NEAR m of his body it is a duel: the hero between
// the eye and the foe. The eye drifts round to the line from the foe's middle through the hero, outward (DRIFT degrees a
// second, FAST when the foe is off to the side or behind it), some 7 m behind the hero and 4 m up (NEAR_PITCH degrees
// more, BACK m), looking at a point between the hero and the foe's head; the player's own turn holds it for .8 s
// (`hand` under HAND). Only with the hero under his body (UNDER m) is what of it stands before the eye seen through.
const GREAT = 6, NEAR = 12, NEAR_PITCH = 13, BACK = { wide: -.6, tall: -1.5 }, WIDER = { wide: 2, tall: 6 }, UNDER = 2;
// Under his body (a long foe's belly over the hero): the eye goes out low, under the belly, between the legs: LOW degrees
// over the level instead of the duel's height, a little nearer (LOW_BACK m).
const LOW = 3, LOW_BACK = { wide: -1.4, tall: -2.4 };
const DRIFT = 40, FAST = 120, HAND = 1.2;
// How low in the picture the hero's feet may stand in such a duel: this share of the way from its middle to its foot.
const FEET = .9;

export function createCamera() {
  const camera = new THREE.PerspectiveCamera(48, 1, .1, 1400);
  const aheadAt = new THREE.Vector3(), lastTurn = { saves: 0, has: false, pos: new THREE.Vector3(), went: new THREE.Vector3(), q: new THREE.Quaternion(), full: new THREE.Quaternion(), limited: new THREE.Quaternion(), chest: new THREE.Vector3(), ok: false }, pivot = new THREE.Vector3(), look = new THREE.Vector3(), offset = new THREE.Vector3(), shake = new THREE.Vector3(), freeAt = new THREE.Vector3(), seen = {};
  let handTick = false, steepCap = 80 * RAD, tightSide = 0, aside = 0, asideOn = false, asideFor = 0, yaw = 0, pitch = 20 * RAD, hand = 0, length = 7.5, free = 7.5, spread = 0, trauma = 0, chaseRaise = 0, chaseWider = 0, chaseBack = 0, clock = 0, push = 0, foe = 0, squeeze = 0, vista = 0, fast = 0;
  // glide: an open cloak, the eye comes in close and a little above; aloft: the hero far over his floor, the eye goes
  // with him; rise: a wall behind a flier lifts the eye over him; roll: the eye leans with his turn; turnAt: his last way.
  let glide = 0, aloft = 0, rise = 0, risen = false, roll = 0, turnAt = null, rush = 0, lift = 0;
  // near: the hero within NEAR m of a great foe's body (tall GREAT m or more): the eye goes up and back until the foe's
  // feet, the hero and the ground before him are in the picture; what of the foe stands between is drawn faded.
  let near = 0, close = false, under = 0, see = 0;
  // shell: a place's duel room (place.duelShell): metres farther back and degrees higher on the duel line, eased in.
  let shellBack = 0, shellUp = 0, shellDrift = 1, shellCap = 0, shellLead = 0, duelRate = 0;
  const shot = { on: 0, at: new THREE.Vector3(), to: new THREE.Vector3(), lens: 48, free: false };
  // A glance: the eye turns and widens to show a place for a moment (the isle's first look at its mountain), through
  // the shot, so the walk keeps its own yaw: the player's keys mean what they meant. It eases in, holds, eases out.
  let glance = null;
  // A held shot (the lab's close look at a face) wins over every place's own shots until it is let go.
  const hold = { on: false, at: new THREE.Vector3(), to: new THREE.Vector3(), lens: 24 };
  const heroAt = new THREE.Vector3(), blend = { king: 0, guardian: 0 }, target = { king: 0, guardian: 0 };
  let rest = 0, untouched = 0, keepSpeed = 0, keeping = false, turns = 0, alongWay = false, covered = 0, coverSwing = false, manualCover = false;
  let portrait = false, place, ground, foot = 0, tall = 1, pitHigh = 0, pitAside = 0, pitPitch = 0;
  // A stage may tilt a tall screen differently (portrait.pitch): there the floor would otherwise fill half the picture.
  const base = () => portrait && place.portrait.pitch !== undefined ? place.portrait.pitch : place.pitch;
  let settling = 0, frame = 0;
  const last = { on: false, warp: null };
  /**
   * The eye's place for a hero put somewhere else at once: the yaw it had, if from there the eye has room at its usual
   * distance (no wall to climb over him) and the foe stands neither before him, nor within 3.2 m of the eye, nor more than
   * 40 degrees outside the frame; else the nearest such yaw (else the one with the most room). Every eased value then stands at its goal.
   */
  function settle(run, x, y, z, boss) {
    pivot.set(x, y + EYE * tall, z);
    foot = y;
    hand = keepSpeed = covered = squeeze = tightSide = aside = asideFor = 0; asideOn = keeping = coverSwing = lastTurn.ok = lastTurn.has = false;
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
    /** The way the picture looks along the ground: the yaw and the eye's turn aside from a wall (the keys walk by it). */
    get heading() { return yaw + aside; },
    /** 0-1: how far the eye has gone up and back for a great foe close by. */
    get near() { return near; },
    /** 0-1: the hero right by a great foe's body, where it may stand between: what of it does is seen through. */
    get under() { return under; },
    /** 0-1: in a duel with a great foe, whatever of it stands between the eye and the hero's chest is seen through (the
     *  picture dithers only what is on that line, so the foe is never lost): the duel's own measure, under or not. */
    get see() { return Math.max(under, see); },
    /** A stage's own shot may turn it: the walk then goes where that shot looks (the isle's memory, main.js). */
    set yaw(value) { yaw = wrap(value); },
    get pitch() { return pitch; },
    get coverSwing() { return coverSwing; },
    /** The limits of a stage, and the floor under a point of it (null over a hole). */
    place(camera, floor) { place = camera; ground = floor; },
    /** The follow eye's last numbers, for the lab's probe: the room behind, the clip's limit, the lift and squeeze. */
    seen,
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
      spread = foe = squeeze = vista = glide = aloft = rise = roll = rush = fast = lift = near = under = pitHigh = pitPitch = see = shellBack = shellUp = shellCap = shellLead = duelRate = 0;
      shellDrift = 1;
      close = false;
      risen = false;
      turnAt = null;
      untouched = keepSpeed = covered = 0; keeping = coverSwing = manualCover = false; rest = 0;
      // A new run starts at the usual distance, not at the last one's view from a height.
      length = free = portrait ? place.portrait.length : place.length;
      blend.king = blend.guardian = 0;
      blend.guardianPull = blend.downTick = undefined;
      shot.on = 0;
      shot.free = false;
      glance = null;
      last.on = false;
    },
    /**
     * Shows `to` for `long` seconds with a lens of `lens`, from an eye that keeps `back` metres behind the hero (away
     * from it) and `up` over his chest, so he stays in the picture while he walks; any input of the player ends it.
     */
    // `path`: further places the eye's aim travels on to, in equal shares of `long` (each held a moment, then eased to
    // the next); the eye itself stays where the first place put it, so it is one movement.
    glance(to, { lens = 58, long = 2.5, back = 6.5, up = 2.6, path = null } = {}) {
      // A glance that follows another goes on from where the eye stands, without easing back out first.
      const from = glance && glance.out === undefined ? glance.on ?? 0 : 0;
      glance = { t: from * .7, long: long + from * .7, to: to.clone(), lens, back, up, path: path?.map(p => p.clone()) ?? null, aim: to.clone() };
    },
    // Ending fades out from where the glance stands: early in its fade-in it never swings on toward the place first.
    endGlance() { if (glance && glance.out === undefined) glance.out = glance.on ?? 0; },
    get glancing() { return !!glance; },
    /** How many times the hand has turned the eye: a held way keeps its meaning until the keys or the hand change. */
    get turns() { return turns; },
    /** Whether the eye last turned along a narrow way under a walking hero: held keys follow it (up the stair stays up). */
    get alongWay() { return alongWay; },
    turn(dx, dy) {
      if (!dx && !dy) return;
      turns++;
      this.endGlance();                                          // turning the eye himself ends a glance
      yaw = wrap(yaw - dx);
      pitch = clamp(pitch + dy, -6 * RAD, 62 * RAD);
      hand = 2;
      handTick = true;
      // A stage that keeps the hand's view (place.still) holds it until that much plain running has passed.
      rest = place?.still?.hold ?? 0;
      untouched = 0; keepSpeed = 0; keeping = false;
      covered = 0; coverSwing = false; manualCover = true;
    },
    /** A scene that hides the play's eye sets the yaw it gives back with: the eye stands there at once (as settle). */
    settleTo(to) {
      yaw = wrap(to); pitch = base();
      hand = keepSpeed = covered = squeeze = tightSide = aside = asideFor = 0; asideOn = keeping = coverSwing = manualCover = lastTurn.ok = lastTurn.has = false;
      settling = 6;
    },
    shake(amount) { trauma = Math.min(1, trauma + amount); },
    kick(amount) { push = Math.max(push, amount); },
    update(run, x, y, z, dt, calm) {
      const h = run.hero, { wide, foe: boss, vista: far = 0, vistaUp = 0, aim = null, aimRate = 2.5, aimOnly = false, steady = false } = place.frame(run, calm);
      // Put somewhere else at once by the rules (h.warp: the tick a film gave the pair back): the eye takes its place
      // there at once. Told, not guessed from a distance: a long picture in a roll goes as far.
      if (last.on && (h.warp ?? null) !== last.warp) settle(run, x, y, z, boss);
      Object.assign(last, { on: true, warp: h.warp ?? null });
      // Settling, every eased value stands at its goal: the eye is still within 6 pictures.
      const ease = settling > 0 ? (value, goal) => goal : smooth;
      if (settling > 0) settling--;
      clock += dt;
      hand = Math.max(0, hand - dt);
      // (the update right after the hand turned the eye: the forest's eye settles at once there, never after)
      const handNow = handTick, startYaw = yaw;
      handTick = false;
      // place.still: the eye never turns by itself. What the hand set (yaw and pitch) stays while he fights or stands;
      // only plain running wears it off, and then the eye swings slowly behind his run.
      const still = place.still, pace0 = Math.hypot(h.vx, h.vz), walking = pace0 > 1 && h.state === 'move';
      alongWay = false;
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
      // The duel with a great foe: the eye goes round behind the hero, onto the line from the foe through him.
      if (boss && near > .01 && !aimOnly && !still && hand <= HAND) {
        // A place's duel shell may lead it (where he will be in `lead` s, as he circles her) and give it its own pace:
        // `drift` times as fast, never over `cap` degrees a second, eased in and out (duelRate).
        const px = x + (h.vx ?? 0) * shellLead, pz = z + (h.vz ?? 0) * shellLead;
        const side = wrap(Math.atan2(boss.x - px, boss.z - pz) - yaw);
        let rate = (Math.abs(side) > 1 ? FAST : DRIFT) * RAD * near;
        if (shellCap) rate = duelRate = ease(duelRate, Math.min(shellCap, (Math.abs(side) > 1 ? FAST : DRIFT) * shellDrift) * RAD * near, 3, dt);
        yaw = wrap(yaw + Math.sign(side) * Math.min(Math.abs(side), rate * dt));
      }
      spread = ease(spread, wide ? 1 : 0, 1.6, dt);
      // A high place with a view: the eye stands back, a little higher, with a wider lens.
      vista = ease(vista, far ? 1 : 0, h.cloak > 0 ? 5 : 1.1, dt);
      foe = ease(foe, boss ? 1 : 0, 1.4, dt);
      // On within NEAR m of his body, off past NEAR + 2: a step back and forth at the edge does not rock the eye.
      // A duel on the ground only: riding his back (high over his feet) is no duel, the eye stays the hero's own.
      const afoot = !boss || y - (boss.y ?? y) < (boss.tall ?? 0) * .4;
      const gap = boss && afoot && (boss.tall ?? 0) >= GREAT ? boss.gap ?? Math.hypot(boss.x - x, boss.z - z) - (boss.radius ?? 0) : Infinity;
      close = gap < (close ? NEAR + 2 : NEAR) && !aimOnly;
      // A place's duel shell takes the duel up faster (her first exchange begins with him already beside her).
      near = ease(near, close ? 1 : 0, shellCap ? 3 : 1.6, dt);
      under = ease(under, gap < UNDER ? 1 : 0, 8, dt);
      // See-through: full from the very tick a great foe is near him (as he stirs, on his back too, where the duel itself
      // does not count), eased out only when he is gone from it (the driver's word after Old Antler's first picture).
      const seeing = !!boss && (boss.tall ?? 0) >= GREAT && !aimOnly && (boss.gap ?? Math.hypot(boss.x - x, boss.z - z) - (boss.radius ?? 0)) < NEAR;
      see = seeing ? 1 : ease(see, 0, 4, dt);
      // A place whose room lets the eye stand back in a duel (the cave's hall: its rock round it is soft) gives how much.
      const duelShell = boss ? place.duelShell?.(run, portrait) : null;
      const shell = close ? duelShell : null;
      shellBack = ease(shellBack, shell?.back ?? 0, 1.6, dt);
      shellUp = ease(shellUp, shell?.up ?? 0, 1.6, dt);
      // ... and how much faster the eye goes round onto the duel line (a foe one circles at arm's length).
      shellDrift = shell?.drift ?? 1;
      shellCap = shell?.cap ?? 0;
      shellLead = shell?.lead ?? 0;
      pivot.x = ease(pivot.x, x + h.vx * .10, 11, dt);
      pivot.z = ease(pivot.z, z + h.vz * .10, 11, dt);
      // The land leads the eye: of a jump it takes a small part, down a hole it goes with him, but not under the stage's water.
      foot = h.state === 'fallen' || h.state === 'held' ? Math.max(y, place.surface ?? -Infinity) : Math.min(y, ground(x, z) ?? foot);
      // In the glide, and on the isle in any fall from a height, the eye follows the hero, not the land far below him.
      glide = ease(glide, h.cloak > 0 ? 1 : 0, 6, dt);                // settles in about half a second
      // A place that asks for it (the isle) feels the fast run: the lens opens and the eye comes a little closer, so the
      // ground rushes past at the picture's edges.
      rush = ease(rush, place.rush && !calm ? h.haste ?? 0 : 0, 3, dt);
      // Leaving an edge high over the land the eye goes with him at once: easing in would let it sink under him first.
      aloft = h.cloak > 0 || h.cloak !== undefined && y - foot > 2.5 ? 1 : ease(aloft, 0, 6, dt);
      // In a fall the eye keeps up with him, so he never slips out below.
      // The lead is what the easing would lag at that speed: the eye stays level with him at any speed of fall.
      const follow = 7 + aloft * 18, lead = aloft * Math.min(0, h.vy) / follow;
      pivot.y = ease(pivot.y, foot + (y - foot) * (.2 + .8 * aloft) + EYE * tall + spread * .1 + lead, follow, dt);
      // The eye leans into a glider's turn, a little; never with reduced motion.
      const heading = Math.atan2(h.fx, h.fz), turning = turnAt === null || !(dt > 0) ? 0 : wrap(heading - turnAt) / dt;
      turnAt = heading;
      roll = calm ? 0 : ease(roll, clamp(-turning * .05, -.09, .09) * glide, 4, dt);
      if (!hand) {
        // Swings behind your run, most when you run across the picture, not at all when you run at it.
        const pace = Math.hypot(h.vx, h.vz);
        // A place's narrow way (`steady`, the isle) or a still fight (`still`, the vigil): the eye does not swing behind each step.
        if (pace > 1 && h.state === 'move' && !steady && !(still && place.fighting?.(run))) {
          const side = wrap(Math.atan2(h.vx, h.vz) - yaw);
          // In a glide the eye follows slowly: held "right" then bends the flight into a curve, not into a circle that
          // chases the turning eye round (with keys a player steers by the picture).
          yaw = wrap(yaw + Math.sin(side) * (Math.abs(side) > 2.5 ? .15 : 1) * dt * (wide ? .55 : .95 - glide * .7) * Math.min(1, pace / 5.5));
        }
        // A stage can name the way to look where its own shapes would close the picture in.
        // On a narrow way the eye turns along it only while he walks: a standing hero's view (and so his keys) stays.
        if (aim !== null && !still && (!steady || walking)) { yaw = wrap(yaw + wrap(aim - yaw) * (1 - Math.exp(-aimRate * dt))); alongWay = steady; }
        if (!aimOnly && !still && boss && near < .5 && (boss.state !== 'wake' || boss.type === 'shadow')) {
          // Keeps a large foe in the picture, slowly, so that your own steps still lead.
          // How far to the side he may stand before the eye turns. A stage may ask (tallBoss) that a tall screen, which
          // sees less to the sides, turns sooner; the old places keep their .30, so their recordings replay as they were.
          const sides = Math.atan(Math.tan(camera.fov * RAD / 2) * camera.aspect);
          // Close to a great foe the eye goes round to the hero's free side, behind him and away from the body: he
          // stands between the eye and the foe, never the foe between the eye and him (`near`, a firmer and faster turn).
          const edge = (place.tallBoss ? Math.min(.30, sides * .55) : .30) * (1 - near * .65);
          const side = wrap(Math.atan2(boss.x - x, boss.z - z) - yaw), off = Math.max(0, Math.abs(side) - edge);
          yaw = wrap(yaw + Math.sign(side) * Math.min(off, 1.2 + near) * dt * (1.7 + near * 1.8));
        }
        const duel = base() - foe * 9 * RAD + near * (NEAR_PITCH + shellUp) * RAD, low = LOW * RAD;
        pitch = ease(pitch, duel + (low - duel) * under + (spread * 13 + vista * (6 + vistaUp) + glide * 7) * RAD, .9 + glide * 2 + near * 1.5 + under * 2, dt);
      }
      // In the glide the hero with his open wing fills about a third of a wide picture and half of a tall one; a stage may
      // open the lens and draw the eye back a little at the full run (place.sprint); never with reduced motion.
      fast = ease(fast, place.sprint && !calm && h.state === 'move' && !h.air ? h.haste : 0, 3, dt);
      // The hunt's eye (chase.back, metres): farther back, eased in slowly as the dark falls; he may become small.
      chaseBack = ease(chaseBack, place.chase?.(run, yaw)?.back ?? 0, .8, dt);
      const resting = (portrait ? place.portrait.length : place.length) + chaseBack, flying = portrait ? 8 : 3.6;
      const want = resting + (flying - resting) * glide + spread * 2.1 + foe * 1.5 + near * ((portrait ? BACK.tall : BACK.wide) + shellBack) + under * (portrait ? LOW_BACK.tall : LOW_BACK.wide) + vista * (portrait ? 9 : 7) - rush * .5 + fast * (place.sprint?.back ?? 0);
      length = ease(length, want, 2, dt);
      // On a spiral keep the eye on the outside of the bend. Leave the hand a small arc
      // to turn back, then follow the curve at a bounded speed, including across +/- pi.
      const orbit = place.orbit?.(h);
      if (orbit != null) {
        const side = wrap(orbit - yaw), edge = .35;
        yaw = wrap(yaw + clamp(side - clamp(side, -edge, edge), -2.7 * dt, 2.7 * dt));
      }
      // With a wall at your back the camera climbs and looks down instead of creeping into your hood.
      const back = place.room(pivot.x, pivot.z, -Math.sin(yaw), -Math.cos(yaw), length + .4, run) - .45;
      // place.still: only a real wall lifts it (more than .3 m short), never the free room's own margin, so a low hand stays low.
      const climb = back < length * Math.cos(pitch) - (still ? .3 : 0) ? Math.acos(clamp(back / length, .60, 1)) : pitch;
      // A place may ask (swingTight, the forest's rooms) that a wall right at his back turns the eye aside even while the
      // hand holds it: a free line at his height beside him, never the eye pressed on a trunk or lifted over him.
      // Not while his hand turns the eye (.3 s after it lets go), nor while he walks: the way he holds must not curve.
      // The side it turns to is kept until he is free again, so nearly equal rooms do not rock it.
      const tight = orbit == null && !still && !pitHigh && back < Math.min(2.4, length * .35) && hand < 1.7 && pace0 < .3 && !!place.swingTight?.(run);
      if (back > length * .6) tightSide = 0;
      if (tight || back < length * .75 && !hand && (wide || steady && walking) && !still) {
        // Still tight: swing to the side where there is more room (on a narrow way, toward its open side).
        const left = place.room(pivot.x, pivot.z, -Math.sin(yaw + .5), -Math.cos(yaw + .5), length + .4, run);
        const right = place.room(pivot.x, pivot.z, -Math.sin(yaw - .5), -Math.cos(yaw - .5), length + .4, run);
        if (tight && !tightSide) tightSide = Math.abs(left - right) > .3 ? Math.sign(left - right) : 1;
        yaw = wrap(yaw + (tight ? tightSide : Math.sign(left - right)) * (1 - back / (length * .75)) * 2.2 * dt);
      }
      // The far follow, the close orbit and a wall can all turn the eye in one tick.
      // Count their sum from after the hand and any warp, even as the orbit eases out.
      if (duelShell?.cap) {
        const limit = duelShell.cap * RAD * dt;
        const turn = wrap(yaw - startYaw);
        if (Math.abs(turn) > limit) yaw = wrap(startYaw + Math.sign(turn) * limit);
      }
      // (in a vista, standing far back, a wall at his back lifts the eye at most 12°: past that it goes round where
      //  swingTight asks, never to a look straight down from 13 m over him: a bell right behind him on the shore's deck)
      const chase = place.chase?.(run, yaw) ?? null;
      const climbLimit = chase?.climb ?? (far ? 12 * RAD : Infinity);
      const incline = orbit != null ? 42 * RAD : Math.min(climb, pitch + climbLimit);
      squeeze = ease(squeeze, Math.max(0, incline - pitch), 5, dt);
      // A flier is never seen from under: the eye keeps above him, and climbs higher when a wall stands behind.
      // On when the wall pulls the eye in under 60% of its length, off only past 85%: lifting it must not switch it off.
      risen = glide > .3 && (risen ? free < length * .85 : free < length * .6);
      rise = ease(rise, risen ? 1 : 0, 4, dt);
      // The hunt (a place asks: chase): the eye turns toward the King's hand at its side, stands higher or lower (lift),
      // looks higher (raise, m) and wider (wider, degrees), so the hand is in the picture (src/view/stages/isle/hunt.js).
      let high = (chase?.lift ?? 0) + Math.min(steady ? 50 * RAD : 75 * RAD, (aloft > 0 ? Math.max(pitch + squeeze, aloft * 10 * RAD) : pitch + squeeze) + rise * 30 * RAD);
      let cp = Math.cos(high), dx = -Math.sin(yaw) * cp, dy = Math.sin(high), dz = -Math.cos(yaw) * cp;
      offset.set(dx, dy, dz);
      let limit = place.clip(pivot, offset, length, run);
      // Boxed in (a shut gate or a deep wall right behind him, as after a retry in the court's gateway): rather than
      // sit on his head the eye rises over him and looks down, where there is room. Only its height changes, never the
      // way it faces, so the keys keep their meaning.
      // (on a narrow way not steeper than 50°: from straight above one cannot see where the way goes on)
      const over = Math.max(high, (steady ? 50 : 70) * RAD), cpo = Math.cos(over);
      offset.set(-Math.sin(yaw) * cpo, Math.sin(over), -Math.cos(yaw) * cpo);
      // On a narrow way the eye keeps about 3 m from him: closer than that it rises over him instead.
      const above = limit < (steady ? Math.min(3, length * .6) : Math.min(2.4, length * .45)) ? place.clip(pivot, offset, length, run) : 0;
      // (not where swingTight asks: in the forest's rooms the eye never climbs over his head, where a hair of his motion
      // turns a picture that looks straight down; it goes aside and stays low instead)
      // ...unless he stands in a pit walled round (the mushroom well's floor): with no line under 2 m beside him, the eye
      // stands up over the rim and looks down, 55° to 75°, at least 1.5 m beside the upright through him (the driver,
      // 28 Dec); it comes down again once the plain line has 3 m.
      if (orbit == null && place.swingTight?.(run) && !still) {
        // (kept while its own line stays open; he moves in the pit, so it is read again each picture)
        const pitOpen = () => { const c = Math.cos(pitHigh), w = yaw + pitAside; offset.set(-Math.sin(w) * c, Math.sin(pitHigh), -Math.cos(w) * c); return place.clip(pivot, offset, length, run) >= Math.max(3, 1.5 / c); };
        if (limit >= 3 || pitHigh && !pitOpen()) pitHigh = 0;
        // (only when no line at its own height, all round him, is open: else the aside goes round to it, low; on the
        //  shore's deck a bell at his back stood it up 13 m over him with open air beside)
        const TURNS = [0, .4, -.4, .8, -.8, 1.2, -1.2, 1.6, -1.6, 2, -2, 2.4, -2.4, 2.8, -2.8, Math.PI];
        const lowOpen = () => TURNS.some(turn => Math.abs(turn) <= 1.2 && Math.abs(aside + turn) <= 2.2 && (() => { const w = yaw + aside + turn; offset.set(-Math.sin(w) * cp, dy, -Math.cos(w) * cp); return place.clip(pivot, offset, length, run) >= Math.min(3, length * .5); })());
        // (and in any case when it is right at his head, under 1.2 m: over a head-high bramble or a sleeping body behind
        //  him, rather than in his hood while the aside goes round)
        if (!pitHigh && !far && (limit < 1.2 || limit < 2 && (free < 2 || !lowOpen()))) {
          // Over a rim first. Under a low root or a sleeping body the steeper rays all hit the
          // ceiling, so also try a way out below it before giving up and sitting on his head.
          search: for (const turn of TURNS) for (const deg of [55, 65, 75, 45, 30, 15, 5]) {
            const a = deg * RAD, c = Math.cos(a), w = yaw + aside + turn;
            offset.set(-Math.sin(w) * c, Math.sin(a), -Math.cos(w) * c);
            if (place.clip(pivot, offset, length, run) >= Math.max(3, 1.5 / c)) { pitHigh = a; pitAside = wrap(aside + turn); break search; }
          }
        }
      } else pitHigh = 0;
      // On a hand turn both angles take the chosen line together. Easing only the pitch while
      // the azimuth jumps would put the eye in the obstruction it just found a way around.
      const liftTo = place.swingTight?.(run) ? !!pitHigh : above > limit + 1.2;
      lift = pitHigh && handNow ? 1 : ease(lift, liftTo ? 1 : 0, pitHigh && pitHigh < 55 * RAD ? 9 : 4, dt);
      // ...and there it never stands steeper than keeps 1 m between it and the upright through him
      // (the cap itself eases, at most 1.2 rad/s, so lowering the eye never jumps the picture)
      if (place.swingTight?.(run) && !still) {
        // (by where the eye truly stands: its eased distance, not only the room behind; a short `free` easing back out
        //  stood it over his head with all the room in the world)
        const reach = Math.min(limit, free), steepest = reach > 1.2 ? Math.max(30 * RAD, Math.acos(Math.min(1, 1 / reach))) : 30 * RAD;
        // (on the hand's own tick it settles at once: the hand's turn is a cut the player made, the ticks after it calm)
        const capTo = Math.max(steepest, Math.min(high, 80 * RAD));
        steepCap = handNow ? capTo : steepCap + clamp(capTo - steepCap, -1.2 * dt, 1.2 * dt);
        if (high > steepCap) {
          high = steepCap;
          cp = Math.cos(high); dx = -Math.sin(yaw) * cp; dy = Math.sin(high); dz = -Math.cos(yaw) * cp;
          offset.set(dx, dy, dz);
          limit = place.clip(pivot, offset, length, run);
        }
      }
      // Ease out from the same angle. Switching from a low passage to the default 70° here
      // would send the eye up into the ceiling the first frame that the plain line clears.
      if (pitHigh || !place.swingTight?.(run) || lift <= .005) pitPitch = pitHigh;
      if (lift > .005) {
        high += ((pitPitch || over) - high) * lift;
        cp = Math.cos(high); dx = -Math.sin(yaw) * cp; dy = Math.sin(high); dz = -Math.cos(yaw) * cp;
        offset.set(dx, dy, dz);
        limit = place.clip(pivot, offset, length, run);
      }
      // Pressed against a wall (a place that asks: swingTight): the eye goes ASIDE, round him to the nearest free line,
      // an angle eased in at most 1.8 rad/s (never a cut; with the turn aside of the yaw under 4° a tick). It goes in when
      // the plain line is shut under 2.4 m (before the eye is so near him that each small step swings it), comes out only
      // after the plain line has been free past 3.6 m for .3 s; its side is chosen once (tightSide). While he walks or
      // the hand holds it goes at most 1 rad round: past that the eye stays near. The keys follow it (heading).
      // The hunt's turn toward the hand goes only as far as the eye keeps its room: a wood or a bank beside the road would
      // squeeze it in onto him (and both he and the hand left the picture).
      const chaseAside = () => {
        for (const k of [1, .75, .5, .25]) {
          const a = yaw + chase.aside * k;
          offset.set(-Math.sin(a) * cp, dy, -Math.cos(a) * cp);
          if (place.clip(pivot, offset, length, run) >= length * .8) return chase.aside * k;
        }
        return 0;
      };
      if (place.swingTight?.(run) && !still) {
        // (while he walks or the hand holds, 1 rad round at most; but under 2 m it goes on round, up to 2.2 rad: never
        //  into his hood, the driver, 28 Dec; the mushroom well's floor walled on three sides)
        const plain = limit, most = (walking || hand > 1.7) && Math.min(limit, free) >= 2 ? 1 : 2.2;
        if (plain < 2.4) { asideFor = 0; asideOn = true; }
        else if (plain > 3.6) { asideFor += dt; if (asideFor > .3) { asideOn = false; tightSide = 0; } }
        let wantAside = 0;
        if (asideOn) {
          const tryTurn = turn => { const a = yaw + turn; offset.set(-Math.sin(a) * cp, dy, -Math.cos(a) * cp); return place.clip(pivot, offset, length, run); };
          if (!tightSide) {
            // The side whose free line is nearer round, once.
            for (let t = .25; t <= 2.2 && !tightSide; t += .25) {
              if (tryTurn(t) >= Math.min(3, length * .5)) tightSide = 1;
              else if (tryTurn(-t) >= Math.min(3, length * .5)) tightSide = -1;
            }
            tightSide ||= 1;
          }
          wantAside = tightSide * most;
          for (let t = .25; t <= most + 1e-6; t += .25) if (tryTurn(tightSide * t) >= Math.min(3, length * .5)) { wantAside = tightSide * t; break; }
        } else if (chase) wantAside = chaseAside();
        if (pitHigh) wantAside = pitAside;
        // (over a pit's rim it goes round faster, 3 rad/s, still under the picture's own 3.8° a tick)
        const round = (pitHigh ? 3 : 1.8) * dt;
        aside = handNow ? wantAside : wrap(aside + clamp(wrap(wantAside - aside), -round, round));
      } else if (chase) aside += clamp(chaseAside() - aside, -.6 * dt, .6 * dt);
      else aside += clamp(-aside, -1.8 * dt, 1.8 * dt);
      if (Math.abs(aside) > 1e-4) {
        const a = yaw + aside;
        dx = -Math.sin(a) * cp; dz = -Math.cos(a) * cp;
        offset.set(dx, dy, dz);
        limit = place.clip(pivot, offset, length, run);
      }
      offset.set(dx, dy, dz);
      if (place.swingTight?.(run) && !still) {
        // In a place that asks (the forest's rooms) the eye never jumps in: it comes in at most .3 m a tick, and it
        // starts early, from the room it will have where he is going (his place in .35 s), so its turn stays under the
        // picture's own limit and he stays framed. For those few ticks it may stand in a trunk: from inside, single-sided
        // bark is seen through.
        // (by the way he truly went in the last tick, after the slide along a wall: walking into a wall he gets nowhere,
        //  and his place in .35 s then is where he stands; the driver, the mushroom well)
        const goX = (h.x - (h.px ?? h.x)) * 60, goZ = (h.z - (h.pz ?? h.z)) * 60;
        aheadAt.set(pivot.x + goX * .35, pivot.y, pivot.z + goZ * .35);
        // (at the height he will have there: up a slope the point at today's height lies under the ground ahead, and its
        //  line, refused at once, pulled the eye into his hood on the way in)
        for (let k = 0; k < 10 && place.blocked(aheadAt.x, aheadAt.y, aheadAt.z, run); k++) aheadAt.y += .25;
        // (where he will be is inside a wall he walks at, he will not get there: that place says nothing; the mushroom
        //  well's floor, where it held the eye in his hood for seconds)
        const ahead = Math.hypot(goX, goZ) > .5 && !place.blocked(aheadAt.x, aheadAt.y, aheadAt.z, run) ? place.clip(aheadAt, offset, length, run) : limit;
        // (the look ahead brings the eye in early, but never into his hood: under 2.4 m only the line where he stands now
        //  may take it; in the well it held the eye at 1.4 m with 4 m of line behind him)
        const target = Math.min(limit, Math.max(ahead + .4, Math.min(limit, 2.4)));
        free = handNow ? target : target < free ? Math.max(target, ease(free, target, 24, dt), free - 18 * dt) : ease(free, target, free < 2.4 || target > free * 2 ? 8 : 3, dt);
      } else {
        free = limit < free ? ease(free, limit, 24, dt) : ease(free, limit, 3, dt);
        if (free > limit + .25) free = limit + .25;
      }
      // The interval used by the turn limiter and the actual length of this frame's follow arm.
      Object.assign(seen, { back, limit, above, lift, squeeze, high, length, aside, free, pit: pitHigh, dt, frame: ++frame });
      trauma = Math.max(0, trauma - dt * 1.9);
      push = Math.max(0, push - dt * 5);
      const k = calm ? 0 : trauma * trauma;
      shake.set(Math.sin(clock * 51) * .17 + Math.sin(clock * 87) * .08, Math.sin(clock * 63) * .16, Math.sin(clock * 71) * .12).multiplyScalar(k);
      offset.set(dx, dy, dz).multiplyScalar(free - (calm ? 0 : push * .5));
      camera.position.copy(pivot).add(offset);
      // The hero stands a little below the middle so that the land ahead has the picture.
      look.copy(pivot);
      // A wide picture of a glide looks a little lower, so the whole flier sits in its lower third, his head near the middle.
      look.y += (.25 + .45 * (1 - spread)) * tall + foe * .75 + vista * 1.6 - glide * (portrait ? 0 : .85);
      // The hunt's eye (chase) also looks a little higher and wider, eased, so the hand over him comes into the picture.
      chaseRaise = ease(chaseRaise, chase?.raise ?? 0, 2, dt);
      chaseWider = ease(chaseWider, chase?.wider ?? 0, 2, dt);
      // (pulled in close by a wall or a tree it looks less high: from close over him it would leave him under the frame)
      look.y += chaseRaise * Math.min(1, Math.max(0, (free - 1.5) / (length * .6)));
      // Squeezed close (a wall right behind him), the eye stands barely over his head: looking at a point above it, it
      // looked up into the sky (blind players by the Hearth's walls). Then it looks down at him, never up.
      if (free < 1.5) look.y = Math.min(look.y, camera.position.y - .25 * (1.5 - free));
      // In a place that asks (swingTight, the forest's rooms) a near eye (under 4 m) looks lower still, at his chest by 1.5 m: from
      // close over him a point above his head leaves his body under the frame.
      if (free < 4 && place.swingTight?.(run)) look.y += (y + tall - look.y) * Math.min(1, (4 - free) / 2.5);
      // In the duel: a little past the hero toward the foe, at the hero's height: the foe towers in the upper picture,
      // the hero's feet and the ground of the marks stay in its lower part (looking up at the head lost the feet).
      if (boss && near > .001) {
        const k = .25 * near;
        look.set(look.x + (boss.x - look.x) * k, look.y, look.z + (boss.z - look.z) * k);
      }
      let lens = chaseWider + (portrait ? place.portrait.lens : place.lens) + vista * 10 + glide * 2 + rush * 7 + fast * (place.sprint?.lens ?? 0) + near * (portrait ? WIDER.tall : WIDER.wide);
      // A leg or a rock behind may bring the duel's eye in to half its distance: from there the same look leaves the hero
      // under the frame (Old Antler's belly). The look comes down just enough to hold his feet, where the marks land.
      if (boss && near > .001) {
        const flat = Math.hypot(x - camera.position.x, z - camera.position.z), far = Math.hypot(look.x - camera.position.x, look.z - camera.position.z);
        const down = Math.atan2(camera.position.y - y, flat) - Math.atan(FEET * Math.tan(lens * RAD / 2));
        look.y += (Math.min(look.y, camera.position.y - Math.tan(Math.min(down, 1.4)) * far) - look.y) * near;
      }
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
      if (glance && !shot.free) {
        glance.t += dt;
        const IN = .7, OUT = .8;
        if (glance.out === undefined && glance.t >= glance.long) glance.out = 1;
        if (glance.out !== undefined) glance.out -= dt / OUT;
        shot.on = glance.on = glance.out !== undefined ? glance.out : Math.min(1, glance.t / IN);
        offset.set(pivot.x - glance.to.x, 0, pivot.z - glance.to.z).normalize();
        shot.at.copy(pivot).addScaledVector(offset, glance.back);
        shot.at.y += glance.up;
        // A wall between him and that eye (he walked on into the court's corner while it played): the eye comes in front
        // of it, as in play, never inside the stone.
        // Cut short by more than a third, it rises over his head instead (eased in), and looks over the wall.
        if (place.clip) {
          offset.subVectors(shot.at, pivot);
          const far = offset.length() || 1, room = place.clip(pivot, offset.divideScalar(far), far, run);
          glance.rise ??= room < far * .6 ? 1 : 0;
          glance.rise += ((room < far * .6 ? 1 : 0) - glance.rise) * Math.min(1, dt * 4);
          if (room < far) shot.at.copy(pivot).addScaledVector(offset, room);
          if (glance.rise > .001) {
            const flat = Math.hypot(offset.x, offset.z) || 1, back = Math.min(room, 1.5);
            const hx = pivot.x + offset.x / flat * back, hy = pivot.y + glance.up + 4, hz = pivot.z + offset.z / flat * back;
            shot.at.set(shot.at.x + (hx - shot.at.x) * glance.rise, shot.at.y + (hy - shot.at.y) * glance.rise, shot.at.z + (hz - shot.at.z) * glance.rise);
          }
        }
        if (glance.path) {
          const points = [glance.to, ...glance.path], n = points.length - 1, u = clamp(glance.t / glance.long, 0, 1) * n;
          const k = Math.min(n - 1, Math.floor(u));
          glance.aim.copy(points[k]).lerp(points[k + 1], smoothstep(.35, 1, u - k));
        }
        shot.to.copy(glance.path ? glance.aim : glance.to); shot.lens = glance.lens;
        if (shot.on <= 0) { shot.on = 0; glance = null; }
      }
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
      // The last test, each tick: the eye is never inside what is drawn; if it is (a shot, a shake, a stage's target),
      // it comes back toward the hero to the nearest free point.
      // The point it comes back to must be free too: where the pivot is inside (under a low root), it goes down toward
      // his chest until it is free.
      seen.pulled = false;
      if (place.blocked?.(camera.position.x, camera.position.y, camera.position.z, run)) {
        seen.pulled = true;
        freeAt.copy(pivot);
        for (let down = 0; down < EYE * tall - .9 * tall && place.blocked(freeAt.x, freeAt.y, freeAt.z, run); down += .1) freeAt.y = pivot.y - down - .1;
        offset.subVectors(camera.position, freeAt);
        const far = offset.length();
        for (let s = far; s > .3; s -= .15) {
          const k = s / far;
          if (!place.blocked(freeAt.x + offset.x * k, freeAt.y + offset.y * k, freeAt.z + offset.z * k, run)) { camera.position.copy(freeAt).addScaledVector(offset, k); break; }
        }
        if (place.blocked(camera.position.x, camera.position.y, camera.position.z, run) && !place.blocked(freeAt.x, freeAt.y, freeAt.z, run)) camera.position.copy(freeAt).addScaledVector(offset, .3 / (far || 1));
      }
      if (Math.abs(camera.fov - lens) > .01) { camera.fov = lens; camera.updateProjectionMatrix(); }
      camera.lookAt(look);
      if (roll) camera.rotateZ(roll);
      // In a place that asks (swingTight, the forest's rooms) the picture never turns by itself faster than 3.8° a tick (the gate is 4°)
      // (an eye pressed close to him swings wildly with each small step): his hand and a shot's cut are free.
      if (place.swingTight?.(run) && !(shot.on > 0) && !handNow && lastTurn.ok && dt > 0) {
        const most = 3.8 * RAD * dt * 60;
        if (camera.quaternion.angleTo(lastTurn.q) > most) {
          // ...but never at the cost of losing him: if his chest would leave the middle 88 % of the picture, it turns
          // (88, not 80: at 80 it turned past the gate where he stood near the edge but plainly seen, the pit by the felling).
          lastTurn.full.copy(camera.quaternion);
          camera.quaternion.copy(lastTurn.q.clone().rotateTowards(camera.quaternion, most));
          // (then it turns only as far as needed to hold him at the frame's 88 %, found by halving)
          const out = () => { camera.updateMatrixWorld(); lastTurn.chest.set(x, y + tall, z).project(camera); return Math.abs(lastTurn.chest.x) > .88 || Math.abs(lastTurn.chest.y) > .88 || lastTurn.chest.z > 1; };
          // First the eye's place is held back toward where it stood (the driver: keep him framed, slow the position);
          // only if that is not enough does the picture turn further.
          if (free >= 1.5 && out() && lastTurn.has) {
            lastTurn.went.copy(camera.position);
            let lo = 0, hi = 1;
            for (let k = 0; k < 6; k++) {
              const mid = (lo + hi) / 2;
              camera.position.lerpVectors(lastTurn.pos, lastTurn.went, mid);
              camera.quaternion.copy(lastTurn.q);
              camera.lookAt(look);
              if (camera.quaternion.angleTo(lastTurn.q) > most) camera.quaternion.copy(lastTurn.q.clone().rotateTowards(camera.quaternion, most));
              if (out()) hi = mid; else lo = mid;
            }
            camera.position.lerpVectors(lastTurn.pos, lastTurn.went, lo);
            // (never held back into his hood: a place held while he walks at it comes to his chest within a second; there
            //  the eye keeps its own place and only the turn is slowed)
            lastTurn.chest.set(x, y + tall, z);
            if (camera.position.distanceTo(lastTurn.chest) < Math.min(2.4, lastTurn.went.distanceTo(lastTurn.chest))) camera.position.copy(lastTurn.went);
            camera.lookAt(look);
            if (camera.quaternion.angleTo(lastTurn.q) > most) camera.quaternion.copy(lastTurn.q.clone().rotateTowards(camera.quaternion, most));
          }
          // A last pull out of a solid can shorten the arm by several metres in one picture.
          // If holding the old position lost him, keep the limited turn and slide the eye back
          // along that view from his chest. Stop at the first wall, just as on the follow arm.
          if (out()) {
            heroAt.set(x, y + tall, z);
            offset.set(0, 0, 1).applyQuaternion(camera.quaternion);
            const reach = place.clip(heroAt, offset, clamp(camera.position.distanceTo(heroAt), 2.4, length), run);
            freeAt.copy(heroAt).addScaledVector(offset, reach);
            if (reach >= .8 && !place.blocked(freeAt.x, freeAt.y, freeAt.z, run)) camera.position.copy(freeAt);
          }
          // (not when the eye is shut in at his head, under 1.5 m: there no turn can frame him, and turning only spins
          //  the picture; a short bad view is better than a jumping one)
          if (free >= 1.5 && out()) {
            lastTurn.saves++;
            lastTurn.limited.copy(camera.quaternion);
            let lo = 0, hi = 1;
            for (let k = 0; k < 6; k++) { const mid = (lo + hi) / 2; camera.quaternion.slerpQuaternions(lastTurn.limited, lastTurn.full, mid); if (out()) lo = mid; else hi = mid; }
            camera.quaternion.slerpQuaternions(lastTurn.limited, lastTurn.full, hi);
          }
        }
      }
      seen.turned = lastTurn.ok ? camera.quaternion.angleTo(lastTurn.q) : 0;
      seen.saves = lastTurn.saves;
      seen.limited = place.swingTight?.(run) && !(shot.on > 0) && !handNow && lastTurn.ok && dt > 0;
      lastTurn.q.copy(camera.quaternion);
      lastTurn.pos.copy(camera.position);
      lastTurn.ok = lastTurn.has = true;
      camera.updateMatrixWorld();
    }
  };
}
