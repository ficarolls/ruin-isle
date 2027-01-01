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
import { SHORE } from '../levels/isle/meadow/shore.js';
import { plan } from './orders.js';
import { FIGHTS } from './fights.js';
import { createRecorder } from './record.js';
import { ARTS, POWERS, arm, arsenalOn, has, heartsOf, take, taviOn } from '../arsenal.js';
import { addGuardian } from '../guardian.js';
import { addEnemy } from '../enemies.js';
import { floor } from '../levels/ground.js';
import { LEVELS } from '../levels/index.js';
import { HEARTH } from '../levels/isle/hearth/land.js';
import { script as caveScript } from '../levels/isle/cave/script.js';
import { BEAM } from '../levels/isle/cave/toys.js';
import { newVault } from '../levels/isle/cave/vault.js';
import { beginWinters } from '../levels/isle/terrace/winters.js';
import { HUNT_FROM } from '../hunt.js';
import { HOUSES } from '../levels/isle/hearth/village.js';
import { script as forestScript } from '../levels/isle/forest/script.js';
import { EMBER } from '../levels/isle/forest/land.js';
import { BOUNDS as FOREST_BOX, ELDER, GIANTS, ROOT_MASS, rampAt } from '../levels/isle/forest/land.js';
import './trial.js';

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

// The forest as it hides the hero from the eye: the trunks at their true radius (the giants, the great tree, the Elder),
// the land as isle-wood's picture draws it (its grid, 1 m at the riddle), and the drawn walk-up root over its ramp.
const TRUNKS = [...GIANTS.map(([x, z, r]) => ({ x, z, r })), ROOT_MASS, ELDER];
// The drawn land comes from the forest's view (forestView.drawn): the lab page holds no second copy of three.
let drawnLand = () => null;
const inForestSolid = (x, y, z) => {
  if (TRUNKS.some(t => (x - t.x) ** 2 + (z - t.z) ** 2 < t.r * t.r)) return true;
  if (!(x >= FOREST_BOX.x0 && x <= FOREST_BOX.x1 && z >= FOREST_BOX.z0 && z <= -160)) return false;
  if (y < (drawnLand(x, z) ?? -Infinity)) return true;
  const top = rampAt(x, z);
  return top !== null && y < top && y > top - 3.2;
};

