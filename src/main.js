import { createInput } from './input.js';
import { talk as flickTalk } from './view/flick.js';
import * as THREE from 'three';
import { createCamera } from './camera.js';
import { hushLines, speakLine } from './view/face.js';
import { createSound } from './sound/index.js';
import { SOUNDS } from './sound/effects.js';
import { bossOf, duelOf } from './metrics/duel.js';
import { clock } from './clock.js';
import { createView } from './view/view.js';
import { createPace } from './view/pace.js';
import { createLessons } from './app/lessons.js';
import { createIsle, summitPrompt, summitSpeakers } from './app/isle.js';
import { creditAt, ending } from './view/stages/summit/closing.js';
import { openBook } from './app/journal.js';
import { DRAWING, openMap } from './app/mapDrawing.js';
import { see } from './app/map.js';
import { createCaptions } from './app/captions.js';
import { nameOf } from './app/words.js';
import { memoriesDone } from './story.js';
import { FIRST_VOICES, LINES, SHORE_VOICES } from './app/lines.js';
import { OPENING, openingShot } from './view/stages/vigil/opening.js';
import { takingNow } from './levels/vigil/takings.js';
import { SACRIFICE } from './levels/vigil/pupil.js';
import { DT, calmStep, choose, createRun, checkpoint, dashCooldown, dropPresses, step } from './sim.js';
import { ALL_CARDS } from './cards.js';
import { LEVELS, isIsle, isPrologue } from './levels/index.js';
import { FLOOR, PLACES, height } from './levels/meadow/land.js';
import { surfaceAt } from './view/stages/meadow/land.js';
import { HOME, createFlow, next, playable } from './app/flow.js';
import { makeDeadline } from './app/deadline.js';
import { SAVE_KEY, readSave, commitSave, readResume, writeResume } from './app/save.js';
import { DEFAULTS, clean, readSettings, writeSettings } from './app/settings.js';
import { createScreens, pressSigns } from './app/screens.js';
import { createDawnPrompt, createFires, FIRES, ringLoss } from './app/fires.js';
import { arsenalOn, dawnReady, firesOf, has, picksWeapon, POWERS, weaponsOf } from './arsenal.js';
import { createWeapons } from './app/weapons.js';
import { linesOf, lineOf } from './app/moves.js';
import { createMetrics, errorPlace } from './metrics/index.js';
import { createWhere } from './sound/where.js';
import { BY_PART } from './sound/places.js';

const ui = Object.fromEntries([...document.querySelectorAll('[id]')].map(el => [el.id, el]));
const params = new URLSearchParams(location.search), motion = matchMedia('(prefers-reduced-motion: reduce)');
// ?lab=bench&quiet measures without sound: no press opens it.
const quiet = params.get('lab') === 'bench' && params.has('quiet');
const quality = /^[0-3]$/.test(params.get('quality') ?? '') ? Number(params.get('quality')) : null;
const pace = createPace({ sharp: quality !== null });
const fixedSeed = /^\d+$/.test(params.get('seed') ?? '') ? Number(params.get('seed')) >>> 0 : null;
// A level of the lab (the yard) opens on ?lab pages only.
const requestedLevel = Object.hasOwn(LEVELS, params.get('level')) && (!LEVELS[params.get('level')].lab || params.has('lab'))
  ? params.get('level') : HOME;
const at = params.has('level') || params.has('step') ? {
  level: requestedLevel, step: LEVELS[requestedLevel].steps.includes(params.get('step')) ? params.get('step') : undefined
} : null;
const newSeed = () => crypto.getRandomValues(new Uint32Array(1))[0];
// Every gift the game knows: the isle offers the gifts of the powers too.
const cardOf = new Map(ALL_CARDS.map(card => [card.id, card]));
const art = id => `<svg class="sign" viewBox="0 0 64 64" aria-hidden="true"><use href="#sign-${id}"/></svg>`;
const duration = seconds => `${Math.floor(seconds / 60)}:${String(Math.floor(seconds % 60)).padStart(2, '0')}`;

const input = createInput({ surface: ui.world, stick: ui.stick, strikeButton: ui.strike, dashButton: ui.dash, jumpButton: ui.jump, skipButton: ui.skip });
const sound = createSound(), rig = createCamera();
let glanceWay = null, lastWay = null;             // the keys held when a glance began, and at the last tick
let heldWay = null, heldYaw = 0, heldTurns = 0;   // on the isle: the keys held, and the eye's way when they were taken
const ear = { x: 0, z: 0, rx: 1, rz: 0 }, air = { moving: 0, ground: false, surface: 'grass', time: 0 };
const soundWhere = {}, hover = { type: 'hover' }, confirm = { type: 'confirm' };
let soundScene = null, soundLevel, soundParts = null;
const partsWhere = createWhere();
const storage = name => { try { return window[name]; } catch { return null; } };
// Storage is asked for again at each use: blocked at startup, it may open later.
const local = () => storage('localStorage'), session = () => storage('sessionStorage');
// Lab pages play on a blank slate; all debug links leave the player's storage alone.
const labPage = params.has('lab');
// Links that change the run (place, step, seed) or open the lab never write the player's storage; ?quality only picks
// a picture tier and leaves the game as it is, so a low-tier smoke can still prove the save.
const testing = ['level', 'step', 'seed', 'lab'].some(key => params.has(key));
// The isle is the players' place now: its save is theirs, on every link that is not a test's (a debug link such as
// ?level=isle&seed=7 writes nothing, as every other debug link).
const isleStore = () => !testing ? local() : null;
let save, settings, flow, run, view, loadedStage = null, loadedRun = null, loading = false, loadId = 0;
let viewReady;
let opened = 0, waterAt = null, pile = 0, device = '', lessons = false, placeFilm = false;
let taught = { move: 0, strike: 0, dash: 0, jump: 0, mirror: 0 };
let scene = null, bossSeen = 1, lockWanted = false, padInput = false;
// The first press starts the audio, which costs one long frame: until then the opening is a still picture.
let still = false, meadowWon = false;
// A first launch: if the browser lets sound play, the opening begins by itself (autoAt); else one calm line says how.
let autoAt = 0, beginAsked = false, keySeen = false;
// A load past its deadline may still finish; Retry of such a load reloads the page instead of queueing behind it.
let loadDeadline = null, stalled = false;
let pictureDt = 0, pictureReal = 0, changed = true, resized = false, lost = false;
let hearts = '', bossFill, bossChip, labelPosition;
let lab = null;                                            // src/lab/ drives and watches the game for tests; null for a player

// How the game runs for its players (src/metrics/): off on debug links, in tests and for a player who said no.
const teacher = createLessons();
let isle = null;                                           // the isle's talk, falls, map and save (app/isle.js)
const isleOf = () => isle ??= createIsle({ ui, storage: isleStore, settings: () => settings,
  cue: e => sound.event(e), report: data => metrics.won(data), captions });
// A line's voice plays as its caption comes (src/app/lines.js voice): a cry in a fight from where its speaker stands,
// the door's voice with its echo, narration and still moments from the middle.
const speakerAt = who => !run ? null : who === 'tavi' ? run.story.pupil : who === 'king' ? run.enemies.find(e => e.type === 'shadow') : run.hero;
// One place shows every spoken line: the prologue's by name, the isle's as its talk chooses them. Halden is "The
// Keeper" until the isle's memory 2 is over. The faces (src/view/face.js) say the line with it: the speaker's mouth and
// feeling, the listener's look.
const captions = createCaptions({ speaker: who => nameOf(who, isIsle(run?.level) ? memoriesDone(run) : 0),
  speak: (name, line) => { const long = sound.say(name, { at: line.cry ? speakerAt(line.who) : null, ear, echo: line.echo ? .7 : 0 }); speakLine(name, line.who, long > 0); return long; }, hush: hushLines });
let voicesAsked = '';
const PROLOGUE_VOICES = [...FIRST_VOICES, ...Object.keys(LINES).filter(name => LINES[name].voice && !FIRST_VOICES.includes(name))];
const metrics = createMetrics({ pace, input, get view() { return view; }, get settings() { return settings; }, tally: () => teacher.tally(),
  // Where the isle stands: part, fire by count, the most common fall, minutes (app/isle.js).
  isle: () => isIsle(run?.level) ? isleOf().summary(run) : null,
  // How a fight with a boss stands now (src/metrics/duel.js); metrics keep the last reading of each step, read for that step.
  duel: (out, step) => duelOf(run, out, BOSSES, step),
  /** Which boss stands now (its id), null for none: a step's last reading counts only for the boss it began with. */
  boss: () => bossOf(run, BOSSES)?.id ?? null });

