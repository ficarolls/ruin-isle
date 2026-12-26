// three.js and the faces come from the game's own bundle (createLab's `three`, globalThis.__faces): importing them here
// would put a second three.js in the page.
let THREE = null;
const faces = globalThis.__faces ??= { source: null, live: {} };

// A face's middle and the point behind it it looks out from (world). The King's face is painted, with no mesh: his
// head bone is all there is, so his face is a hand in front of it, the way his body faces.
function facePlace(face) {
  face.mesh.updateWorldMatrix(true, false);
  if (face.mesh.isMesh) {
    const centre = new THREE.Box3().setFromObject(face.mesh).getCenter(new THREE.Vector3());
    return { centre, pivot: new THREE.Vector3().setFromMatrixPosition(face.mesh.parent.matrixWorld) };
  }
  const pivot = new THREE.Vector3().setFromMatrixPosition(face.mesh.matrixWorld);
  let body = face.mesh;
  while (body.parent && !body.parent.isScene) body = body.parent;
  const ahead = new THREE.Vector3(0, 0, 1).transformDirection(body.matrixWorld).setY(0).normalize();
  return { centre: pivot.clone().addScaledVector(ahead, .12), pivot };
}
import { describe, keeperOf } from './look.js';
import { plan } from './orders.js';
import { createRecorder } from './record.js';
import { POWERS, arm, arsenalOn, has, take } from '../arsenal.js';

const FRAME = 1000 / 60;
const LIMIT = 3600;
const EVENT_LIMIT = 500;
const MENU_GUARD = 350;
const buttons = 'button, [role="button"], input[type="button"], input[type="submit"]';
const clean = text => text?.replace(/\s+/g, ' ').trim() ?? '';
const textOf = el => clean(el?.innerText || el?.textContent);
const visible = el => !!el?.getClientRects().length && !el.closest('[inert], [aria-hidden="true"]') && getComputedStyle(el).visibility === 'visible';
const seen = selector => [...document.querySelectorAll(selector)].filter(visible);

function nameOf(el) {
  const labels = el.getAttribute('aria-labelledby')?.split(/\s+/).map(id => textOf(document.getElementById(id))).join(' ');
  return clean(labels || el.getAttribute('aria-label') || textOf(el) || el.value || el.title);
}

function screenOf(game) {
  const boss = document.getElementById('boss'), fill = boss?.querySelector('#boss-fill');
  const part = fill && Number(fill.style.transform.match(/^scaleX\(([^)]+)\)$/)?.[1]);
  return {
    scene: game.scene?.kind,
    headings: seen('h1, h2, h3, h4, h5, h6, [role="heading"]').map(nameOf),
    hints: seen('.hint, #label, [role="status"], [role="alert"]').map(textOf).map(s => s.replace(/\bWASD\b/g, 'W A S D')),
    buttons: seen(buttons).map(el => `${el === document.activeElement ? '[focused] ' : ''}${nameOf(el)}`),
    boss: visible(boss) ? `${textOf(boss)} bar${Number.isFinite(part) ? ' ' + Math.round(part * 100) + '%' : ''}${boss.classList.contains('open') ? ' (open to attack)' : ''}` : ''
  };
}

function at(value, path) {
  if (!path) return value;
  if (!/^[\w]+(?:\.[\w]+)*$/.test(path)) throw new Error(`Bad state path "${path}". Try hero.x or enemies.0.hp.`);
  for (const key of path.split('.')) value = value != null && Object.hasOwn(value, key) ? value[key] : undefined;
  return value;
}

function condition(text) {
  if (!text) return () => false;
  const parts = /^([\w.]+)\s*(<=|>=|!=|==|=|<|>)\s*(\S.*)$/.exec(text.trim());
  if (!parts) throw new Error(`Bad stop condition "${text}". Try step=fight or hero.hearts<3.`);
  const [, path, op, value] = parts;
  let expected = value;
  try { expected = JSON.parse(value); } catch { /* Unquoted names are strings. */ }
  return snapshot => {
    const actual = at(snapshot, path);
    if (actual === undefined) return false;
    if (op === '=' || op === '==') return actual === expected;
    if (op === '!=') return actual !== expected;
    if (typeof actual !== 'number' || typeof expected !== 'number') return false;
    if (op === '<') return actual < expected;
    if (op === '>') return actual > expected;
    return op === '<=' ? actual <= expected : actual >= expected;
  };
}