function screenOf(game) {
  const boss = document.getElementById('boss'), fill = boss?.querySelector('#boss-fill');
  const part = fill && Number(fill.style.transform.match(/^scaleX\(([^)]+)\)$/)?.[1]);
  // The spoken line on screen (screens.js caption): a player reads it; the words must say it too.
  const caption = document.getElementById('caption'), said = caption?.classList.contains('on') && textOf(caption.querySelector('#caption-said') ?? caption);
  return {
    spoken: said ? `${textOf(caption.querySelector('#caption-who') ?? caption) || 'Someone'} says: "${said}"` : '',
    scene: game.scene?.kind,
    headings: seen('h1, h2, h3, h4, h5, h6, [role="heading"]').map(nameOf),
    hints: seen('.hint, #label, [role="status"], [role="alert"]').map(textOf).map(s => s.replace(/\bWASD\b/g, 'W A S D')),
    buttons: seen(buttons).map(el => `${el === document.activeElement ? '[focused] ' : ''}${nameOf(el)}`),
    boss: !boss?.hidden && visible(boss) ? `${textOf(boss)} bar${Number.isFinite(part) ? ' ' + Math.round(part * 100) + '%' : ''}${boss.classList.contains('open') ? ' (open to attack)' : ''}` : ''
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
  // tools/play.py `do`: the way the keys mean, taken from the picture when the command begins and held to its end
  // (a turn the command orders takes it afresh); null: the game's own rule (main.js heldYaw).
  let wayHold = null;
  let recorder, recordingRun;
  const log = [];
  /** Puts Tavi at a spot of a level of parts with powers and waiting foes; the recording starts again from here. */
  // `over`: metres over the floor there, in the air (to drop or glide onto a place: a roof, a deck).
  function place(run, { at = null, face = null, powers = [], foes = [], over = 0 } = {}) {
    arm(run);
    for (const name of Object.keys(run.powers)) run.powers[name] = powers.includes(name);
    const { hero } = run;
    if (at) {
      // `at.y`: the floor at or under that height (a room under its roof), else the highest.
      const under = floor(run, at.x, at.z, at.y ?? 99), y = under?.y ?? hero.y;
      Object.assign(hero, { x: at.x, z: at.z, y, px: at.x, pz: at.z, py: y, top: y, on: under?.id ?? 0, air: 0, vy: 0,
        safe: { x: at.x, z: at.z, y, support: under?.id ?? 0 } });
      if (over > 0) Object.assign(hero, { y: y + over, py: y + over, top: y + over, air: 1 });
    }
    if (face) Object.assign(hero, { fx: face.fx, fz: face.fz });
    // A clean start: no blade still lit from before, no blow half done, no press waiting.
    Object.assign(hero, { litUntil: 0, state: 'move', stateTick: 0, move: null });
    run.buffer = { ...run.buffer, strike: false, dash: false, jump: false };
    const ids = foes.map(([type, x, z, state = 'move']) => addEnemy(run, type, { x, z }, state, []).id);
    recorder = null;
    recordingFor(run);
    game.view?.reset?.(run);
    game.advance(0);
    return { x: hero.x, z: hero.z, foes: ids };
  }

  // First obstacle on the ray from his chest through the eye, out to twelve metres.
  function eyeWhy(run, eye) {
    const place = game.view?.stage?.camera, parts = game.view?.stage?.parts ?? [];
    if (!place?.blocked) return null;
    const from = new THREE.Vector3(run.hero.x, run.hero.y + 1.35, run.hero.z), way = eye.position.clone().sub(from).normalize();
    for (let d = .4; d < 12; d += .3) {
      const p = from.clone().addScaledVector(way, d), why = place.blocked(p.x, p.y, p.z, run);
      if (!why) continue;
      const who = why === 'eyeBlock' ? parts.filter(v => v.eyeBlock?.(p.x, p.y, p.z, run)).map(v => v.name).join('+') : '';
      return `${why}${who ? ':' + who : ''} at ${d.toFixed(1)} m (${p.x.toFixed(1)}, ${p.y.toFixed(1)}, ${p.z.toFixed(1)})`;
    }
    return 'free';
  }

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
    const { BOTS: FIGHTERS, LAB_BOTS, newMemory } = await import('./bots.js');
    const BOTS = { ...FIGHTERS, ...LAB_BOTS };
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
    /** Every shader program the renderer holds (id, name, times used): a new id after a moment was linked there. */
    programs: () => game.view.programs(),
    /** Counts of what the renderer holds: programs, geometries, textures. */
    held: () => game.view.held(),
    surfaces: (points, how) => game.view.surfaces(points, how),
    // The sleeper's back is moving ground. Only his visible turf can support a rider.
    boardSurfaces(points) {
      const run = game.run, story = run.story;
      if (story?.antler?.mode !== 'sleep') return points.map(() => null);
      const id = story.board.id, group = game.view.stage.group, meshes = [];
      group.updateMatrixWorld(true);
      group.traverseVisible(o => {
        if (!o.isSkinnedMesh || o.userData.boardSurface !== id || !o.material.visible || o.userData.isShadowTwin) return;
        o.computeBoundingSphere(); // Cached bounds may belong to an earlier pose.
        meshes.push(o);
      });
      const ray = new THREE.Raycaster(new THREE.Vector3(), new THREE.Vector3(0, -1, 0), 0, 1.2);
      return points.map(([x, z, y]) => {
        if (floor(run, x, z, y)?.id !== id) return null;
        ray.ray.origin.set(x, y + .6, z);
        return ray.intersectObjects(meshes, false)[0]?.point.y ?? null;
      });
    },
    find: name => game.view.find(name),
    /** How much of the hero the eye truly sees (the depth test): { seen, whole } pixels of a 160x90 picture. */
    heroSeen: () => game.view.heroSeen(),
    drawnAt: (points, options) => game.view.drawnAt(points, options),
    /** Lab only: every object of the stage with this name taken out of the picture (check.py ground's control). */
    unshow(name) { let n = 0; game.view?.stage?.group?.traverse(o => { if (o.name === name) { o.visible = false; n++; } }); return n; },
    /** Leaves the draws whose path contains `part` (or `#materialId`) out of the picture, to find what is what; '' ends it. */
    hide: part => game.view.hideDraws(part),
    /** The lighter shadow bodies: `shadows()` lists them, `shadows(false)` gives every body its own shadow back. */
    shadows(on) { const list = game.view.twins(on); game.advance(0); return list; },
    // three.js comes in only when a cast model is asked for: the game warns of a second copy otherwise.
    cast: async spec => (await import('./cast.js')).showCast(game, spec),
    // The shore's walls of water measured before the shore is built (src/lab/walls.js): __lab.walls({ step, view }).
    walls: async spec => (await import('./walls.js')).showWalls(game, spec),
    // The shore's views for its frames (src/lab/shoreview.js): __lab.shoreAt({ view: 'road' }).
    holdWay: on => { wayHold = on ? { yaw: game.rig.heading ?? game.rig.yaw, turns: game.rig.turns } : null; return !!on; },
    shoreAt: async spec => (await import('./shoreview.js')).shoreAt(window.__lab, game, spec),
    // The wreck coast by hand (tools/play.py shore [place]): the meadow lit, the first hour, then a place to begin a
    // leg at: road (the village's north road), rim (the road's end), deck (the bells), bar (the floater's ramp foot),
    // ledge (off the floater's bow), hole (its rim). Away from the road the sea is set as the leg wants it.
    shoreRoad: place => {
      const lab = window.__lab, at = {
        road: [6, -300, 0, -1], rim: [18, -332.5, .3, -1], deck: [25.25, -352.5, 0, -1], bar: [41, -384, 0, -1],
        ledge: [42, -421, -1, -.2], hole: [-24, -440, -1, 0]
      }[place ?? 'road'];
      if (!at) throw new Error('Places: road, rim, deck, bar, ledge, hole');
      lab.court('hearth'); lab.lit(['meadow']); lab.hour(1); lab.advance(60);
      lab.stand({ at: { x: at[0], z: at[1] }, face: { fx: at[2], fz: at[3] } });
      // The spear in hand, as the shore's walks are measured (the court's start leaves the sword in hand).
      game.run.powers.spear = true;
      game.run.hero.weapon = 'spear';
      return { x: game.run.hero.x, z: game.run.hero.z, part: game.run.part };
    },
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
    tavi(stage = 0, { powers = ['spear', 'flame', 'hammer', 'dawn'].slice(0, stage), charge = 1, face = null } = {}) {
      // A lab shortcut to Tavi after `stage` fires on the isle: the powers of as many places, the arts of as many
      // memories, the Dawn as full as asked. For pictures of his growth; the recording starts again from here.
      const run = game.run;
      if (!run || !taviOn(run)) throw new Error('Tavi grows on the isle only (?level=yard&lab, or ?level=isle).');
      arm(run);
      run.lit = ['meadow', 'forest', 'cave', 'shore'].slice(0, stage);
      for (const name of Object.keys(run.powers)) run.powers[name] = powers.includes(name);
      ARTS.forEach((art, i) => { run.arts[art] = stage > i; });
      run.charge = charge;
      run.hero.maxHearts = run.hero.hearts = heartsOf(run);
      // face: { fx, fz } turns him, so a picture shows his front.
      if (face) Object.assign(run.hero, { fx: face.fx, fz: face.fz });
      recorder = null;
      recordingFor(run);
      game.advance(0);
      return { lit: run.lit.length, powers: run.powers, arts: run.arts };
    },
    trial() {
      // The plain test guardian of three parts, 7 m in front of Tavi: for pictures and hands-on tries of the fight.
      const run = game.run;
      if (!run || run.level !== 'yard') throw new Error('The trial stands in the yard only (?level=yard&lab).');
      const { hero } = run, e = addGuardian(run, 'trial', { x: hero.x + hero.fx * 7, z: hero.z + hero.fz * 7, y: hero.y }, []);
      recorder = null;
      recordingFor(run);
      game.advance(0);
      return e.id;
    },
    /** The meadow's court on the isle with one of its fights: 'watcher', 'wave-1' or 'wave-2' (as src/lab/fights.js);
     *  'won' (the Watcher just beaten), 'bowl', 'memory', 'flight', 'hearth' (landed, before the square's end). */
    /** The forest after the meadow's fire, spear in hand (isle-forest): 'entry' (the Hearth's edge), 'hall', 'riddle',
     *  'ember' (the ring burnt open), 'glade' (flame held), 'rise' (three torches lit, on his back by the fourth),
     *  'fight' (his first part, on his back). */
    forest(kind = 'hall') {
      const run = game.run;
      if (!run || run.level !== 'isle') throw new Error('The forest is on the isle (?level=isle&lab).');
      if (run.tale) run.tale.phase = 'isle';
      run.lit = ['meadow'];
      if (run.part !== 'forest') LEVELS.isle.goTo(run, 'forest', []);
      run.enemies = [];
      run.marks = [];
      // Each scene starts from a fresh forest: its notes new, its lasting things whole, its fires out.
      run.story = forestScript.story(run);
      const w = run.world;
      if (w) {
        for (const id of Object.keys(w.fallen)) if (id >= 2000 && id < 3000) delete w.fallen[id];
        w.broken = w.broken.filter(id => id < 2000 || id >= 3000);
        w.cells = { burning: [], spent: {}, wet: {} };
        for (const id of Object.keys(w.toys)) if (id >= 2000 && id < 3000) delete w.toys[id];
        w.rev++;
      }
      run.stepName = 'wood';
      // 'lit': the hall after the forest's fire, in its colours (for pictures of the place as it lives).
      if (kind === 'lit') { run.lit = ['meadow', 'forest']; kind = 'hall'; }
      const spots = { entry: [-90, -217], hall: [-122, -222], riddle: [-117, -203.5], ember: [EMBER.x + 6, EMBER.z], glade: [-168, -226], river: [-136, -262],
        // isle-wood: the riddle's bank by the torch, 06's frame (the water, the dead tree, the burning tree, the root mass).
        bank: [-127, -203.5] };
      const s = run.story, powers = ['spear', ...['glade', 'rise', 'fight'].includes(kind) ? ['flame'] : []];
      if (['ember', 'glade', 'rise', 'fight'].includes(kind)) {
        s.ring = true;
        // The ring of thorns burnt open, as the riddle leaves it.
        if (run.world) { for (let id = 2060; id <= 2071; id++) if (!run.world.broken.includes(id)) run.world.broken.push(id); run.world.rev++; }
      }
      if (['glade', 'rise', 'fight'].includes(kind)) s.flame = 'taken';
      // 'healed': after his fight, lying in his bed with the forest's fire on his back, his moss warm.
      if (kind === 'healed') {
        Object.assign(s, { ring: true, flame: 'taken', torches: [true, true, true, true], fight: { won: true } });
        Object.assign(s.antler, { mode: 'rest', clip: 'Rest', since: run.tick });
        s.board.fixed = true;
        run.lit = ['meadow', 'forest'];
        const p = s.board.pose;
        return place(run, { at: { x: p.x + 14, z: p.z + 6 }, face: { fx: -1, fz: -.4 }, powers: ['spear', 'flame'] });
      }
      if (kind === 'rise' || kind === 'fight') {
        s.torches = [true, true, true, kind === 'fight'];
        const p = s.board.pose;
        const r = place(run, { at: { x: p.x - Math.cos(p.yaw) * 5, z: p.z - Math.sin(p.yaw) * 5 }, face: { fx: Math.cos(p.yaw), fz: Math.sin(p.yaw) }, powers });
        return r;
      }
      const [x, z] = spots[kind] ?? spots.hall;
      return place(run, { at: { x, z }, face: { fx: -1, fz: 0 }, powers });
    },
    /**
     * Lab (isle-hunt): the King's hand held still in a pose, 'open' (a reach coming down), 'claws' (stalking), 'fist'
     * (closed on what it took) or 'burnt' (thrown back by the Ward, its fire nearly out), beside a house of the Hearth
     * (HOUSES[house]) with Tavi near it, the hunt's dark over all.
     * `shot`: a held eye on the three (false: the game's own eye). Nothing ticks here; the next advance runs the rules.
     */
    hand(pose = 'claws', { house = 6, shot = true, far = false, lens = 55 } = {}) {
      const run = game.run;
      if (!run || run.level !== 'isle' || !run.tale) throw new Error('The hand hunts on the isle (?level=isle&lab).');
      const phase = { open: 'reach', claws: 'stalk', fist: 'take', burnt: 'recoil' }[pose];
      if (!phase) throw new Error(`Unknown pose "${pose}": open, claws, fist or burnt.`);
      const H = HOUSES[house], out = Math.hypot(H.x - HEARTH.x, H.z - HEARTH.z) || 1;
      const ox = (H.x - HEARTH.x) / out, oz = (H.z - HEARTH.z) / out;
      // Tavi outside the house, a step off its wall; the palm beyond him, out from the square.
      const tavi = { x: H.x + ox * 9 + oz * 4, z: H.z + oz * 9 - ox * 4 };
      const palm = { x: H.x + ox * 13 - oz * 6, z: H.z + oz * 13 + ox * 6 };
      place(run, { at: tavi, face: { fx: -ox, fz: -oz }, powers: ['spear', 'flame'] });
      run.status = 'play';
      run.hero.hearts = run.hero.maxHearts;
      run.lit = ['meadow', 'forest'];
      Object.assign(run.tale, { phase: 'isle', memory: null, hunt: 'active', huntFrom: 'forest' });
      const t = run.tuning.hunt, h = { open: 2.5, claws: t.over, fist: 0, burnt: 3 }[pose];
      run.hunt = { phase, t: { open: t.reach - 6, claws: 10, fist: 32, burnt: 8 }[pose], tick: 300, hand: { ...palm, h, vx: 0, vz: 0 },
        aim: pose === 'open' ? { ...palm } : null, lockedFrom: { ...palm, h: t.over + 4 }, taken: pose === 'fist' ? { ...palm } : null,
        glow: { head: null, rolled: false }, passed: 0, snags: [], held: 0, reaches: 0, legCatches: {}, tries: 0, from: 'forest', caught: false, led: null, said: true, still: 300 };
      game.view.setHourOverride(null, run);
      if (shot) {
        // From the open side, low, so the hand stands over the house's roof and Tavi under it; `far`: from the circle of
        // light across the square, to see its sleeve go up into the storm.
        const mx = (H.x + tavi.x + palm.x) / 3, mz = (H.z + tavi.z + palm.z) / 3;
        game.rig.hold.on = true; game.rig.hold.lens = far ? 62 : lens;
        if (far) {
          game.rig.hold.at.set(HEARTH.x + oz * 8, run.hero.y + 3, HEARTH.z - ox * 8);
          game.rig.hold.to.set(palm.x, run.hero.y + 16, palm.z);
        } else {
          game.rig.hold.at.set(mx + ox * 34 - oz * 12, run.hero.y + 2.5, mz + oz * 34 + ox * 12);
          game.rig.hold.to.set(mx, run.hero.y + 8, mz);
        }
      } else game.rig.hold.on = false;
      game.advance(0);
      return { pose, phase, house: H.kind, tavi, palm };
    },
    /**
     * Lab (isle-hunt): a hunt player of src/lab/hunt.js ('walker', 'clumsy', 'runner') runs the hunt from the forest's
     * bank (court hunt) in live pictures, one drawn each tick. For every warning (phase reach, its ticks 0..40): where he
     * was (forest, field, village), and in how many ticks some part of the palm's shadow (its palm or fingers) and some
     * part of the hand stood in the frame.
     * `stop` ({ phase, t, field }) ends the run there, for a look at what the player's eye sees.
     */
    async huntWatch(style = 'walker', { ticks = 3600, stop = null } = {}) {
      if (!held) throw new Error('Pause live play before running the hunt.');
      const { huntBot } = await import('./hunt.js');
      game.rig.hold.on = false;
      window.__lab.court('hunt');
      const bot = huntBot(style), picture = globalThis.__huntPicture, eye = game.rig.camera, v = new THREE.Vector3();
      const framed = p => { v.copy(p).project(eye); return Math.abs(v.z) <= 1 && Math.abs(v.x) <= 1 && Math.abs(v.y) <= 1; };
      const where = h => h.x < -74 ? 'forest' : h.x < -26 ? 'field' : 'village';
      const warnings = [];
      let now = null, frames = 0;
      driving = () => bot(game.run);
      try {
        for (; frames < ticks; frames++) {
          game.advance(FRAME, true);
          const run = game.run, h = run.hunt;
          if (run.tale?.hunt === 'done') break;
          if (h?.phase === 'reach' && h.t <= 40) {
            const key = `${h.tries}:${h.tick - h.t}`;
            if (now?.key !== key) warnings.push(now = { key, at: run.tick, where: where(run.hero), ticks: 0, shadow: 0, hand: 0 });
            now.ticks++;
            if (picture.shadowPoints().some(framed)) now.shadow++;
            // Where the shadow and he stand in the picture (x, y from -1 to 1) at three ticks of it, to see why it was missed.
            if (h.t % 12 === 6) { const at = p => (v.copy(p).project(eye), [+v.x.toFixed(2), +v.y.toFixed(2)]); (now.seen ??= []).push({ t: h.t, shadow: at(picture.shadow), hero: at(new THREE.Vector3(run.hero.x, run.hero.y + 1, run.hero.z)), palm: at(picture.hand()[0]), aside: +(game.rig.heading - game.rig.yaw).toFixed(2), eye: +eye.position.distanceTo(new THREE.Vector3(run.hero.x, run.hero.y + 1, run.hero.z)).toFixed(1), why: eyeWhy(run, eye) }); }
            if (picture.hand().some(framed)) now.hand++;
          }
          if (stop && h && h.phase === stop.phase && h.t >= (stop.t ?? 0) && (!stop.field || where(run.hero) === 'field')) break;
          if (frames % 60 === 59) await new Promise(resolve => setTimeout(resolve, 0));
        }
      } finally {
        driving = null;
        game.advance(0);
      }
      const run = game.run;
      return { style, frames, done: run.tale?.hunt === 'done', tries: run.hunt?.tries ?? null, phase: run.hunt?.phase ?? null,
        warnings: warnings.map(({ key, ...w }) => w) };
    },
    /**
     * Lab (isle-hunt): the hunt's picture test. A hunt player of src/lab/hunt.js runs it in live pictures (one
     * drawn each tick), from the forest's bank (`from: 'bank'`, court hunt) or from the field (`from: 'field'`: begun
     * where he stands at x -60, z -212, as tools/hunt.mjs's field). Each tick the wrist, palm and five fingertips are
     * projected with the camera, the hand's share of the picture is counted, and the hero is checked against the depth of the world.
     *   stalk: ticks with all seven points in the frame;
     *   each warning (reach ticks 0..39): ticks with the palm and at least three tips in, the shadow in;
     *   every phase (stalk, warnings, lies: stuck, back: lift): ticks with more than 35 % covered (not counting the 6
     *   ticks round the slam), hero tests failed.
     * `stop` ({ phase, t }) ends it there. An optional capture(phase, t, reaches) can record a single continuous run.
     */
    async huntTest(style = 'walker', { from = 'bank', ticks = 3000, stop = null, capture = null } = {}) {
      if (!held) throw new Error('Pause live play before running the hunt.');
      const { huntBot } = await import('./hunt.js');
      game.rig.hold.on = false;
      window.__lab.court('hunt');
      const run0 = game.run;
      if (from === 'field') {
        place(run0, { at: { x: -60, z: -212 }, face: { fx: 1, fz: .3 }, powers: ['spear', 'flame'] });
        Object.assign(run0.tale, { hunt: 'active', huntFrom: 'forest' });
        run0.hunt = null;
      }
      const bot = huntBot(style), picture = globalThis.__huntPicture, eye = game.rig.camera, v = new THREE.Vector3();
      const framed = p => { v.copy(p).project(eye); return Math.abs(v.z) <= 1 && Math.abs(v.x) <= 1 && Math.abs(v.y) <= 1; };
      const road = [], obscured = [];
      let previousYaw = null, maxTurn = 0;
      const other = { ticks: 0, covered: 0, most: 0, hidden: 0, tested: 0 };
      const stalk = { ticks: 0, framed: 0, all: 0, covered: 0, most: 0, hidden: 0, tested: 0, seen: [] }, back = { ticks: 0, covered: 0, most: 0, hidden: 0, tested: 0 };
      const lies = { ticks: 0, covered: 0, most: 0, hidden: 0, tested: 0 };
      const warnings = [];
      let now = null, frames = 0;
      driving = () => bot(game.run);
      try {
        for (; frames < ticks; frames++) {
          game.advance(FRAME, true);
          const run = game.run, h = run.hunt;
          if (run.tale?.hunt === 'done') break;

          if (h && (h.phase === 'stalk' && h.t === 20 || Math.abs(run.hero.x + 72) < 2 && frames % 10 === 0)) {
            const hero = run.hero, p = picture.points()[1];
            road.push({ x: hero.x.toFixed(1), z: hero.z.toFixed(1), handY: (p.y - hero.y).toFixed(1),
              yaw: game.rig.yaw.toFixed(2), aside: (game.rig.heading - game.rig.yaw).toFixed(2),
              distance: eye.position.distanceTo(v.set(hero.x, hero.y + 1, hero.z)).toFixed(1), why: eyeWhy(run, eye) });
          }
          if (h && capture) await capture(h.phase, h.t, h.reaches);
          if (stop && h && h.phase === stop.phase && h.t >= (stop.t ?? 0)) break;
          if (!h || !picture?.shown) continue;
          const slam = h.phase === 'reach' && h.t >= 37 || h.phase === 'stuck' && h.t <= 2;
          const test = game.view.heroSeen(picture.skin), palm = test.palm;
          const cover = palm.seen / palm.pixels;
          // Keep the projection test separately. Count the pose only when at least three quarters
          // of its in-frame silhouette survives the depth test against crowns, roofs and rock.
          const clear = palm.whole > 0 && palm.seen >= .75 * palm.whole;
          if (h.phase === 'stalk' && h.t === 20) road.at(-1).palm = palm;
          const hidden = !test?.whole || test.seen / test.whole < .25;
          const yaw = game.rig.heading;
          if (previousYaw !== null) {
            const delta = yaw - previousYaw;
            maxTurn = Math.max(maxTurn, Math.abs(Math.atan2(Math.sin(delta), Math.cos(delta))));
          }
          previousYaw = yaw;
          if ((hidden || cover > .35 && !slam) && obscured.length < 100) {
            obscured.push({ phase: h.phase, t: h.t, x: +run.hero.x.toFixed(1), visible: test.seen, whole: test.whole,
              cover: +cover.toFixed(2), why: eyeWhy(run, eye) });
          }
          const note = row => {
            row.ticks++;
            if (cover > .35 && !slam) row.covered++;
            row.most = Math.max(row.most, +cover.toFixed(2));
            row.tested++;
            if (hidden) row.hidden++;
          };
          if (h.phase === 'stalk') {
            note(stalk);
            const pts = picture.points();
            if (pts.every(framed)) {
              stalk.framed++;
              if (clear) stalk.all++;
            }
            // Where the seven points stand (x, y from -1 to 1), now and then: to see which way a missed one went.
            if (h.t === 20 && stalk.seen.length < 6) stalk.seen.push(pts.map(p => (v.copy(p).project(eye), [+v.x.toFixed(2), +v.y.toFixed(2)])));
          } else if (h.phase === 'reach') {
            const key = `${h.tries}:${h.tick - h.t}`;
            if (now?.key !== key) warnings.push(now = { key, at: run.tick, x: Math.round(run.hero.x), ticks: 0, near: 0, framed: 0, shadow: 0, covered: 0, most: 0, hidden: 0, tested: 0 });
            const [, palm, ...tips] = picture.points();
            if (framed(palm) && tips.filter(framed).length >= 3) {
              now.framed++;
              if (clear) now.near++;
            }
            if (picture.shadowPoints().some(framed)) now.shadow++;
            note(now);
          } else if (h.phase === 'stuck') note(lies);
          else if (h.phase === 'lift') note(back);
          else note(other);
          if (frames % 60 === 59) await new Promise(resolve => setTimeout(resolve, 0));
        }
      } finally {
        driving = null;
        game.advance(0);
      }
      const run = game.run, share = (a, b) => b ? +(a / b).toFixed(2) : null;
      return { style, from, road, obscured, maxTurn: +(maxTurn * 180 / Math.PI).toFixed(2), frames, done: run.tale?.hunt === 'done', tries: run.hunt?.tries ?? null,
        stalk: { ...stalk, allShare: share(stalk.all, stalk.ticks) }, lies, back, other,
        warnings: warnings.map(({ key, ...w }) => w) };
    },
    court(kind = 'watcher') {
      const run = game.run;
      if (run && ['isle', 'summit'].includes(run.level) && ['summit-king', 'summit-halden'].includes(kind)) {
        Object.assign(run, FIGHTS[kind].setup({ seed: run.seed, tuning: run.tuning }));
        recorder = null;
        recordingFor(run);
        game.view?.reset?.(run);
        game.advance(0);
        return [];
      }
      if (!run || run.level !== 'isle') throw new Error('The court is on the isle (?level=isle&lab).');
      run.enemies = [];
      run.marks = [];
      if (kind === 'summit') {
        run.stepName = 'free';
        run.story.bowl = 'lit';
        run.lit = ['meadow', 'forest', 'cave', 'shore'];
        for (const name of run.lit) run.parts[name].done = true;
        Object.assign(run.tale, { phase: 'bridge', hunt: 'done', huntFrom: 'forest', mended: true });
        Object.assign(run.arts, { counter: true, plunge: true, finish: true });
        run.friends.nib = 'gone';
        LEVELS.isle.goTo(run, 'hearth', []);
        return place(run, { at: { x: -58, z: -247 }, face: { fx: 0, fz: -1 }, powers: Object.keys(run.powers) });
      }
      // (the meadow's gates: the Hearth's doors stay shut, each opens to its own action)
      for (const c of LEVELS.isle.colliders) if (c.gate && c.gate !== 'breach' && !c.gate.startsWith('door-')) run.gates[c.gate] = 'open';
      // After the fight (the memory, the flight, the bowl) the Watcher has thrown the west wall down and swept its
      // heap away, as in the real course: the pictures show the breach open.
      if (['memory', 'flight', 'bowl', 'hearth'].includes(kind)) Object.assign(run.gates, { breach: 'open', heap: 'open' });
      // As in the real course: the court begins only once the small chest is open, and its far gate stays shut until
      // the fire is lit (a player set here found the chest still shut and nothing to say why).
      if (run.story.chests) run.story.chests.small = 'open';
      if (!['memory', 'flight', 'bowl', 'hearth'].includes(kind) && run.gates.far !== undefined) run.gates.far = 'shut';
      if (kind === 'memory') {
        // The fire lit and its film over: memory 1 begins on the next tick (the terrace, Orrin).
        const bowl = LEVELS.isle.parts.find(p => p.name === 'meadow').anchors.find(p => p.y === 46);
        place(run, { at: { x: bowl.x, z: bowl.z }, face: { fx: 0, fz: -1 }, powers: ['spear'] });
        if (run.tale) Object.assign(run.tale, { phase: 'isle', memory: 1 });
        run.lit = ['meadow'];
        Object.assign(run.story, { bowl: 'lit' });
        run.stepName = 'free';
        recorder = null;
        recordingFor(run);
        game.view?.reset?.(run);
        game.advance(0);
        return [];
      }
      if (kind === 'hunt') {
        // The hunt owed after memory 2 in the forest (isle-hunt): Tavi in the hall a step before its line, facing the way out.
        const from = HUNT_FROM.forest.line;
        place(run, { at: { x: from.x - 6, z: from.z }, face: { fx: 1, fz: 0 }, powers: ['spear', 'flame'] });
        run.lit = ['meadow', 'forest'];
        run.arts = { ...(run.arts ?? {}), counter: true, plunge: true };
        for (const p of run.lit) (run.parts[p] ??= { step: null, stepTick: 0, story: {}, gates: {}, anchor: null }).done = true;
        if (run.tale) Object.assign(run.tale, { phase: 'isle', memory: null, hunt: 'pending', huntFrom: 'forest' });
        run.hunt = null;
        recorder = null;
        recordingFor(run);
        game.view?.reset?.(run);
        game.advance(0);
        return [];
      }
      if (kind === 'winters') {
        // Memory 2 (isle-hunt): two fires lit, the second's memory owed, begun at once.
        // In the forest's hall on its road, as after its fire: back there after the memory, the hunt owed on the way out.
        const from = HUNT_FROM.forest.points[0];
        place(run, { at: { x: from.x, z: from.z }, face: { fx: from.fx, fz: from.fz }, powers: ['spear', 'flame'] });
        run.lit = ['meadow', 'forest'];
        for (const p of run.lit) (run.parts[p] ??= { step: null, stepTick: 0, story: {}, gates: {}, anchor: null }).done = true;
        run.arts = { ...(run.arts ?? {}), counter: true };
        if (run.tale) Object.assign(run.tale, { phase: 'isle', memory: 2 });
        const events = [];
        beginWinters(run, events);
        recorder = null;
        recordingFor(run);
        game.view?.reset?.(run);
        game.advance(0);
        return events.map(e => e.type);
      }
      if (kind === 'flight') {
        // The memory behind, Flick's "Jump." said: on the crag's top facing the Hearth, the cloak ready.
        const bowl = LEVELS.isle.parts.find(p => p.name === 'meadow').anchors.find(p => p.y === 46);
        const d = Math.hypot(bowl.x, 180 + bowl.z);
        place(run, { at: { x: bowl.x, z: bowl.z }, face: { fx: -bowl.x / d, fz: (-180 - bowl.z) / d }, powers: ['spear'] });
        if (run.tale) Object.assign(run.tale, { phase: 'isle', memory: 0 });
        run.lit = ['meadow'];
        run.arts = { ...(run.arts ?? {}), counter: true };
        Object.assign(run.story, { bowl: 'lit', jumpTold: true, flown: false });
        run.stepName = 'free';
        recorder = null;
        recordingFor(run);
        game.view?.reset?.(run);
        game.advance(0);
        return [];
      }
      if (kind === 'hearth') {
        // The first flight behind: on the Hearth's ground 17 m south of its square's middle (2 m short of its edge), facing it; the next steps
        // north bring the square's end (Flick's line, the chapter's card).
        place(run, { at: { x: HEARTH.x, z: HEARTH.z + 17 }, face: { fx: 0, fz: -1 }, powers: ['spear'] });
        if (run.tale) Object.assign(run.tale, { phase: 'isle', memory: 0 });
        run.lit = ['meadow'];
        run.arts = { ...(run.arts ?? {}), counter: true };
        Object.assign(run.story, { bowl: 'lit', jumpTold: true, flown: true });
        run.stepName = 'free';
        recorder = null;
        recordingFor(run);
        game.view?.reset?.(run);
        game.advance(0);
        return [];
      }
      if (kind === 'bowl') {
        // On the crag's top by the cold bowl, the Watcher awake: the fire takes on the next tick (Flick's words done).
        const bowl = LEVELS.isle.parts.find(p => p.name === 'meadow').anchors.find(p => p.y === 46);
        place(run, { at: { x: bowl.x, z: bowl.z }, face: { fx: 0, fz: -1 }, powers: ['spear'] });
        Object.assign(run.story, { bowl: 'words', bowlTick: 1e6 });
        // Flick is found: the shore's scene is behind (story.js `found`), so the bowl takes his fire.
        if (run.tale) run.tale.phase = 'isle';
        run.stepName = 'free';
        recorder = null;
        recordingFor(run);
        game.view?.reset?.(run);
        game.advance(0);
        return [];
      }
      place(run, { at: { x: 0, z: kind === 'watcher' || kind === 'won' ? -16 : -14 }, face: { fx: 0, fz: -1 }, powers: ['spear'] });
      if (kind === 'watcher' || kind === 'won') {
        run.stepName = 'watcher';
        LEVELS.isle.setup(run, 'watcher', []);
        if (kind === 'won') {
          // His last part beaten this tick: the west wall down and its heap on the ledge, he wakes as a friend (the
          // next tick ends the fight; then his kneel, his walk to the heap, the sweep and the eye's way up).
          const e = run.enemies.find(foe => foe.id === run.story.watcher);
          if (e) Object.assign(e, { state: 'awake', stateTick: 0, hp: 0 });
          Object.assign(run.gates, { breach: 'open', heap: 'shut' });
          run.gateTick.heap = 0;
        }
      } else {
        run.stepName = 'court';
        run.story.wave = 0;
        LEVELS.isle.setup(run, 'court', []);
        if (kind === 'wave-2') { run.enemies = []; run.story.wave = 1; run.story.stageAt = run.tick + 1; }
      }
      recorder = null;
      recordingFor(run);
      game.view?.reset?.(run);
      game.advance(0);
      return run.enemies.map(e => ({ id: e.id, type: e.type, guard: e.guard }));
    },
    /** A fixed eye for pictures of a place: at [x, y, z] looking to [x, y, z] with a lens; `eye()` gives the game's eye back. */
    eye(at, to, lens = 48) {
      const shot = game.rig.shot;
      if (!at) { shot.on = 0; shot.free = false; return null; }
      shot.at.set(...at); shot.to.set(...to); shot.lens = lens; shot.on = 1; shot.free = true;
      game.advance(0);
      return { at, to, lens };
    },
    /** Lab: a gate of the current part set (`'open'`, `'shut'`), for pictures of what it hides (the Hearth's doors). */
    gate(name, value = 'open') { game.run.gates[name] = value; game.advance(0); return game.run.gates[name]; },
    /** Lab: the fires lit, in order (the Hearth's looks follow `run.lit`), and the Hearth's camp fire with them. */
    lit(parts = [], { kindled = parts.length > 0 } = {}) {
      const run = game.run;
      run.lit = [...parts];
      const hearth = run.part === 'hearth' ? run.story : run.parts?.hearth?.story;
      // `kindled: false`: the fires lit, the Hearth's camp fire not yet (the village waiting for him).
      if (hearth) hearth.kindled = kindled;
      game.advance(0);
      return run.lit;
    },
    /** Lab: put the isle in hour 0–5 for a picture. null gives the run its own hour back. */
    hour(n) {
      if (n !== null && (!Number.isInteger(n) || n < 0 || n > 5)) throw new RangeError('Hour must be 0–5 or null.');
      game.view.setHourOverride(n, game.run);
      game.advance(0);
      return n;
    },
    /**
     * Where the eye stands against the forest, now: the camera and the hero, whether the forest's own eye rule
     * (forestView.eyeBlock) holds the camera's point, and whether the line from the camera to his chest (1.2 m up)
     * passes through a trunk or under the drawn land; whether his chest is in the frame and the ground under his feet is
     * seen (framed, nothing between); the eye's `near` and the guardian in his fight. `film`: a scene's eye, not play's.
     */
    sight() {
      const run = game.run, c = game.rig.camera.position, h = run?.hero;
      if (!h) return null;
      const forest = game.view?.stage?.parts?.find(v => v.name === 'forest');
      if (forest?.drawn) drawnLand = forest.drawn;
      const chest = { x: h.x, y: h.y + 1.2, z: h.z }, d = Math.hypot(chest.x - c.x, chest.y - c.y, chest.z - c.z);
      const blocked = to => {
        const d = Math.hypot(to.x - c.x, to.y - c.y, to.z - c.z);
        for (let s = .2; s < d - .3; s += .2) {
          const f = s / d;
          if (inForestSolid(c.x + (to.x - c.x) * f, c.y + (to.y - c.y) * f, c.z + (to.z - c.z) * f)) return true;
        }
        return false;
      };
      // In the picture: in front of the eye and inside the frame (a little margin for the HUD's edges).
      const framed = to => { const p = c.clone().set(to.x, to.y, to.z).project(game.rig.camera); return p.z < 1 && Math.abs(p.x) < .96 && Math.abs(p.y) < .96; };
      const hidden = blocked(chest);
      // The ground under his feet, where a foe's mark under him lands: seen when framed and no trunk or land between.
      // At the ankle: the drawn land's 2 m grid stands up to .3 m off the rules' land between its points.
      const feet = { x: h.x, y: h.y + .3, z: h.z };
      const r = n => Math.round(n * 100) / 100;
      const foe = run.enemies?.find(e => e.guardian && !['sleep', 'awake'].includes(e.state));
      // The share of the picture seen through a great foe (light.js SEE): its window, a disc of 1.4 m round the hero,
      // where his body (a capsule along his length, the story's board) crosses the line from the eye to the hero.
      let through = 0, between = false;
      const w = game.rig.under ?? 0, board = run.story?.board;
      // On the ground only: on his back the hero stands on him, not behind him.
      if (foe && h.y - (foe.y ?? 0) < (foe.tall ?? 6) * .4) {
        const yaw = board?.pose?.yaw ?? 0, half = board?.hl ?? foe.radius, ax = Math.cos(yaw), az = Math.sin(yaw);
        const a = { x: (board?.pose?.x ?? foe.x) - ax * half, z: (board?.pose?.z ?? foe.z) - az * half }, b = { x: a.x + ax * 2 * half, z: a.z + az * 2 * half };
        // Nearest approach of the two segments in the ground plane, sampled (the eye's line ends a step short of the hero).
        // Under his belly (BELLY of his height) the line passes between his legs, not through him.
        const belly = (foe.y ?? 0) + (foe.tall ?? 6) * .45;
        for (let i = 0; i <= 20 && !between; i++) {
          const t = i / 20 * .92, px = c.x + (chest.x - c.x) * t, pz = c.z + (chest.z - c.z) * t, py = c.y + (chest.y - c.y) * t;
          const u = Math.max(0, Math.min(1, ((px - a.x) * (b.x - a.x) + (pz - a.z) * (b.z - a.z)) / (4 * half * half || 1)));
          between = py > belly && Math.hypot(px - (a.x + (b.x - a.x) * u), pz - (a.z + (b.z - a.z) * u)) < foe.radius;
        }
        if (between && w > .01) {
          const cam = game.rig.camera, d = Math.hypot(chest.x - c.x, chest.y - c.y, chest.z - c.z), px = 1.4 / d / Math.tan(cam.fov * Math.PI / 360);
          through = Math.min(1, Math.PI * px * px / (4 * cam.aspect)) * w;
        }
      }
      return { tick: run.tick, part: run.part, status: run.status, state: game.state, film: !!(run.film || game.scene),
        flameShot: run.part === 'forest' && run.story?.flame === 'scene' && game.rig.shot?.forest === 'flame',
        eye: [r(c.x), r(c.y), r(c.z)], hero: [r(h.x), r(h.y), r(h.z)], inside: !!forest?.eyeBlock(c.x, c.y, c.z), hidden,
        framed: framed(chest), feetSeen: framed(feet) && !blocked(feet), near: r(game.rig.near ?? 0), through: r(through), between,
        foe: foe ? { gap: r(Math.hypot(foe.x - h.x, foe.z - h.z) - foe.radius), state: foe.state, part: foe.part } : null };
    },
    /** Turns the eye as the player's hand does (radians): the wanderer's look round (check.py wander). */
    turnView(dx = 0, dy = 0) { game.rig.turn(dx, dy); return game.rig.yaw; },
    /** What closes a spot to the eye: from (x, y, z), the first drawn mesh within `reach` m in 16 ways round at the eye's
     *  usual slope, and straight up (isle-wood's probe of tight places). */
    around(x, y, z, reach = 4, slope = .3) {
      const out = [];
      for (let k = 0; k < 16; k++) {
        const a = k / 16 * 2 * Math.PI, c = Math.cos(slope);
        out.push([Math.round(a * 100) / 100, game.view.firstHit({ x, y, z }, { x: x + Math.sin(a) * c * reach, y: y + Math.sin(slope) * reach, z: z + Math.cos(a) * c * reach })]);
      }
      out.push(['up', game.view.firstHit({ x, y, z }, { x, y: y + reach, z })]);
      return out;
    },
    /** The first drawn mesh on the line a → b ({x, y, z}), both sides, and whether its face is met from behind. */
    hit: (a, b) => game.view.firstHit(a, b),
    /** The picture's way along the ground (from the camera itself) and the count of the hand's turns: the wander's jump gate. */
    viewWay() { const d = game.rig.camera.getWorldDirection(game.rig.camera.position.clone()); return { way: Math.atan2(d.x, d.z), d: [d.x, d.y, d.z], turns: game.rig.turns, settle: !!game.run?.settle, yaw: game.rig.yaw, shot: game.rig.shot?.on ?? 0, seen: { ...game.rig.seen } }; },
    /** The hero's hearts full again (the wanderer's walk is not a fight). */
    fillHearts() { const h = game.run?.hero; if (h) h.hearts = h.maxHearts; return h?.hearts ?? null; },
    /**
     * Whether something drawn stands within `reach` m before the eye (the forest's eye rule, the drawn land and its
     * things), sampled along its line of sight and round the eye itself: the blind-picture test's "nearer than 1.2 m".
     */
    eyeNear(reach = 1.2) {
      const run = game.run, cam = game.rig.camera, c = cam.position, forest = game.view?.stage?.parts?.find(v => v.name === 'forest');
      if (!run || !forest?.eyeBlock) return false;
      const d = c.clone(), v = c.clone();
      cam.getWorldDirection(d);
      for (let s = 0; s <= reach + 1e-6; s += reach / 6) {
        v.copy(c).addScaledVector(d, s);
        if (forest.eyeBlock(v.x, v.y, v.z, run) || forest.thingBlock?.(run, v.x, v.y, v.z)) return true;
      }
      return false;
    },
    /** What stops the eye behind the hero along its yaw (isle-wood's probe): at each distance, the forest's grid, its
     *  things, or free; and where the eye stands now. */
    eyeWhy() {
      const run = game.run, rig = game.rig, c = rig.camera.position, h = run?.hero, place = game.view?.stage?.camera;
      if (!h || !place?.blocked) return null;
      const r = n => Math.round(n * 100) / 100, chest = { x: h.x, y: h.y + 1.1, z: h.z };
      const dx = -Math.sin(rig.yaw), dz = -Math.cos(rig.yaw), py = h.y + 1.35;
      // The first refused sample on the follow line behind him (as clip() samples, from .4 m), and why.
      let first = null;
      for (let s = .4; s < 7.6 && !first; s += .3) {
        const why = place.blocked(h.x + dx * s, py + s * Math.sin(rig.pitch), h.z + dz * s, run);
        if (why) first = `${r(s)}:${why}`;
      }
      return { tick: run.tick, part: run.part, eye: [r(c.x), r(c.y), r(c.z)], hero: [r(h.x), r(h.y), r(h.z)], air: !!h.air,
        dist: r(Math.hypot(c.x - h.x, c.y - h.y - 1.35, c.z - h.z)), yaw: r(rig.yaw), pitch: r(rig.pitch),
        eyeWhy: place.blocked(c.x, c.y, c.z, run) || '', first, room: r(place.roomAt(h.x, h.z, dx, dz, 8, run)),
        seen: Object.fromEntries(Object.entries(rig.seen ?? {}).map(([k, v]) => [k, r(v)])), hit: game.view.firstHit(c, chest) };
    },
    /** Tavi stands at `at` {x, z} of any level of parts (the meadow's tower, the crag), as the yard command puts him. */
    /** The cave after the meadow's fire, spear in hand (isle-cave): 'mouth' (the arch), 'gallery' (under the roost),
     *  'crater' (by the hammer, not yet taken), 'tunnel' (the hammer won), 'lake' (the beam's south shore), 'beam' (the
     *  prisms turned, the dull crystal broken: the seal fills), 'door' (the seal open, in the antechamber), 'hall'
     *  (the Listener's hall, at its door), 'pocket' (in it, in a quiet pocket: she wakes), 'bell' (beside a bell's column
     *  in it, facing the bell; 'bellNear' the bell nearest her waking place), 'mine' (the upper mine). Each from a fresh cave: its notes new, its lasting things whole. */
    cave(kind = 'mouth') {
      const run = game.run;
      if (!run || run.level !== 'isle') throw new Error('The cave is on the isle (?level=isle&lab).');
      if (run.tale) run.tale.phase = 'isle';
      run.lit = ['meadow'];
      if (run.part !== 'cave') LEVELS.isle.goTo(run, 'cave', []);
      run.enemies = [];
      run.marks = [];
      run.story = caveScript.story(run);
      run.gates = {};
      const w = run.world;
      if (w) {
        for (const id of Object.keys(w.fallen)) if (id >= 3000 && id < 4000) delete w.fallen[id];
        w.broken = w.broken.filter(id => id < 3000 || id >= 4000);
        for (const id of Object.keys(w.toys)) if (id >= 3000 && id < 4000) delete w.toys[id];
        w.rev++;
      }
      run.stepName = 'dark';
      const spots = { road: [[44, -196], [.9, -.4]], mouth: [[98, -201.5], [.73, -.68]], gallery: [[146, -214], [1, 0]], crater: [[176, -231], [-.3, 1]], tunnel: [[168, -238], [-1, -.5]],
        lake: [[139, -246], [.15, -1]], beam: [[139, -246], [.15, -1]], ring: [[146, -211], [-.6, .8]], door: [[136, -292.5], [0, -1]], hall: [[134, -300], [-.3, -1]], pocket: [[123.84, -305.46], [.43, -.9]], bell: [[126.68, -304.6], [1, .03]], bellNear: [[121.4, -307.17], [-.64, -.76]], sun: [[136, -306], [-.8, -.6]], mine: [[192, -218], [0, 1]] };
      if (!spots[kind]) throw new Error(`Unknown place of the cave "${kind}". Known: ${Object.keys(spots).join(', ')}.`);
      const won = !['road', 'mouth', 'gallery', 'crater'].includes(kind);
      if (won) run.story.hammer = 'taken';
      if (won && w) { if (!w.broken.includes(3030)) w.broken.push(3030); w.rev++; }
      if (['beam', 'door', 'hall', 'pocket', 'bell', 'bellNear'].includes(kind) && w) {
        (w.toys[BEAM.a.id] ??= {}).turn = 2;
        (w.toys[BEAM.b.id] ??= {}).turn = 2;
        if (!w.broken.includes(BEAM.d.id)) w.broken.push(BEAM.d.id);
        w.rev++;
      }
      if (['door', 'hall', 'sun', 'pocket', 'bell', 'bellNear'].includes(kind)) { run.story.seal.open = true; run.gates.seal = true; }
      // 'sun': the same quiet hall as on loading a win.
      if (kind === 'sun') {
        run.story.vault = { ...newVault(), down: true };
        Object.assign(run.story.listener, { mode: 'healed', won: true });
        run.stepName = 'free';
      }
      const [[x, z], [fx, fz]] = spots[kind], d = Math.hypot(fx, fz);
      // The eye comes at once to the new place (camera.js settles on a warp), not across the isle.
      run.hero.warp = run.tick;
      return place(run, { at: { x, z, y: LEVELS.isle.land(x, z) + .1 }, face: { fx: fx / d, fz: fz / d }, powers: ['spear', ...won ? ['hammer'] : []] });
    },
    stand(options = {}) {
      const run = game.run;
      if (!run || !taviOn(run)) throw new Error('Tavi stands on a level of parts only (?level=isle or ?level=yard&lab).');
      return place(run, options);
    },
    /**
     * The isle's shore one tick before the shard trembles (scene 1, the first meeting with Flick): Tavi at `at` {x, z}
     * facing `face`, Flick not yet found. For pictures and films of the spark from any place of the cove.
     */
    shore(options = {}) {
      const run = game.run;
      if (!run || run.level !== 'isle' || run.part !== 'meadow') throw new Error('The shore is in the isle\'s meadow (?level=isle).');
      run.tale.phase = 'shore';
      const done = place(run, options);
      for (const key of ['shard', 'shardTick', 'shoreTick', 'shoreFrom', 'skipHeld', 'skipArmed']) delete run.story[key];
      run.story.shoreTick = SHORE.tremble - 1;
      game.advance(0);
      return done;
    },
    yard(options = {}) {
      // A lab shortcut to the toys' playground of the isle's yard (src/levels/isle/yard/toys.js): Tavi stands at
      // `at` {x, z} facing `face` {fx, fz} with `powers`; `foes` [[type, x, z, state]] wait there. For pictures and films;
      // the recording starts again from here.
      const run = game.run;
      if (!run || run.level !== 'yard') throw new Error('The playground is the yard (?level=yard&lab).');
      return place(run, options);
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
    // A live screenshot holds just this frame. Restarting the clock would add a
    // zero-duration step between two measured camera turns.
    holdFrame(on) { held = on; },
    live(on) {
      held = !on;
      game.pace.restart();
      return !held;
    },
    /** In live play, a bot of the lab steers in the player's place (`drive('chapter')`); `drive(null)` gives the keys back. */
    /** The leg of the game the whole-game bot is on (drive('hour')). */
    leg: () => driving?.memory?.at ?? null,
    async drive(name) {
      if (!name) { driving = null; return null; }
      // The whole game from the isle's shore to the free play after the credits: 'hour', or 'hour:cave,forest,shore', or from a save
      // at the start of a leg, 'hour:cave,forest,shore:1' (the leg of the second place).
      if (name.startsWith('hour')) {
        const { ORDERS, hourBot } = await import('./hour.js');
        const [, order, next] = name.split(':'), { play, memory } = hourBot(order?.split(',') ?? ORDERS[0], game.run.seed, next ? Number(next) : null);
        driving = () => play(game.run);
        driving.memory = memory;
        return name;
      }
      const { BOTS: FIGHTERS, LAB_BOTS, newMemory } = await import('./bots.js');
      const pick = { ...FIGHTERS, ...LAB_BOTS }[name];
      if (!pick) throw new Error(`Unknown bot ${name}`);
      const memory = newMemory(game.run.seed);
      driving = () => pick(game.run, memory);
      return name;
    }
  };
  return {
    get held() { return held; },
    order: run => driving?.(run),
    way: () => {
      if (!wayHold) return null;
      if (game.rig.turns !== wayHold.turns) Object.assign(wayHold, { yaw: game.rig.heading ?? game.rig.yaw, turns: game.rig.turns });
      return wayHold.yaw;
    },
    // Sync before the sim can drop presses itself.
    stepping: run => recordingFor(run),
    stepped: (run, order, events) => record(run, events, r => r.order(run, order, events)),
    chose: (run, index, events) => record(run, events, r => r.choose(run, index, events))
  };
}