const announce = text => { if (ui.live.textContent !== text) ui.live.textContent = text; };
const guard = () => clock.now() - opened >= 350;
const screens = createScreens(ui, { send, pick, guard, onHover: () => sound.event(hover),
  changeSettings(value) {
    const updated = clean(value);
    apply(updated);
    if (!testing) writeSettings(local(), updated);
    return updated;
  }, now: clock.now
});
const shake = rig.shake;
rig.shake = amount => shake(amount * settings.shake);
let picture, pictureChange;
function armInput() {
  input.arm(playable(flow) && !pictureChange);
  input.holdable(flow.state === 'prologue' && !pictureChange);
}
function apply(value) {
  settings = value;
  metrics.allow(value.stats === 'on');
  sound.volume({ music: value.music, effects: value.effects });
  if (view && picture !== value.picture) {
    picture = value.picture;
    const change = pictureChange = view.setPicture(picture);
    pile = pictureDt = pictureReal = 0;
    input.clear();
    armInput();
    if (run) dropPresses(run);
    change.catch(error => console.error(error)).finally(() => {
      if (pictureChange !== change) return;
      pictureChange = null;
      pace.restart();
      input.clear();
      armInput();
      changed = true;
    });
  }
}
function show() {
  screens.show(flow, { hasCheckpoint: flow.checkpoint, ending: scene?.kind === 'ending', run });
  if (lab?.speed && !ui.menu.hidden) ui.menu.hidden = true;     // the speed page's panel stands where the menu would
}
function send(event) {
  if (!flow || lost) return;
  if (event.type === 'pause-menu' && event.choice === 'main') event = { ...event, down: run?.status === 'down' };
  const before = flow.state, result = next(flow, event);
  flow = result.flow;
  if (flow.state !== before && chosen.has(event.type)) sound.event(confirm);
  if (event.type === 'won' && event.level === 'meadow') meadowWon = true;
  // A skip ends what is being said: the next place starts in silence.
  if (flow.state !== before && (event.type === 'skip' || event.type === 'shore-done' || before === 'shore')) (captions.reset(), sound.hush());
  if (event.type === 'confirm-yes') meadowWon = false;                // a new game forgets the old win too
  if (before === 'menu' && flow.state === 'playing' && !lab) lockWanted = input.device === 'keys';
  if (flow.state !== before) {
    if (['loading', 'water', 'menu', 'result'].includes(flow.state)) metrics.finish('over');
    opened = clock.now();
    changed = true;
    const playing = playable(flow);
    armInput();                                          // the shore ends at any press, no hold needed
    if (!playing) input.unlock();
    if (playing) {
      document.activeElement?.blur?.();
      if (lockWanted) input.lock();
    }
    if (flow.state === 'paused') {
      pile = 0;
      input.clear(true);
      if (run) dropPresses(run);
      announce('Paused.');
    }
    if (before === 'paused' && (playing || flow.state === 'choosing')) {
      pace.restart();
      pile = 0;
      input.clear(true);
      announce('Resumed.');
    }
    if (before === 'shore') finishShore();
    if (flow.state === 'menu' && scene) { scene = null; document.body.classList.remove('scene'); }
    if (flow.state === 'menu' && before !== 'shore' && !rig.shot.on && run?.level === HOME) titleShot();
    if (flow.state === 'result') resultScreen();
    if (flow.state === 'book') openBook(ui, isleOf().book);
    // The sheet has its size only once shown.
    if (flow.state === 'map') requestAnimationFrame(() => openMap(ui, isleOf().map, run));
    if (before === 'loading' && flow.state === 'prologue' && !lab && !save.seen) {
      still = true;
      autoAt = 0;
      beginAsked = false;
      sound.probe().then(free => { if (!still) return; if (free) autoAt = clock.now() + 600; else beginAsked = true; }, () => { beginAsked = true; });
    }
    // The world fades under a pause and its settings; menu sounds stay.
    sound.paused(['paused', 'settings', 'moves', 'book', 'map'].includes(flow.state) && ['playing', 'prologue', 'choosing'].includes(flow.stack[0]));
  }
  for (const effect of result.effects) {
    switch (effect.type) {
      case 'load': loadStage(effect.stage); break;
      case 'start': startRun(effect); break;
      case 'save':
        storeSaveEffect(effect);
        break;
      case 'resume': if (!testing) writeResume(session(), effect.level); break;
      case 'scene': startShore(); break;
      case 'veil':
        waterAt = effect.on ? clock.now() : null;
        screens.water(effect.on);
        break;
      case 'reload': reload(); break;
      case 'isle-new': isleOf().newGame(); break;
      case 'focus': screens.focus(effect.state); break;
    }
  }
  show();
  // A skip, a new run or a new place sets its music at once; the rest waits for the beat.
  syncSoundScene(flow.state !== before && (event.type === 'skip' || event.type === 'shore-done' || result.effects.some(e => e.type === 'start')));
}
function adoptSave(value) {
  save = value;
  flow = next(flow, { type: 'save-updated', ...save }).flow;
}
function storeSaveEffect(effect) {
  if (testing) {
    if (effect.seen !== undefined) save.seen = effect.seen;
    if (effect.checkpoint !== undefined) save.checkpoint = effect.checkpoint;
    return;
  }
  adoptSave(commitSave(local(), save, effect));
}
// Another tab saved: while the menu is open, its Continue shows what is stored now (the last write wins).
window.addEventListener('storage', event => {
  if (testing || flow?.state !== 'menu' || event.key !== SAVE_KEY || event.storageArea !== local() || save.pending) return;
  adoptSave(readSave(local()));
  show();
});
const OVER = new Set(['paused', 'settings', 'moves', 'credits', 'confirm', 'book', 'map']);
const chosen = new Set(['menu', 'pause-menu', 'confirm-yes', 'confirm-no', 'again', 'back', 'resume', 'retry']);
function help() {
  device = input.device;
  const onIsle = isIsle(run?.level);
  screens.showDevice(device, onIsle);
  // The isle's own lessons first, then the old ones (the roll again after two blows in a row) in the isle's words.
  // The first meeting's film is short: its skip stays (held power) without a hint over the picture.
  screens.hint(placeFilm ? (onIsle && placeFilm !== 'spark' ? 'skip' : null) : onIsle && flow.state === 'playing' && isleOf().want(run) || teacher.want({ state: flow.state, run, scene, lessons }), run?.hero.weapon ?? 'sword');
  if (device === 'pad') padInput = true;
  // A pad press does not unlock audio everywhere: say what does.
  screens.soundHint(padInput && sound.state === 'waiting');
}
const heart = full => `<svg viewBox="0 0 28 28" aria-hidden="true" class="${full ? '' : 'empty'}"><use href="#i-heart"/></svg>`;
const BOSSES = { warden: 'The Warden', shadow: 'The Shadow', colossus: 'The Guardian' };
const GUARDIAN_NAMES = { king: 'The Hollow King', halden: 'Halden', watcher: 'The Stone Watcher', antler: 'Old Antler', listener: 'The Listener', tide: 'Mother Tide' };
let heldShown = false, rowOnShore = false, rowArrives = false;
// The four fires (src/app/fires.js): the Keeper's in the vigil, Tavi's on the isle; the row is spear, flame, hammer, Dawn.
const summitBanner = document.getElementById('summit-prompt');
// The last simulated hold belongs to this buffer. Pausing or reloading
// replaces it, so no stale Release instruction can follow the player.
let heldPowerBuffer = null;
const weapons = createWeapons(ui.weapons, { now: () => playMs, pick: name => input.weapon(name), lines: linesOf, signs: pressSigns });
const fires = createFires(ui.fires, { now: () => playMs }), dawnRings = [ui.fires.querySelector('.ring'), ui.power.querySelector('.ring')], FIRE_OF = { spear: 'spear', flame: 'fire', hammer: 'hammer', dawn: 'dawn' };
const fireInput = { burning: FIRES.map(() => false), dawn: 0, life: null, lost: null, won: null };
// The big Dawn prompt in the middle comes once in the prologue (src/app/fires.js).
const dawnPrompt = createDawnPrompt();
function feedFires() {
  // The same row for the Keeper and for Tavi (arsenal.js firesOf): owned, usable now, the Dawn's charge, his life.
  const now = firesOf(run);
  fireInput.lost = fireInput.won = null;
  FIRES.forEach((name, i) => {
    // A taking's film shows its fire lit until the row comes back at the cut ('unveil'); it breaks there.
    const on = now.burning[i] || FIRE_OF[name] === filming();
    if (fireInput.burning[i] && !on) fireInput.lost = i;
    if (!fireInput.burning[i] && on && fireShown) fireInput.won = i;
    fireInput.burning[i] = on;
  });
  fireShown = true;
  // A hit that took Dawn charge flashes the part it lost on the sign's ring (both: the fourth fire and the touch thumb).
  const charge = now.dawn;
  if (hurtSeen && charge < fireInput.dawn - .004) for (const ring of dawnRings) ringLoss(ring, fireInput.dawn, charge);
  hurtSeen = false;
  fireInput.dawn = charge;
  fireInput.life = now.life;
  fireInput.ready = now.ready;
  fireInput.quiet = now.quiet;
  // While the Keeper aims a throw, the spear's fire swells with the hold: three spears at the volley's hold.
  const h = run.hero, aiming = h.state === 'strike' && h.move?.motion === 'aim' && h.press && !h.press.done;
  fireInput.aim = aiming ? Math.min(1, h.press.held / run.tuning.keeper.throw.volley) : 0;
  fires.update(fireInput);
}
// playMs: the player's time, which a pause stops (the presentations, the slowed moment and the skip's 5 s count it).
let fireShown = false, slowUntil = 0, playSince = 0, playMs = 0, hurtSeen = false;
function promptNow() {
  const h = run.hero, reach = run.tuning.keeper.dawn.reach;
  const near = run.enemies.filter(e => e.hp > 0 && e.state !== 'dead' && Math.hypot(e.x - h.x, e.z - h.z) < reach).length;
  return dawnPrompt.want({ ready: dawnReady(run), near, now: clock.now() });
}
function hud(real) {
  const h = run.hero, hideHearts = !LEVELS[run.level].rules.hearts;
  // A held scene of the prologue (the finish, the catch, the sacrifice): the HUD steps aside only while the rules hold the
  // Keeper, so the touch buttons never stand dead while a keyboard could still act.
  const held = run.level === 'vigil' && (run.stepName === 'fall' || h.locked > run.tick);
  // A taking's film: bars as in a scene, nothing over the picture, until it cuts back to play.
  // Only the vigil's: on the isle the place's own films ('scene' events, placeFilm) set the class.
  const film = !!filming();
  if (run.level === 'vigil' && document.body.classList.contains('film') !== film) document.body.classList.toggle('film', film);
  input.film = film;
  if (held !== heldShown) {
    heldShown = held;
    document.body.classList.toggle('held', held);
    // Play begins again: the HUD comes back with a clear stroke, so that one feels "now I fight".
    if (!held) { document.body.classList.remove('fight-in'); void document.body.offsetWidth; document.body.classList.add('fight-in'); setTimeout(() => document.body.classList.remove('fight-in'), 900); }
  }
  if (ui.hearts.hidden !== hideHearts) ui.hearts.hidden = hideHearts;
  const key = `${h.hearts}/${h.maxHearts}`;
  if (key !== hearts) {
    const was = parseInt(hearts) || 0;
    hearts = key;
    ui.hearts.innerHTML = Array.from({ length: h.maxHearts }, (_, i) => heart(i < h.hearts)).join('');
    ui.hearts.setAttribute('aria-label', `${h.hearts} of ${h.maxHearts} hearts`);
    if (h.hearts < was) ui.hearts.children[h.hearts]?.classList.add('lost');
    ui.hearts.classList.toggle('low', h.hearts === 1);
    // Thirteen hearts take two rows on a phone: the isle's fires stand under them, wherever they end.
    document.documentElement.style.setProperty('--hearts-h', `${ui.hearts.offsetHeight || 30}px`);
  }
  // No bar before a boss wakes, in a held scene, nor ever again once his end has begun (the guardian's finish and death,
  // the King's dying): the scene's end must not bring back the bar of a foe who is gone. The isle's guardians (the Stone
  // Watcher) in their fight: asleep or awake again, they have no bar.
  const boss = run.enemies.find(e => e.type === 'warden' || e.type === 'colossus' && run.stepName === 'colossus' || e.type === 'shadow' && ['shadow', 'king'].includes(run.stepName) ||
    e.guardian && isIsle(run.level) && !['sleep', 'awake'].includes(e.state)),
    on = !!boss && !['wake', 'finish', 'dead', 'dying'].includes(boss.state) && !scene;
  if (ui.boss.hidden === on) ui.boss.hidden = !on;
  if (on) {
    const name = boss.type === 'shadow' && run.level === 'vigil' ? 'The Hollow King' : boss.guardian ? GUARDIAN_NAMES[boss.guard] ?? 'The Guardian' : BOSSES[boss.type];
    // A guardian's fight has parts: the bar shows where each next one begins.
    if (ui.boss.classList.contains('parts') !== !!boss.guardian) ui.boss.classList.toggle('parts', !!boss.guardian);
    if (ui['boss-name'].textContent !== name) ui['boss-name'].textContent = name;
    // The Shadow falls to its knees with nothing left to lose: its bar is empty then.
    const part = boss.state === 'kneel' ? 0 : Math.max(0, boss.hp / boss.maxHp);
    bossSeen = part > bossSeen ? part : bossSeen + (part - bossSeen) * (1 - .95 ** (real * 60));
    // Open: tired, on its knees, or a guardian felled by a column or left open after his blows: strike now.
    const fill = `scaleX(${part})`, chip = `scaleX(${bossSeen.toFixed(3)})`, open = boss.state === 'tired' || boss.state === 'kneel' || !!boss.guardian && ['stun', 'open'].includes(boss.state);
    if (bossFill !== fill) ui['boss-fill'].style.transform = bossFill = fill;
    if (bossChip !== chip) ui['boss-chip'].style.transform = bossChip = chip;
    if (ui.boss.classList.contains('open') !== open) ui.boss.classList.toggle('open', open);
  }
  const keeper = arsenalOn(run), isleRow = isIsle(run.level), onShore = isleRow && run.tale?.phase === 'shore';
  // On the isle the row comes with Flick's first line, not before: dark sockets, one after another, each with a soft
  // sound of ash, so the eye looks there once. Under the hearts, small, all gold (hud-fires.md); hearts stay the life.
  const row = keeper && !onShore;
  if (ui.fires.classList.contains('isle') !== isleRow) ui.fires.classList.toggle('isle', isleRow);
  if (ui.fires.hidden === row) {
    ui.fires.hidden = !row;
    if (row && rowOnShore) rowArrives = true;
  }
  rowOnShore = onShore;
  // The sockets' entrance waits for the end of the film it came in (the HUD is hidden over a film), then plays once.
  if (rowArrives && !placeFilm) {
    rowArrives = false;
    ui.fires.classList.remove('arrive'); void ui.fires.offsetWidth; ui.fires.classList.add('arrive');
    FIRES.forEach((_, i) => setTimeout(() => sound.event({ type: 'socket' }, ear), 300 + i * 220));
    // Gone once it has played, so a fire lit later plays its own lighting.
    setTimeout(() => ui.fires.classList.remove('arrive'), 1400);
  }
  // The weapon switcher, only where the player picks the weapon (keeper-weapons).
  input.weapons(picksWeapon(run));
  const picks = picksWeapon(run) && !scene;
  if (ui.weapons.hidden === picks) ui.weapons.hidden = !picks;
  if (picks) weapons.update({ owned: weaponsOf(run), held: run.hero.weapon ?? 'sword', device: document.body.dataset.device, filmed: filming() });
  // Where the player picks the weapon, the three weapon fires say nothing new outside the King's duel: they hide there
  // (style.css), the Dawn stays; in the duel the four stand as lives.
  const bare = picksWeapon(run) && !['king', 'fall'].includes(run.stepName);
  if (document.body.classList.contains('arms-in-hand') !== bare) document.body.classList.toggle('arms-in-hand', bare);
  // "Skip intro" shows in the prologue's scenes (the opening, the sacrifice, the water) and for the first 5 s of play;
  // then it goes, and the pause menu keeps its entry (a hold of its key still skips).
  const quiet = flow.state === 'prologue' && !scene && !heldShown && run.stepName !== 'fall' && playMs - playSince > 5000;
  if (document.body.classList.contains('skip-quiet') !== quiet) document.body.classList.toggle('skip-quiet', quiet);
  if (keeper) feedFires();
  const message = summitPrompt(run, device, run.buffer === heldPowerBuffer);
  const returning = run.level === 'summit' && run.stepName === 'let';
  // help() ran before the winning strike. Retire its lesson on the cut itself.
  if (returning) screens.hint(null);
  ui.hud.classList.toggle('giving', returning && run.story.n < 4);
  screens.power(run, keeper && promptNow(), message?.action);
  const finale = ending(run);
  ui.hud.classList.toggle('evening', !!finale || (run.level === 'summit' && run.stepName === 'dawn'));
  if (message || !summitBanner.hidden) {
    summitBanner.hidden = !message;
    const card = finale?.step === 'credits' ? creditAt(finale.story.age ?? 0) : null;
    const text = card ? [card.heading, card.names].filter(Boolean).join('\n') : message?.text ?? '';
    summitBanner.classList.toggle('roll-card', !!card);
    if (card) summitBanner.style.setProperty('--shown', String(card.opacity));
    else summitBanner.style.removeProperty('--shown');
    if (summitBanner.textContent !== text) summitBanner.textContent = text;
    const progress = String(message?.progress ?? '');
    if (summitBanner.style.getPropertyValue('--held') !== progress) summitBanner.style.setProperty('--held', progress);
  }
  if (device === 'touch') {
    const wait = String(Math.min(1, h.dashCooldown / dashCooldown(run)));
    if (ui.dash.style.getPropertyValue('--wait') !== wait) ui.dash.style.setProperty('--wait', wait);
  }
}
const labelAt = rig.camera.position.clone();
function label() {
  let near = null;
  if (run.level === 'meadow' && lessons && run.stepName === 'puzzle' && !run.story.solved && taught.mirror < 2 && !scene) {
    for (const place of [PLACES.mirrorA, PLACES.mirrorB]) {
      const d = Math.hypot(run.hero.x - place.x, run.hero.z - place.z);
      if (d < 4.6 && (!near || d < near.d)) near = { ...place, d };
    }
  }
  const p = near && view.screen(near.x, FLOOR + 2.55, near.z, labelAt);
  const hidden = !p?.ahead;
  if (ui.label.hidden !== hidden) ui.label.hidden = hidden;
  if (hidden) return;
  const at = `translate(-50%, -100%) translate(${p.x.toFixed(1)}px, ${p.y.toFixed(1)}px)`;
  if (labelPosition !== at) ui.label.style.transform = labelPosition = at;
}