export function createLab(game) {
  THREE = game.three;
  let held = true, driving = null, eventId = 0;
  let recorder, recordingRun;
  const log = [];
  function recordingFor(run) {
    if (!recorder || recordingRun !== run) recorder = createRecorder(run, { rolling: true, engine: window.navigator?.userAgent ?? 'node' });
    else recorder.sync();
    recordingRun = run;
    return recorder;
  }
  if (game.run) recordingFor(game.run);
  function record(run, events, add) {
    add(recorder);
    for (const event of events) log.push({ ...event, tick: run.tick, seq: ++eventId });
    if (log.length > EVENT_LIMIT) log.splice(0, log.length - EVENT_LIMIT);
  }
  // In a place of the Keeper, state hero also tells the blow, the weapon, the Dawn and the powers left (hero.keeper).
  const heroOf = run => { const keeper = keeperOf(run); return keeper ? { hero: { ...run.hero, keeper } } : {}; };
  const snapshot = () => ({
    ...game.run, ...game.run && heroOf(game.run), state: game.state, step: game.run?.stepName, scene: game.scene?.kind ?? null,
    camera: {
      yaw: game.rig.yaw, pitch: game.rig.pitch,
      x: game.rig.camera.position.x, y: game.rig.camera.position.y, z: game.rig.camera.position.z
    }, focus: game.focus, device: game.input.device, clock: game.now()
  });
  function reason() {
    if (game.state !== 'playing' && game.state !== 'prologue') return game.state;
    if (game.run.status !== 'play') return game.run.status;
    return null;
  }
  function count(ticks) {
    if (!Number.isInteger(ticks) || ticks < 0 || ticks > LIMIT) throw new Error('Use 0 to 3600 frames.');
  }
  function advance(ticks, { stop = false, draw = true, waiting = null } = {}) {
    count(ticks);
    if (!held) throw new Error('Pause live play before stepping.');
    if (game.state === 'loading') throw new Error('The game is still loading.');
    let frames = 0;
    const interrupted = () => stop && reason() && reason() !== waiting;
    for (; frames < ticks && !interrupted(); frames++) game.advance(FRAME, draw || frames + 1 === ticks);
    if (frames === 0 || !draw && frames < ticks) game.advance(0);
    return { frames, reason: reason() };
  }
  // draw: every tick drawn as in play (the view's own work each picture), not only the last.
  // pace: one tick a picture, at the page's own pace (as a player's clock: voices and music sound as in play).
  async function bot(name, until, ticks = 1200, { draw = false, pace = false } = {}) {
    count(ticks);
    if (!held || driving) throw new Error('Pause live play before running a bot.');
    const done = condition(until);
    // A misspelt name would never stop the bot: say so at once.
    if (until && at(snapshot(), until.trim().split(/\s*(?:<=|>=|!=|==|=|<|>)/)[0]) === undefined) {
      throw new Error(`Unknown state path in "${until}". Try step, state, status, hero.hearts, enemies.0.hp or story.wave.`);
    }
    const { BOTS, newMemory } = await import('./bots.js');
    if (!Object.hasOwn(BOTS, name)) throw new Error(`Unknown bot "${name}". Known bots: ${Object.keys(BOTS).join(', ')}.`);
    const run = game.run, memory = newMemory(run.seed);
    let frames = 0, stop = 'frame limit';
    try {
      for (; frames < ticks; frames++) {
        if (until && done(snapshot())) { stop = until; break; }
        if (game.run !== run || !['playing', 'prologue', 'choosing'].includes(game.state) || !['play', 'choosing'].includes(run.status)) {
          stop = reason() ?? 'run changed';
          break;
        }
        if (game.state === 'choosing') {
          driving = null;
          if (game.canPick()) game.pick(BOTS[name](run, memory).choose);
        }
        if (game.state === 'playing' || game.state === 'prologue') driving = () => BOTS[name](run, memory);
        game.advance(FRAME, draw || pace);
        if (pace) await new Promise(resolve => requestAnimationFrame(resolve));
        else if (frames % 60 === 59) await new Promise(resolve => setTimeout(resolve, 0));
      }
      if (until && done(snapshot())) stop = until;
    } finally {
      driving = null;
      game.advance(0);
    }
    return { frames, reason: stop };
  }
  window.__lab = {
    advance, plan, bot,
    recording: () => recordingFor(game.run).take(),
    look: () => describe(game.run, { yaw: game.rig.yaw, state: game.state, screen: screenOf(game) }),
    state(path) {
      const value = at(snapshot(), path);
      // A misspelt path must not look like a real null.
      // Only an unknown first name is a typo; an empty slot such as enemies.0 after the last enemy is null.
      if (path && !Object.hasOwn(snapshot(), path.split('.')[0])) throw new Error(`Unknown state path "${path}". Try hero, hero.x, enemies.0.hp, story, step or state.`);
      return JSON.parse(JSON.stringify(value ?? null));
    },
    events: (n = 50, since = 0) => log.slice(Math.max(0, log.length - Math.max(0, Number(n) || 0), since - eventId + log.length)),
    eventId: () => eventId,
    draws: () => game.view.draws(),
    // The bodies alone, for a look at the blows without their sparks and trails: __lab.effects(false).
    effects: on => { game.view.showEffects(on); game.advance(0); return Boolean(on); },
    // The faces (src/view/face.js): a feeling as morph weights, and where the eyes look (-1..1 across and up).
    face(who, weights = {}, gaze = [0, 0]) {
      const face = faces.live[who];
      if (!face) throw new Error(`No face of ${who} here. Faces: ${Object.keys(faces.live).join(', ') || 'none'}.`);
      if (typeof weights === 'string') face.feel(weights, gaze?.[0] ?? 1, { snapNow: true });
      else if (face.set) face.set(weights, gaze);
      else throw new Error(`${who}'s face has no morphs to set: drive it by __faces.live.${who}.want (burn, crack, crackSeconds, bow).`);
      game.advance(0);
      return Object.fromEntries(Object.entries(weights));
    },
    // Does anything come through a cloak's back? For each cloak shown, the points that must stay under it (arms, hilt,
    // lantern) that lie behind it: a ray straight back from the point misses the cloth, one straight ahead hits it.
    clothCheck() {
      const faults = [];
      for (const [place, c] of Object.entries(globalThis.__clothChecks ?? {})) {
        if (!c.mesh.visible || c.on === false) continue;          // a cloak not worn yet (lying, in a fist) is not checked
        c.mesh.geometry.computeBoundingSphere();
        c.mesh.geometry.computeBoundingBox();
        c.mesh.updateWorldMatrix(true, false);
        const ray = new THREE.Raycaster(), back = c.facing.clone().negate();
        for (const { name, at } of c.points()) {
          ray.set(at, back); ray.far = 1.2;
          if (ray.intersectObject(c.mesh, false).length) continue;
          ray.set(at, c.facing); ray.far = 1.2;
          if (ray.intersectObject(c.mesh, false).length) faults.push(`${place}: ${name}`);
        }
      }
      return faults;
    },
    // A held camera: from `at` toward `to` (world [x, y, z]) with a lens in degrees; null lets the game's camera back.
    shot(at = null, to = null, lens = 30) {
      const hold = game.rig.hold;
      if (!at) { hold.on = false; return null; }
      hold.on = true; hold.lens = lens; hold.at.fromArray(at); hold.to.fromArray(to);
      return true;
    },
    // Where a face is now: its middle and the way it looks, in the world.
    faceAt(who) {
      const face = faces.live[who];
      if (!face) return null;
      const { centre, pivot } = facePlace(face);
      const forward = centre.clone().sub(pivot).setY(0).normalize();
      const look = centre.clone().sub(pivot).normalize();
      return { at: centre.toArray(), forward: forward.toArray(), look: look.toArray(), speaking: face.speaking };
    },
    // The eye close to a face: yaw in degrees round it from straight ahead, dist in metres, lens in degrees.
    closeup(who, { yaw = 15, dist = 1.1, lens = 24, lift = .02, drop = 0 } = {}) {
      const hold = game.rig.hold;
      if (!who) { hold.on = false; game.advance(0); return null; }
      const face = faces.live[who];
      if (!face) throw new Error(`No face of ${who} here.`);
      const { centre, pivot } = facePlace(face);
      const forward = centre.clone().sub(pivot).setY(0).normalize();
      forward.applyAxisAngle(new THREE.Vector3(0, 1, 0), yaw * Math.PI / 180);
      hold.on = true; hold.lens = lens;
      hold.to.copy(centre).y -= drop;
      hold.at.copy(hold.to).addScaledVector(forward, dist).add(new THREE.Vector3(0, lift, 0));
      game.advance(0);
      return { at: hold.at.toArray(), to: hold.to.toArray() };
    },
    // Says a line of src/app/lines.js now, as a script's { type: 'say', line } would.
    say(name) { game.say(name); game.advance(0); return name; },
    // Where a world point is on the screen, in CSS pixels (the game's camera as last drawn), and whether it is in front.
    project(x, y, z) {
      const v = new THREE.Vector3(x, y, z).project(game.rig.camera), box = document.querySelector('canvas').getBoundingClientRect();
      return [(v.x + 1) / 2 * box.width, (1 - v.y) / 2 * box.height, v.z < 1];
    },
    // A lab shortcut into the run's state by a dotted path (enemies.0.hp, story.guardian.parts.shin_l.stage), to film
    // a phase without fighting to it. The recording starts again from here, as after fillDawn.
    set(path, value) {
      const run = game.run, keys = String(path).split('.'), last = keys.pop();
      const into = keys.reduce((at, key) => at?.[key], run);
      if (!into || typeof into !== 'object') throw new Error(`No place "${path}" in the run.`);
      into[last] = value;
      recorder = null;
      recordingFor(run);
      return value;
    },
    fillDawn() {
      // A lab shortcut to a full Dawn, as the third wave of the vigil gives it. The recording starts again from here,
      // so a replay never meets a charge its orders did not earn.
      const run = game.run;
      if (!run || !arsenalOn(run)) throw new Error('No place of the Keeper here: the Dawn lives in the vigil (?level=vigil).');
      arm(run);
      if (!has(run, 'dawn')) throw new Error('The Dawn was taken in this run.');
      run.story.charge = 1;
      recorder = null;
      recordingFor(run);
      game.advance(0);
      return run.story.charge;
    },
    takePower(name) {
      // A lab shortcut to a power the Hollow King took, as his fight does: its blows drop out, the Moves grey its rows.
      // The recording starts again from here, as after fillDawn.
      const run = game.run;
      if (!run || !arsenalOn(run)) throw new Error('No place of the Keeper here: the powers live in the vigil (?level=vigil).');
      if (!POWERS.includes(name)) throw new Error(`Unknown power "${name}". Known powers: ${POWERS.join(', ')}.`);
      arm(run);
      take(run, name, POWERS.indexOf(name), []);
      recorder = null;
      recordingFor(run);
      game.advance(0);
      return POWERS.filter(power => !has(run, power));
    },
    menuWait() {
      // main.js ignores menu input for 350 ms after a screen opens (onMenu, pick); one press must not be lost to it.
      if (game.state === 'playing' || game.state === 'prologue') return;
      for (let i = 0; i < 60 && game.now() - game.opened <= MENU_GUARD; i++) advance(1);
    },
    live(on) {
      held = !on;
      game.pace.restart();
      return !held;
    }
  };
  return {
    get held() { return held; },
    order: run => driving?.(run),
    // Sync before the sim can drop presses itself.
    stepping: run => recordingFor(run),
    stepped: (run, order, events) => record(run, events, r => r.order(run, order, events)),
    chose: (run, index, events) => record(run, events, r => r.choose(run, index, events))
  };
}