// ---------------------------------------------------------------- cards
function openCards() {
  ui.choices.innerHTML = run.offer.map((id, i) => {
    const card = cardOf.get(id);
    return `<button class="card" type="button" data-index="${i}" style="--i:${i}">${art(id)}<strong>${card.name}</strong><span>${card.line}</span></button>`;
  }).join('');
  send({ type: 'offer' });
  announce('A chest. Choose one gift.');
}
const canPick = () => flow.state === 'choosing' && guard();
function pick(index) {
  if (!canPick() || pictureChange) return;              // nothing moves on while the picture is measured
  lab?.stepping?.(run);
  const events = choose(run, index);
  if (!events.length) return;
  lab?.chose(run, index, events);
  happen(events);
  owned();
  announce(`${cardOf.get(run.cards.at(-1)).name}.`);
  pile = 0;
  send({ type: 'chosen' });
}

// ---------------------------------------------------------------- little scenes: a few seconds of camera, always skippable
function play(kind) {
  const calm = motion.matches, P = PLACES, at = rig.shot.at, to = rig.shot.to;
  if (kind === 'warden') {
    if (calm) return;
    at.set(2.6, FLOOR + 1.5, -24.4);
    scene = { kind, t: 0, long: 2.25, bars: true, frame: t => { rig.shot.on = Math.min(1, t / .45, Math.max(0, (2.25 - t) / .4)); rig.shot.lens = 46; to.set(P.statue.x, FLOOR + 1.5 + t * .65, P.statue.z); } };
  }
  if (kind === 'ending') {
    let lit = false;
    const top = view.stage.lampAt(0, rig.camera.position.clone());
    scene = {
      kind, t: 0, long: 5, bars: true,
      frame: t => {
        const k = Math.min(1, t / (calm ? .01 : 2.6)), e = k * k * (3 - 2 * k);
        at.set(0 + e * 1.4, FLOOR + 3 + e * 8.5, -25 - e * 6);
        to.set(top.x * (.25 + .62 * e), FLOOR + 5 + (top.y * .80 - FLOOR - 5) * e, -60 + (top.z + 60) * e);
        rig.shot.on = calm ? 1 : Math.min(1, t / .9);
        rig.shot.lens = 48 - 17 * e;
        if (!lit && t > 2.0) { lit = true; sound.event({ type: 'light' }); }
      },
      done: () => send({ type: 'won', level: run.level })
    };
  }
  if (kind === 'vigil-open') {
    // The prologue's opening: the run waits (no tick) while the eye flies. It begins with the player's first press (the
    // picture stands still until then, as the loading poster), and its first line waits for its voice (the press is
    // what lets the sound play) a moment at most; a later press skips it.
    const from = { at: rig.camera.position.clone(), to: rig.camera.position.clone().add(rig.camera.getWorldDirection(new rig.camera.position.constructor()).multiplyScalar(30)), lens: rig.camera.fov };
    let base = null, ahead = null, waited = 0;
    scene = { kind, t: 0, long: OPENING.long, bars: true, waits: true, spoken: false,
      // Before the first press: the eye drifts toward the temple, .1 m a second at first, easing to a halt by 3 m (both
      // heroes stay in the picture); none with less motion. It starts after a second, from the picture the follow
      // camera has set by then.
      wait: (real, calm) => {
        if (calm) return;
        waited += real;
        if (waited < 1) return;
        if (!base) {
          from.at.copy(rig.camera.position);
          from.to.copy(rig.camera.position).add(rig.camera.getWorldDirection(from.to.clone()).multiplyScalar(30));
          from.lens = rig.camera.fov;
          base = { at: from.at.clone(), to: from.to.clone() };
          ahead = from.to.clone().sub(from.at).setY(0).normalize();
        }
        const d = 3 * (1 - Math.exp(-(waited - 1) * .1 / 3));
        from.at.copy(base.at).addScaledVector(ahead, d);
        from.to.copy(base.to).addScaledVector(ahead, d);
        openingShot(0, rig, run.hero, run.story.pupil, false, from);
      },
      frame: t => {
        if (!scene.spoken && (sound.voiced('open1') || t > 1.2)) { scene.spoken = true; captions.say('open1'); }
        openingShot(t, rig, run.hero, run.story.pupil, calm, from);
      } };
  }
  document.body.classList.toggle('scene', !!scene?.bars);
  show();
}
// The first launch's one line while the opening waits for a press: by the device in use, in the caption's place.
function begin(waiting) {
  const shown = waiting && beginAsked;
  document.body.classList.toggle('waiting', waiting);
  if (!shown) { if (!ui.begin.hidden) ui.begin.hidden = true; return; }
  // A pad counts as in use once it is connected: its button is named before its first press.
  const pad = input.device === 'pad' || [...(navigator.getGamepads?.() ?? [])].some(p => p?.connected);
  const text = input.device === 'touch' ? 'Tap to begin' : pad ? 'Press A to begin' : keySeen ? 'Press any key' : 'Click to begin';
  if (ui.begin.textContent !== text) ui.begin.textContent = text;
  if (ui.begin.hidden) ui.begin.hidden = false;
}
// A skipped scene sets its music at once.
function skipScene() {
  endScene();
  syncSoundScene(true);
}
function endScene() {
  const done = scene?.done;
  input.spend();                                           // the press that ends a scene is spent
  if (!done) rig.shot.on = 0;
  rig.shot.scripted = false;
  // A skipped opening takes its words with it; play begins now.
  if (scene?.kind === 'vigil-open') { captions.reset(); sound.hush(); }
  playSince = playMs;
  scene = null;
  document.body.classList.remove('scene');
  if (done) done(); else show();
}
function titleShot() {
  // Over the hero's shoulder: the field, the ruin, the sea, and far behind them the temple.
  const s = PLACES.start;
  rig.shot.at.set(s.x - (innerWidth < innerHeight ? 1.2 : 3.4), height(s.x, s.z) + 3.0, s.z + 8.2);
  rig.shot.to.set(5, 12.2, -60);
  rig.shot.lens = innerWidth < innerHeight ? 58 : 44;
  rig.shot.on = 1;
  rig.shot.free = true;
}

// The shore scene lives in the meadow stage (stages/meadow/shore.js): it writes the shot and walks the hero.
function startShore() {
  const shore = view.stage.shore;
  view.setMood(shore.mood);                                // first light; the day comes back with the player
  scene = { kind: 'shore', t: 0, long: shore.long, order: null, said: false, frame: t => {
    const calm = motion.matches;
    scene.order = shore.frame(t, clock.now() / 1000, run, rig, calm, view.heroBones);
    // The water clears slowly; reduced motion keeps the beats and drops the movement.
    screens.shoreFade(shore.shows(t, calm));
    // As the dark temple shows above the cliff.
    // Waking: what happened, in his own words; at the sea: his promise.
    if (!scene.woke && t >= shore.beats.up + .4) { scene.woke = true; captions.say('gave'); }
    if (!scene.shard && t >= shore.beats.said) { scene.shard = true; captions.say('shard'); }
    if (!scene.said && t >= shore.beats.line) { scene.said = true; captions.say('light'); }
    // Gulls over the morning sea as the picture clears; the cloak's rush as it goes on.
    if (!scene.gulls && t >= 2.2) { scene.gulls = true; sound.event({ type: 'birds', x: run.hero.x + 6, z: run.hero.z + 8 }, ear); }
    if (!scene.cloth && t >= shore.beats.lift + .15) { scene.cloth = true; sound.event({ type: 'cloak', x: run.hero.x, z: run.hero.z }, ear); }
  },
    done: () => send({ type: 'shore-done' }) };
  scene.frame(0);
}
function finishShore() {
  view.stage.shore.frame(view.stage.shore.long, clock.now() / 1000, run, rig, true, view.heroBones);
  screens.shoreFade(1);
  scene = null;
}
function handCamera() {
  const on = rig.shot.on;
  if (on && !motion.matches) scene = { kind: 'opening', t: 0, long: 1.2, frame: t => { rig.shot.on = on * Math.max(0, 1 - t / 1.2); } };
  else { rig.shot.on = 0; scene = null; }
}

// ---------------------------------------------------------------- run
function optionsFor(effect) {
  // The isle continues from its own save when it has one.
  // A level of the lab (the yard) never continues a save.
  if (isIsle(effect.level) && !LEVELS[effect.level].lab && !effect.step && isleOf().game) return { checkpoint: isleOf().game };
  return effect.checkpoint ? { checkpoint: save.checkpoint }
    // A first walk up from the cove, with nothing saved yet, gets the gentle first puzzle.
    : { seed: effect.seed ?? fixedSeed ?? newSeed(), level: effect.level, step: effect.step, from: effect.from,
      firstVisit: effect.from === 'shore' && !flow.checkpoint && !meadowWon,
      // A new game teaches the dodge once, at the meadow's first foe's warning.
      teach: freshMeadow(effect) };
}
// The meadow of a new game, taken from the shore: Tavi's lessons start here.
const freshMeadow = effect => effect.level === HOME && effect.from === 'shore' && !effect.checkpoint && !flow.checkpoint;
function loadStart(stage) {
  if (flow.at) return { ...flow.at };
  if (isPrologue(stage)) return { level: stage };
  if (flow.resume === HOME && flow.checkpoint) return { level: stage, checkpoint: true };
  return { level: stage, from: 'shore' };
}
async function loadStage(stage) {
  if (stalled) { location.reload(); return; }      // the stuck load still holds the queue: start the page afresh
  const id = ++loadId, since = view ? performance.now() : 0;           // the first place counts from the opening of the page
  let watched = !document.hidden;
  const looked = () => { watched &&= !document.hidden; };
  document.addEventListener('visibilitychange', looked);
  loading = true;
  done = -1;
  const active = () => !lost && id === loadId;
  const fail = () => {
    if (!active()) return;
    loadId++;
    loading = false;
    send({ type: 'load-failed' });
    lab?.failed?.('The 3D picture could not start.');
  };
  // The deadline runs on the game clock, so a tab in the background does not run out of time, and counts from the last
  // step forward: a slow line or a card that readies its programs for the first time is no fault.
  const limit = flow.state === 'water' ? 30000 : 45000;
  const deadline = loadDeadline = makeDeadline(limit, clock.now(), () => {
    if (!active()) return;
    stalled = true;
    loading = false;
    metrics.trouble('load', { level: stage, late: true });
    send({ type: 'load-failed' });
    lab?.failed?.('The next place did not load in time.');
  });
  try {
    if (!view) {
      viewReady ??= createView(ui.world, rig, { quality, pace }).then(value => {
        value.cue(e => { if (Object.hasOwn(SOUNDS, e.type)) sound.event(e, ear); });
        value.onLost(contextLost);
        return value;
      }).catch(error => { viewReady = null; throw error; });
      view = await viewReady;
    }
    if (!active()) return;
    if (loadedStage && loadedStage !== stage) {
      await view.drop(loadedStage);
      if (!active()) return;
      loadedStage = null;
    }
    if (picture !== settings.picture) {
      picture = settings.picture;
      await view.setPicture(picture);
    }
    if (!active()) return;
    // A saved hunt starts on the first tick of Continue. Its first effects can render during the load,
    // even if the checkpoint has crossed into the village and the hand restarts on the earlier road.
    const saved = stage === HOME && flow.checkpoint ? isleOf().game : null;
    if (!quiet && settings.effects > 0 && saved) {
      if (saved.tale.hunt === 'active') sound.prepareHunt(new Set([saved.part, saved.tale.huntFrom]));
      else {
        const speakers = summitSpeakers(isleOf().save);
        if (speakers.length) sound.prepareSummit(speakers);
      }
    }
    await view.load(stage, value => { if (active()) { deadline.moved(value, clock.now()); progress(value); } });
    if (!active()) return;
    if (flow.stage !== stage) { loading = false; return; }
    loadedStage = stage;
    if (watched) metrics.loaded(stage, performance.now() - since);        // a tab in the background loads slowly: that says nothing
    loadedRun = createRun(optionsFor(loadStart(stage)));
    await view.ready(loadedRun);
    if (!active()) return;
    run = loadedRun;
    view.show(stage, run);
    loading = false;
    send({ type: 'loaded' });
    if (flow.state !== 'water') lab?.ready?.();
  } catch (error) {
    if (!active()) return;
    console.error(error);
    metrics.trouble(view ? 'load' : 'start', { level: stage, late: false, error: error?.name });
    fail();
  } finally {
    document.removeEventListener('visibilitychange', looked);
    if (active()) { loadDeadline = null; stalled = false; }
  }
}
// The weapons won on the isle stand first by the gifts, in gold: what the hero holds is seen, not only on his back.
const WEAPONS = [['spear', 'Spear: the third strike']];
function owned() {
  const weapons = isIsle(run.level) && !run.parts?.summit ? WEAPONS.filter(([name]) => run.powers?.[name]).map(([name, title]) => `<span class="weapon" title="${title}">${art(name)}</span>`) : [];
  const value = weapons.join('') + run.cards.map(id => `<span title="${cardOf.get(id).name}">${art(id)}</span>`).join('');
  if (ui.owned.innerHTML !== value) ui.owned.innerHTML = value;
}
function startRun(effect) {
  // A new run is no film: hints come back; the flight's title of the old run goes.
  placeFilm = false;
  document.body.classList.remove('film');
  clearTimeout(showFlightTitle.timer);
  { const title = document.getElementById('flight-title'); if (title) { title.hidden = true; title.classList.remove('on'); } }
  if (effect.keep) {
    document.body.classList.remove('scene');
    handCamera();
    // The player takes Tavi now: what the shore walked him through is not the player's.
    if (lessons) teacher.newGame();
    view.stage.shore?.release();
    (captions.reset(), sound.hush());
    if (view.stage.mood) view.dayBack(run, 3);                  // the sun climbs as the player sets out (to his hour)
    sound.event({ type: 'start' });
    syncSoundScene(true);
    return;
  }
  if (loadedRun?.level === effect.level || loadedRun?.level === 'summit' && effect.level === HOME && effect.checkpoint) {
    run = loadedRun;
    loadedRun = null;
  } else run = createRun(optionsFor(effect));
  pile = pictureDt = pictureReal = 0;
  (captions.reset(), sound.hush());
  heldShown = false;
  document.body.classList.remove('held');
  screens.shoreFade(1);                                    // the sacrifice's dark does not outlive it
  hearts = '';
  bossSeen = 1;
  bossFill = bossChip = undefined;
  taught = { move: 0, strike: 0, dash: 0, jump: 0, mirror: 0 };
  lessons = !effect.checkpoint && (!effect.step || effect.step === 'grass');
  if (run.teach || lessons && run.level === 'meadow' || isPrologue(run.level) && !effect.step && !effect.checkpoint) teacher.newGame();
  // A new prologue may show the big Dawn prompt once again; every run starts its fires from what it has.
  if (isPrologue(run.level) && !effect.checkpoint) dawnPrompt.reset();
  const opens = run.level === 'vigil' && run.stepName === 'bridge' && !effect.step && !effect.checkpoint && !lab;
  fireShown = false;
  fires.reset();
  if (!effect.checkpoint) weapons.reset();
  playSince = playMs;
  slowUntil = 0;
  document.body.classList.remove('fight-in');
  if (isIsle(run.level)) isleOf().start(run);
  owned();
  scene = null;
  rig.shot.scripted = false;
  document.body.classList.remove('scene');
  if (opens) play('vigil-open');
  // A run that is not the shore's own, taken from the menu after the shore: the day is back, the temple alive.
  if (loadedStage === effect.level && effect.level === HOME && flow.state !== 'shore') {
    view.stage.shore?.release();
    view.dayBack(run);
  }
  if (loadedStage === effect.level) {
    view.reset(run, true);
    hud(0);
    if (flow.state === 'menu' || flow.state === 'shore') view.stage.shore?.frame(view.stage.shore.long, 0, run, rig, true);
  }
  sound.reset();
  if (playable(flow)) sound.event({ type: 'start' });
}
function resultScreen() {
  const s = run.stats;
  ui.facts.innerHTML = [['Time', duration(s.ticks / 60)], ['Hits taken', s.hitsTaken], ['Falls', s.deaths]].map(([k, v]) => `<div><dt>${k}</dt><dd>${v}</dd></div>`).join('');
  ui['result-cards'].innerHTML = run.cards.map(id => `<span>${art(id)}${cardOf.get(id).name}</span>`).join('');
  announce('One fire of four. The temple waits.');
}

// The flight's title, a caption with Flick's face are drawn once, all but unseen, in the first
// frames of play: the browser makes their kinds of paint (soft shadows, the dusk, the round glowing face) there and not
// later in the game, where the first raster of a new kind of paint held a frame 100-270 ms (Chrome's trace: the GPU
// process rastering the page). His six faces are fetched and decoded then too, so no mood comes late.
let paintWarm = 0;
function warmPaint(line) {
  if (paintWarm > 3 || document.body.dataset.state !== 'playing') return;
  const pieces = ['flight-title'].map(id => document.getElementById(id));
  const caption = document.getElementById('caption'), face = document.getElementById('caption-mood');
  if (paintWarm === 0) {
    for (const el of pieces) if (el.hidden) { el.hidden = false; el.style.opacity = '.004'; el.dataset.warm = '1'; }
    if (!line && !caption.classList.contains('on')) {
      caption.classList.add('on', 'face');
      caption.style.opacity = '.004';
      caption.dataset.warm = '1';
      face.src = './flick/idle.webp';
    }
    for (const mood of ['idle', 'laugh', 'proud', 'sad', 'scared', 'shout']) Object.assign(new Image(), { src: `./flick/${mood}.webp` }).decode().catch(() => {});
  }
  // Continue can restore a real line during the first three frames.
  // From here screens.caption owns its classes, including on and face.
  if (line && caption.dataset.warm) {
    caption.style.opacity = '';
    delete caption.dataset.warm;
  }
  if (++paintWarm > 3) {
    for (const el of pieces) if (el.dataset.warm) { el.hidden = true; el.style.opacity = ''; delete el.dataset.warm; }
    if (caption.dataset.warm) { caption.classList.remove('on', 'face'); caption.style.opacity = ''; delete caption.dataset.warm; }
  }
}
function showFlightTitle() {
  const title = document.getElementById('flight-title');
  title.hidden = false;
  title.classList.remove('on');
  void title.offsetWidth;                                  // restart the animation
  title.classList.add('on');
  clearTimeout(showFlightTitle.timer);
  showFlightTitle.timer = setTimeout(() => { title.hidden = true; title.classList.remove('on'); }, 6200);
}

/** The power whose taking's film runs before its row comes back, or null. */
function filming() {
  const now = run?.level === 'vigil' ? takingNow(run) : null;
  return now && now.t < now.beats.out ? now.name : null;
}
function happen(events) {
  if (isIsle(run.level)) {
    isleOf().events(events, run);
    if (events.some(e => e.type === 'save')) isleOf().flush();
  }
  const film = events.some(e => e.type === 'catch');
  for (const e of events) {
    teacher.event(e, run);
    view.event(e, run, motion.matches);
    // A sign lights on the card of the weapon it belongs to only (a throw finished after a switch is not the hammer's).
    if (e.type === 'windup' && e.weapon && picksWeapon(run) && e.weapon === run.hero.weapon) weapons.played(lineOf(e.weapon, e), e.weapon);
    sound.event(e, ear);
    // The Dawn used: the big prompt has done its work for the whole prologue.
    if (e.type === 'power' && e.name === 'dawn') dawnPrompt.used();
    // Four fires, four lives: the row steps forward as the King comes, and at each fire he takes (a moment slowed).
    if (run.level === 'vigil' && e.type === 'rise' && e.enemyType === 'shadow') fires.present('intro');
    // The hammer's film breaks its fire on the screen with the burst in the King's hand, in its own slow time.
    if (run.level === 'vigil' && e.type === 'lost' && run.stepName === 'king' && !film) {
      fires.present('loss', FIRES.indexOf(e.name === 'fire' ? 'flame' : e.name));
      slowUntil = playMs + 500;
    }
    // The hammer's film: it ends every line at once; the row of fires comes back at the cut back to play, and the
    // taken fire breaks there.
    if (run.level === 'vigil' && e.type === 'catch') { captions.reset(); sound.hush(); }
    if (run.level === 'vigil' && e.type === 'unveil') fires.present('loss', FIRES.indexOf(POWERS[e.index] === 'fire' ? 'flame' : POWERS[e.index]), true);
    if (e.type === 'hurt') hurtSeen = true;
    switch (e.type) {
      case 'save':
        // The queue has dropped the skipped dialogue. Its fade must not
        // follow the cut to Orrin or to the supper.
        if ((e.skipped === 'cloak' || e.skipped === 'dawn') && !captions.line) ui.caption.classList.add('cut');
        break;
      // A part's own film (the meadow's first fire): bars, no HUD, no lesson while it runs.
      // A memory keeps its bars but not the film's stillness: it is played, so the controls and its lesson stay.
      case 'scene':
        if (e.name === 'memory') break;
        placeFilm = e.on ? e.name ?? true : false; document.body.classList.toggle('scene', !!placeFilm); document.body.classList.toggle('film', !!placeFilm);
        // The first fire's sunrise flies over the whole isle: the sun's shadow box grows for it (view.filmShadow).
        view.filmShadow?.(placeFilm === 'sunrise' ? 150 : 0);
        // The first meeting's eye cuts with reduced motion: a short dissolve from dark instead of the travel.
        if (e.name === 'spark' && motion.matches) { ui.world.classList.remove('dip'); void ui.world.offsetWidth; ui.world.classList.add('dip'); }
        break;
      // The first flight off the meadow's crag: the name of the game once more, small, over the open island.
      case 'title': showFlightTitle(); break;
      // The end of what can be played for now (the Hearth's square): a quiet card, the game goes on under it.
      // The Hearth's lectern: the Book of Falls opens over the game, as from the pause.
      case 'lectern': send({ type: 'lectern' }); break;
      // A weapon won (the spear drawn in the court): it stands by the hearts at once.
      case 'power': owned(); break;
      case 'swing': taught.strike++; break;
      case 'dash': taught.dash++; break;
      case 'jump': taught.jump++; break;
      case 'mirror': taught.mirror++; break;
      case 'solved': sound.event({ type: 'grind' }); announce('The gate opens.'); break;
      case 'offer': openCards(); break;
      case 'wave': announce(e.index === 1 ? 'The court closes.' : 'More come.'); break;
      case 'wake': play('warden'); announce('The Warden wakes.'); break;
      case 'tired': announce(e.enemyType === 'colossus' ? 'The Guardian is tired.' : run.level === 'vigil' ? 'The Hollow King opens.' : run.level === 'meadow' ? 'The Warden is tired.' : 'The Shadow opens.'); break;
      case 'roar': announce(run.level === 'vigil' ? 'The Hollow King rages.' : 'The Shadow rages.'); break;
      case 'kneel': announce(e.enemyType === 'colossus' ? 'The Guardian is on its knees. Strike.' : run.level === 'vigil' ? 'The Hollow King falls to his knees.' : isIsle(run.level) ? 'He is on his knee. Strike.' : 'The Shadow is on its knees. Strike.'); break;
      case 'catch': announce('The King catches the hammer.'); break;
      case 'finish': announce('The Keeper finishes the Guardian.'); break;
      case 'felled': announce('The Guardian falls.'); break;
      case 'lost': announce(`The ${e.name} is gone.`); break;
      case 'down': if (isIsle(run.level)) metrics.fell(); break;
      case 'retry': if (!isIsle(run.level)) metrics.fell(); view.reset(run, false); sound.reset(); syncSoundScene(true); hearts = ''; bossSeen = 1; break;
      // The isle's lines go through its talk (app/isle.js), which hands each chosen line to the captions.
      case 'say': if (!isIsle(run.level)) captions.say(e.line); break;
      case 'checkpoint': send({ type: 'checkpoint', value: checkpoint(run) }); break;
      case 'won': if (isPrologue(run.level)) send({ type: 'won', level: run.level }); else play('ending'); break;
    }
  }
}

const gatesWere = {};
function tick(order) {
  lab?.stepping?.(run);
  const { x, z } = run.hero;
  for (const name in run.gates) gatesWere[name] = run.gates[name];
  const before = run.level;
  const events = step(run, order);
  heldPowerBuffer = order.powerHeld ? run.buffer : null;
  if (run.level !== before) {
    view.reset(run, true);
    owned();
    heldWay = null;
  }
  // A gate that starts to sink sends no event of its own (only when it is open): its stone grinds as it goes.
  const distance = Math.hypot(run.hero.x - x, run.hero.z - z);
  let walked = distance <= 1 ? distance : 0;
  for (const e of events) if (e.type === 'back' || e.type === 'retry') { walked = 0; break; }
  listenToSteps(walked);
  lab?.stepped(run, order, events);
  return events;
}

// ---------------------------------------------------------------- menus
function pause() {
  if (scene?.kind === 'ending' && flow.state === 'playing') {
    if (scene.t > .4) skipScene();
  } else if (playable(flow) || ['shore', 'choosing'].includes(flow.state) || guard()) send({ type: 'pause' });
}
function hidden(keepRun = false) {
  // The ending is a scene, not play: losing the window lets it finish rather than pause the win away.
  if (scene?.kind === 'ending') return;
  pace.restart();
  pile = 0;
  input.clear(keepRun);
  send({ type: 'hidden' });
}
// A second finger on Pause gets no click while the first holds a power.
// Pause only enters the menu. Releasing either finger cannot resume the game.
ui.pause.addEventListener('pointerdown', event => {
  if (event.pointerType !== 'touch' || event.isPrimary || run?.level !== 'summit' || !playable(flow)) return;
  event.preventDefault();
  pause();
});
ui.pause.addEventListener('click', () => {
  if (run?.level !== 'summit' || playable(flow)) pause();
});
ui.skip.addEventListener('click', () => {
  if (flow?.state === 'shore') send({ type: 'shore-done' });
  else if (flow?.state === 'water') send({ type: 'skip' });
  else if (scene?.kind === 'ending' && scene.t > .4) skipScene();
});
// On touch a full hold skips when the finger lifts (the audio starts there), or at once if the browser cancels it.
let skipOnLift = false;
input.onHold(action => {
  if (action !== 'done') return;
  if (still && input.device === 'touch') skipOnLift = true;
  else send({ type: 'skip' });
});
for (const name of ['pointercancel', 'touchcancel']) window.addEventListener(name, () => {
  if (skipOnLift) { skipOnLift = false; send({ type: 'skip' }); }
}, { capture: true, passive: true });
ui.world.addEventListener('pointerdown', e => {
  if (e.pointerType === 'mouse' && playable(flow)) { lockWanted = true; input.lock(); }
});
// Audio starts only inside a trusted press: the browser refuses it elsewhere, and warns.
for (const name of ['keydown', 'pointerup', 'touchend', 'pointerdown']) window.addEventListener(name, e => {
  if (!e.isTrusted) return;
  const starts = name !== 'pointerdown' || e.pointerType === 'mouse';
  const finishSkip = skipOnLift && starts;
  if (finishSkip) skipOnLift = false;
  if (starts) still = false;
  if (name === 'keydown') keySeen = true;
  if (name === 'keydown' && (e.key === 'Escape' || e.ctrlKey || e.metaKey || e.altKey)) return;
  if (starts && !quiet && (!navigator.userActivation || navigator.userActivation.isActive)) sound.unlock(true);
  if (finishSkip) send({ type: 'skip' });
  if (name === 'pointerup' && flow?.state === 'shore') send({ type: 'shore-done' });
}, { capture: true, passive: true });
input.onMenu((action, e) => {
  if (!flow) return;
  still = false;
  if (input.device === 'pad') padInput = true;
  if (action === 'pause') { pause(); return; }
  if (flow.state === 'shore' && action === 'confirm') { send({ type: 'shore-done' }); return; }
  if (playable(flow)) {
    if (pictureChange) return;
    if (action === 'confirm' && scene && scene.t > .4 && scene.kind !== 'opening') skipScene();
    return;
  }
  if (!guard()) return;
  // One press opens the Moves from the pause (M, the pad's Y) and closes them again.
  if (action === 'moves') {
    if (flow.state === 'paused' && screens.hasMoves) send({ type: 'pause-menu', choice: 'moves' });
    else if (flow.state === 'moves') send({ type: 'back' });
    return;
  }
  if (action === 'confirm') screens.confirm();
  else if (['up', 'down', 'left', 'right'].includes(action)) screens.move(action);
  else if (flow.state === 'choosing') pick(['one', 'two', 'three'].indexOf(action));
});
// Input owns the game keys; native controls must get their own arrows and activation.
window.addEventListener('keydown', e => {
  if (e.target.matches?.('input[type="range"], input[type="radio"]') &&
      (e.code.startsWith('Arrow') || e.code === 'Space')) {
    e.stopImmediatePropagation();
  }
}, true);
window.addEventListener('keydown', screens.trap);
window.addEventListener('blur', hidden);
input.onLost(hidden);
document.addEventListener('visibilitychange', () => {
  sound.hidden(document.hidden);
  pace.restart();
  pile = 0;
  input.clear();
  changed = true;
  if (document.hidden) {
    isle?.flush();
    metrics.finish('hidden');
    hidden();
  }
});
window.addEventListener('pagehide', () => isle?.flush());
// The lab build lets a check hear a line, see the card of a fall and fill the journal without playing to it.
if (LAB) window.__isle = {
  events: list => { if (isIsle(run?.level)) isleOf().events(list, run); },
  say: id => isleOf().talk.say(id, performance.now() / 1000),
  notice: name => isleOf().talk.notice(name, performance.now() / 1000),
  get save() { return structuredClone(isleOf().save); },
  // Draw the map as if Tavi stood at (x, z) of `part`, after seeing round each of `seen` [[x, z], ...].
  map: (part, x, z, seen = [], points = {}) => {
    for (const [sx, sz] of seen) see(isleOf().map, sx, sz);
    // A check may lay a part onto the drawing to see the pencil and the colour come in (the lab only).
    for (const [name, spec] of Object.entries(points)) DRAWING[name] = { ...DRAWING[name], ...spec };
    return openMap(ui, isleOf().map, { ...run, part, hero: { ...run.hero, x, z } });
  }
};
document.addEventListener('pointerlockchange', () => { if (!input.locked && playable(flow)) hidden(document.hasFocus() && !document.hidden); });

// ---------------------------------------------------------------- the loop
Object.defineProperty(window, '__game', {
  get() {
    const state = flow?.state ?? 'loading', focus = screens.focusIndex;
    if (!run) return { state };
    const { stepName, status, hero, enemies, marks, gates, cards, offer, stats, tick, seed, lastHit } = run;
    const { mirrors, beam, chests, solved, wave, crumble } = run.story;
    return structuredClone({
      state, step: stepName, status, tick, seed, hero, hearts: hero.hearts, marks, mirrors, beam, gates, chests, cards, offer, stats, solved, wave, crumble, lastHit, focus, canPick: canPick(), device: input.device, scene: scene?.kind ?? null, sceneT: scene?.t ?? null, waiting: still, sound: sound.state, soundGaps: sound.gaps(), locked: input.locked,
      enemies: enemies.map(({ id, type, x, z, hp, state: s, stateTick, stateTicks, move, radius, fx, fz }) => ({ id, type, x, z, hp, state: s, stateTick, stateTicks, move, radius, fx, fz })),
      taught, learned: teacher.done, day: view?.day?.(run) ?? null, camera: { yaw: rig.yaw, pitch: rig.pitch, x: rig.camera.position.x, y: rig.camera.position.y, z: rig.camera.position.z }, frame: view?.frame
    });
  }
});

Object.defineProperty(window, '__sound', { get: () => ({ state: sound.state, gaps: sound.gaps(), parts: [...(soundParts ?? [])], memory: sound.memory(), voices: sound.voiceBytes(), slowest: sound.slowest(), call: sound.slowestCall(), play: sound.slowestPlay(), heard: sound.heard(), music: sound.music(), scene: soundScene, level: sound.meter }) });
function syncSoundScene(now = false) {
  if (!flow) return;
  // A screen over the play or over the menu keeps the music of what lies under it.
  soundWhere.state = OVER.has(flow.state) ? flow.stack[0] ?? flow.state : flow.state;
  // Over the water (after a skip too) the sounds already follow the place the flow goes to, not the run left behind.
  soundWhere.level = ['water', 'loading'].includes(flow.state) && flow.level ? flow.level : run?.level;
  soundWhere.step = run?.stepName;
  soundWhere.story = run?.story;
  soundWhere.part = run?.part;
  soundWhere.lit = run?.lit?.length ?? 0;
  soundWhere.film = run?.film ?? null;
  soundWhere.waking = !!view?.stage?.shore?.look?.pose;
  const name = sound.selectScene(soundWhere, run);
  if (now || name !== soundScene || soundLevel !== soundWhere.level) {
    soundScene = name;
    soundLevel = soundWhere.level;
    sound.scene(name, { now, level: soundWhere.level });
  }
}
function listenFromCamera() {
  ear.x = rig.camera.position.x;
  ear.z = rig.camera.position.z;
  const right = rig.camera.matrixWorld.elements, length = Math.hypot(right[0], right[2]) || 1;
  ear.rx = right[0] / length;
  ear.rz = right[2] / length;
}
function listenToSteps(moving) {
  if (!run) return;
  const hero = run.hero;
  air.time = clock.now() / 1000;
  air.ground = hero.air === 0 && run.status !== 'down' && hero.state !== 'fallen' && hero.state !== 'held';
  air.moving = air.ground ? moving : 0;
  // Sand where the ground's own shader paints sand (low and near the sea, grass.js), grass elsewhere on the meadow,
  // stone in the ruin, on the secrets' stones and in the temple.
  air.surface = run.level === 'meadow' ? surfaceAt(hero.x, hero.z) : 'stone';
  sound.air(air);
}

const QUIET = new Set(['paused', 'choosing', 'settings', 'moves', 'credits', 'confirm', 'book', 'map']), MOVING = new Set(['menu', 'shore', 'result']);
const wantsPicture = () => changed || resized || !QUIET.has(flow.state) || clock.now() - opened < 500;

export function advance(ms, draw = true) {
  if (lost || !flow) return;
  clock.advance(ms);
  if (!QUIET.has(flow.state)) playMs += ms;
  const now = clock.now(), real = ms / 1000, calm = motion.matches;
  input.poll(real);
  screens.hold(input.hold().part);
  screens.advance();
  if (loadDeadline && now >= loadDeadline.at) { const late = loadDeadline; loadDeadline = null; late.fail(); }
  if (waterAt !== null && now - waterAt >= 2500) {
    waterAt = null;
    send({ type: 'water-long' });
  }
  if (!run || loading || pictureChange || flow.state === 'loading' || loadedStage !== (run.level === 'summit' ? HOME : run.level)) return;
  help();
  const turn = input.turn();
  if (still && input.device !== 'touch') {
    const m = input.move();
    if (m.x || m.z || turn.x || turn.y || input.pending) still = false;
  }
  if (still && autoAt && now >= autoAt) still = false;
  const waiting = still && flow.state === 'prologue';
  begin(waiting);
  // While it waits the picture lives (flames, cloth, clouds) and the eye drifts very slowly toward the temple; the run
  // does not tick. The flight then starts from where the eye stands.
  if (waiting && scene?.kind === 'vigil-open') scene.wait(real, calm);
  const playing = playable(flow) && !waiting;
  if (playing && !scene?.bars) rig.turn(turn.x * settings.camera, turn.y * settings.camera);
  let dt = playing || waiting || MOVING.has(flow.state) ? real : 0;
  const walking = flow.state === 'shore' && scene?.kind === 'shore';            // the scene walks the hero itself
  // The opening ends at any press of the player.
  // The opening: the press that began it is spent; a fresh one, after a second, skips it.
  if (scene?.waits && playing) {
    if (!scene.armed) { input.spend(); scene.armed = true; }
    else if (scene.t > 1 && input.pending) { input.spend(); endScene(); }
  }
  if ((playing || walking) && run.status !== 'won' && !scene?.waits) {
    pile += real * run.pace * (playMs < slowUntil && !calm ? .35 : 1);
    while (pile >= DT && (playable(flow) || walking && flow.state === 'shore')) {
      pile -= DT;
      const held = scene?.bars;
      const m = held || walking ? { x: 0, z: 0 } : input.move(), press = input.presses(run.buttons.dash), keep = input.holds();
      // On the isle a held way keeps the meaning it had when it was taken: the eye turning by itself (after a large foe,
      // away from a wall) does not bend it; a new key, a let-go or the player's own turn of the eye takes it afresh. Only
      // along a narrow way, where the eye follows the walking hero round its bends, the keys follow too: up stays up.
      const wayKey = `${m.x},${m.z}`;
      if (isIsle(run.level) && (m.x || m.z)) {
        if (wayKey !== heldWay || rig.turns !== heldTurns || rig.alongWay) { heldWay = wayKey; heldYaw = rig.heading; heldTurns = rig.turns; }
      } else heldWay = null;
      // (the heading: the yaw and the eye's turn aside from a wall, so a new press walks by what the picture shows)
      // The lab's hands (tools/play.py do) may hold the way of the whole command, as a person's thumb corrects it.
      const looks = lab?.way?.() ?? (heldWay ? heldYaw : rig.heading), fx = Math.sin(looks), fz = Math.cos(looks);
      // A glance of the eye (the first look) lasts until the player does anything new: a key, a stick, a press.
      // What was held at the tick that began it counts, so a new way taken before this tick ends it too; the fast run
      // is part of the way.
      const way = `${m.x},${m.z},${input.run()}`;
      if (rig.glancing) {
        glanceWay ??= lastWay ?? way;
        if (way !== glanceWay || press.strike || press.dash || press.jump || press.power) rig.endGlance();
      } else glanceWay = null;
      lastWay = way;
      const order = walking ? { ...scene.order, led: true } : !held && lab?.order(run) || { x: fx * -m.z - fz * m.x, z: fz * -m.z + fx * m.x,
        strike: press.strike && !held, dash: press.dash && !held, run: input.run() && !held, jump: press.jump && !held, power: press.power && (!held || run.tale?.phase === 'temple'),
        ...(keep.jumpHeld && !held ? { jumpHeld: true } : {}), ...(keep.powerHeld && (!held || run.tale?.phase === 'temple') ? { powerHeld: true } : {}),
        // The Keeper's holds and weapon keys only where the player picks the weapon: an isle run records as before.
        ...picksWeapon(run) && input.holding() && !held ? { hold: true } : {}, ...press.weapon && !held ? { weapon: press.weapon } : {} };
      // Holding, where the eye looks on the ground: the throw aims there unless the stick points elsewhere.
      if (order.hold) Object.assign(order, { ax: fx, az: fz });
      // A press of the Dawn while it is not full gets a short dry answer, never nothing (the vigil; on the isle the same key
      // also takes help, lights the cold bowl and skips a film).
      if (order.power && !isIsle(run.level) && arsenalOn(run) && has(run, 'dawn') && !dawnReady(run) && !(run.hero.locked > run.tick)) {
        fires.refuse();
        ui.power.classList.remove('refused'); void ui.power.offsetWidth; ui.power.classList.add('refused');
        ui.power.addEventListener('animationend', () => ui.power.classList.remove('refused'), { once: true });
        sound.event({ type: 'dawnDry' }, ear);
      }
      // With calm motion a hit-stop is spent at once (calmStep: a press counts once, a hold stays a hold).
      happen(calm ? calmStep(run, order, tick) : tick(order));
      teacher.tick(run);
      if (isIsle(run.level)) isleOf().tick(run, DT);
      taught.move += Math.hypot(run.hero.x - run.hero.px, run.hero.z - run.hero.pz);
    }
    if (run.freeze) dt = 0;
  }
  if (loading || loadedStage !== (run.level === 'summit' ? HOME : run.level)) return;
  if (scene && (playable(flow) || flow.state === 'shore') && !(scene.waits && !playing)) {
    scene.t += real;
    rig.shot.free = true;
    scene.frame(Math.min(scene.t, scene.long));
    if (scene.t >= scene.long) endScene();
  }
  // The spoken lines run on the player's time: on while the game or the shore runs, held in a pause.
  // The sacrifice ends in the dark: as Tavi falls past the mountain's foot the picture goes out before the water.
  if (run.level === 'vigil' && flow.state === 'prologue') {
    const S = SACRIFICE, t = run.stepName === 'fall' ? run.stepTick : 0;
    screens.shoreFade(1 - Math.min(1, Math.max(0, (t - S.dark) / 48)));    // cloud over the picture, dark .8 s after the fire
  }
  // The voices live with their place: the prologue's all while it plays, the opening's first; from the dark water only
  // the shore's few, until the last of them has ended; none after. A New Game loads them again.
  const voicesNow = sound.state !== 'running' ? '' : flow.state === 'water' || flow.state === 'shore' ? 'shore' : isPrologue(flow.level) ? 'prologue' : 'none';
  if (voicesNow && voicesNow !== voicesAsked) {
    voicesAsked = voicesNow;
    sound.keepVoices(voicesNow === 'prologue' ? PROLOGUE_VOICES : voicesNow === 'shore' ? SHORE_VOICES : []);
  }
  const speaking = playable(flow) || flow.state === 'shore';
  // In Flick's silence after the isle's memory 3 no face is shown either.
  const line = speaking ? captions.advance(real) : null;
  if (speaking && isIsle(run.level)) view.stage?.spoken?.(line?.name, run);
  warmPaint(line);
  const compact = line?.mood && run?.level === 'summit' && run.enemies.some(e => e.hp > 0);
  const last = line?.name === 'dawnAgain' || line?.name === 'dawnPrettier';
  screens.caption(last ? { ...line, speaker: '', mood: undefined } :
    line?.mood && run?.level === 'isle' && isle?.quiet ? { ...line, mood: undefined } : line, compact);
  // Flick in his lantern speaks with his line's mood (view/flick.js).
  flickTalk.speaking = line?.who === 'flick';
  flickTalk.mood = line?.who === 'flick' ? line.mood ?? 'idle' : 'idle';
  const mix = run.freeze || !playable(flow) || run.status === 'won' ? 1 : pile / DT;
  if (flow.state === 'menu') {
    // The end of the shore scene is also the menu's resting picture.
    if (run.level !== 'summit' && run.hero.z > 90) view.stage.shore.frame(view.stage.shore.long, 0, run, rig, true, view.heroBones); else if (!rig.shot.on) titleShot();
    if (!calm) {
      if (run.hero.z <= 90) titleShot();
      rig.shot.at.x += Math.sin(now * .00011) * .7;
      rig.shot.at.y += Math.sin(now * .00017) * .22;
    }
  }
  // The eye rests with the picture: what it does while nothing is drawn, the hand would not see.
  if (draw && resized) { view.resize(); resized = false; changed = true; }
  const shot = wantsPicture() && view.follow(run, mix, real, calm);
  listenFromCamera();
  syncSoundScene();
  // The isle's sounds are kept by part: the parts he is in or near (src/sound/where.js) load, the others leave.
  soundParts = flow && run ? partsWhere(run, LEVELS[run.level], BY_PART.has(run.level), ['menu', 'shore', 'ready'].includes(flow.state)) : null;
  sound.where(soundParts);
  listenToSteps(0);
  if (playable(flow)) hud(real);
  if (draw || wantsPicture()) { pictureDt += dt; pictureReal += real; }
  if (!draw) return;
  const drawn = view.render(run, mix, pictureDt, pictureReal, calm);
  // The cloak can still be moving long after the rules have entered dawn.
  if (drawn && shot === 'morning' && flow.state === 'playing' && sound.showMorning(run)) syncSoundScene();
  pictureDt = pictureReal = 0;
  changed = resized = false;
  if (playable(flow)) label();
}

function frame(now) {
  if (lost) return;
  requestAnimationFrame(frame);
  if (document.hidden || lab?.held) return;
  const cpu = lab?.measuring || metrics.on ? performance.now() : 0;
  const t = pace.tick(now, !loading && !pictureChange && flow?.state !== 'loading' && wantsPicture());
  advance(t.real * 1000, t.draw);
  if (lab?.measuring) lab.picture(now, t.draw, performance.now() - cpu, cpu - now);
  if (metrics.on) metrics.frame(now, t.draw, cpu, performance.now(), playable(flow) && !still && !loading && !pictureChange ? run : null);
}

let done = -1;
function progress(value) {
  const percent = Math.floor(value * 100);
  if (percent === done) return;
  done = percent;
  const valueAt = String(percent / 100);
  if (ui.loading.style.getPropertyValue('--done') !== valueAt) ui.loading.style.setProperty('--done', valueAt);
}
function loadingError() {
  ui.loading.classList.remove('progress');
  ui.loading.textContent = 'This browser could not start the 3D picture. Try Chrome or Edge, with graphics acceleration on.';
}
function contextLost() {
  if (lost) return;
  if (lab?.speed) { lost = true; lab.failed('The graphics context was lost.'); return; }
  metrics.trouble('lost');
  send({ type: 'lost' });
}
function reload() {
  lost = true;
  screens.water(false, true);
  screens.shoreFade(1);
  document.body.classList.remove('scene');
  // Allow two automatic reloads in a minute, then leave the error on screen.
  const key = 'ruin-isle.context-lost', now = Date.now();
  try {
    if (!lab) {                                   // debug links are guarded too; only the lab's own runs are not
      const raw = JSON.parse(session().getItem(key) ?? '[]');
      const recent = (Array.isArray(raw) ? raw : [raw]).filter(time => Number.isFinite(time) && now - time < 60000);
      if (recent.length >= 2) return queueMicrotask(loadingError);
      session().setItem(key, JSON.stringify([...recent, now]));
    }
  } catch {
    if (performance.now() < 60000 && performance.getEntriesByType('navigation')[0]?.type === 'reload') return queueMicrotask(loadingError);
  }
  queueMicrotask(() => { ui.loading.classList.remove('progress'); ui.loading.textContent = 'One moment.'; });
  setTimeout(() => location.reload(), 100);
}

window.addEventListener('resize', () => { resized = true; hearts = ''; });   // the hearts may wrap otherwise
for (const name of ['error', 'unhandledrejection']) window.addEventListener(name, e => {
  const error = e.error ?? e.reason, where = errorPlace(error, e);
  if (where) metrics.trouble('script', { where, error: error?.name });
});
motion.addEventListener('change', () => { changed = true; });

/** `?lab=bench` is the speed page, for everybody. Plain `?lab` gives the controls of tools/play.py, only in a build made for it. */
async function openLab() {
  const file = params.get('lab') === 'bench' ? './speed.js'
    : LAB && ['127.0.0.1', 'localhost'].includes(location.hostname) ? './control.js' : null;
  if (!file) return;
  const { createLab } = await import(file);
  lab = createLab({
    three: THREE,
    rig, pace, input, advance, pick, canPick, motion, now: clock.now,
    start: part => send({ type: 'lab-start', part }), stop: () => { if (playable(flow) || flow.state === 'choosing') send({ type: 'pause' }); },
    unlock: () => quiet || sound.unlock(), settled: () => sound.settled(), get sound() { return settings.music === 0 && settings.effects === 0 ? 'off' : sound.state; },
    get run() { return run; }, get state() { return flow.state; }, get view() { return view; }, get scene() { return scene; }, get focus() { return screens.focusIndex; },
    get opened() { return opened; },
    say: name => captions.say(name)
  });
}
(async () => {
  if (params.has('lab')) await openLab();
  // The speed page measures a first launch; the lab tools start where an agent asks.
  save = labPage ? { seen: params.get('lab') !== 'bench' && params.get('ftue') !== '1', checkpoint: null } : readSave(local());
  settings = labPage ? { ...DEFAULTS } : readSettings(local());
  apply(settings);
  screens.fill(settings);
  // A ?quality link fixes the picture: the Picture choice says so instead of seeming to do nothing.
  if (quality !== null) {
    for (const radio of ui['settings-form'].elements.namedItem('picture')) radio.disabled = true;
    ui['settings-form'].querySelector('.choice legend').textContent = 'Picture (set by the link)';
  }
  const resume = labPage ? null : readResume(session());
  // Back on the shore or in the meadow after a reload, the first launch was seen, even if storage refused to say so.
  if (resume === 'shore' || resume === 'meadow' || resume === HOME) save = { ...save, seen: true };
  // The isle keeps its own save (app/isle.js): Continue goes on from it. An old meadow checkpoint is not carried over:
  // its player wakes on the isle's shore, the first launch already seen.
  flow = createFlow({ ...save, checkpoint: !!isleOf().game, resume, at });
  show();
  requestAnimationFrame(frame);                          // the pace learns the screen's rate while the place loads
  send({ type: 'boot' });
})().catch(error => { console.error(error); loadingError(); lab?.failed?.('The 3D picture could not start.'); });
