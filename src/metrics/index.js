// How the game runs for its players: one summary per place played, how long places load, and what broke.
// docs/metrics.md says what each field means.
import { config } from './config.js';
import { createFrames } from './frames.js';
import { createCardProbe } from './card.js';
import { cardGroup, cardModel, cardName, chipOf, deviceOf, hardwareOf, padOf, systemOf } from './device.js';
import { iphoneOf } from './iphone.js';
import { ABOUT, EVENTS, cleaned, counts, createSender } from './send.js';
import { LEVELS, isIsle } from '../levels/index.js';

const SHORTEST = 3;                                        // seconds: a shorter stay says nothing
const OWN_FILE = /([\w-]+\.js):(\d+):(\d+)/;

/** Where in the game's own files an error came from; null for one of an extension or the browser. */
export function errorPlace(error, event = {}, origin = location.origin) {
  const lines = [event.filename && `${event.filename}:${event.lineno}:${event.colno}`, ...String(error?.stack ?? '').split('\n')];
  const own = lines.find(line => line && line.includes(origin) && OWN_FILE.test(line));
  return own ? OWN_FILE.exec(own)[0] : null;
}

/** `game` gives the pace, the input, the view, the settings and the run, as they are when asked. */
export function createMetrics(game) {
  const real = counts(config);
  const sender = real ? createSender(config, () => { const file = './stats.js'; return import(file); }) : null;
  const frames = createFrames(), probe = real ? createCardProbe(frames.sample) : null, told = new Set();
  let hardware = {};
  if (real) hardwareOf().then(found => { hardware = found; });
  let on = false, level = null, step = null, falls = 0, order = 0, about = null, seen = false, loadedOnce = false;
  let base = null;                                          // the play counts when this place began
  let isleWas = null;                                       // where the isle stood in the frame before: the part being left
  let fight = null;                                         // how its boss fight stood at the step's last frame
  let boss = null;                                          // the id of the boss on the last frame
  const fightBox = {};
  // A copy, so the next reading never changes the one kept.
  const read = at => { const out = game.duel?.(fightBox, at); return out ? { ...out } : null; };

  /** What does not change while the page is open. Without a view, when 3D did not start, the card stays unknown. */
  function describe(view) {
    const gl = view?.renderer.getContext(), fullName = cardName(gl), card = cardModel(fullName) ?? undefined;
    const kind = deviceOf(navigator), system = systemOf(navigator);
    return {
      visit: about?.visit ?? crypto.randomUUID?.().slice(0, 13), version: VERSION, ...kind, os_version: system,
      cores: navigator.hardwareConcurrency, memory_gb: navigator.deviceMemory, card_group: cardGroup(fullName), card, chip: chipOf(card),
      ...(kind.os === 'ios' && kind.device === 'phone' && iphoneOf({ width: innerWidth, screenWidth: screen.width, ratio: devicePixelRatio, ios: parseInt(system),
        bc: gl?.getSupportedExtensions()?.includes('WEBGL_compressed_texture_s3tc') }))
    };
  }
  function tell(name, data, leaving) {
    // A level of the lab (the yard) is never told, whatever the page.
    if (LEVELS[data.level]?.lab) return;
    const { pace, input, view, settings } = game;
    if (!about || view && !seen) about = describe(view);
    seen ||= !!view;
    const size = view?.size;
    sender.send(name, { ...cleaned(EVENTS[name], data), ...cleaned(ABOUT, { ...about, ...hardware, order: order++,
      screen_hz: pace.rate, picture_w: size?.w, picture_h: size?.h, pixel_ratio: Math.round(devicePixelRatio * 100) / 100,
      control: input.device, pad: padOf(navigator.getGamepads?.()), touch_screen: navigator.maxTouchPoints > 0,
      picture_setting: settings.picture, music_setting: settings.music, effects_setting: settings.effects, shake_setting: settings.shake, camera_setting: settings.camera }) }, leaving);
  }
  /** The end of a place: its summary goes out, and the next count starts at nothing. */
  function finish(end) {
    if (!on || level === null) return;
    // How the place was played: blows taken, rolls, seconds at full run, lessons left undone.
    const now = game.tally?.() ?? {}, play = Object.fromEntries(Object.entries(now).map(([k, v]) => [k, v - (base?.[k] ?? v)]));
    if (frames.seconds >= SHORTEST) tell('place_played', { level, step, end, falls, ...play, ...fight,
      ...(isIsle(level) ? isleWas : null), ...frames.summary(), tier: game.view?.size.tier }, end === 'hidden');
    level = step = fight = null;
    falls = 0;
    frames.clear();
    probe.forget();
  }
  return {
    get on() { return on; },
    /** The player's switch in Settings. */
    allow(value) {
      if (!real || on === value) return;
      on = value;
      sender.allow(value);
      level = step = null;
      falls = 0;
      frames.clear();
      probe.forget();
      if (on && loadedOnce) sender.start();
    },
    /** After each callback; `run` is null while nothing is played. */
    frame(now, draws, started, ended, run) {
      if (!run) { frames.rest(); return; }
      // On the isle a step is a part's: where visits end shows by part and step.
      const here = isIsle(run.level) ? `${run.part}.${run.stepName}` : run.stepName;
      if (run.level !== level || here !== step) {
        // The fight's end and the next step come in one tick: read how it ended before the summary goes, but only if
        // the same boss stood there on the frame before (the guardian that wakes with the next step is not the crowd's).
        if (level === run.level && (game.boss?.() ?? null) === boss) fight = read(step) ?? fight;
        finish('next');
        level = run.level;
        step = here;
        base = game.tally?.() ?? null;
        fight = null;
      }
      // Read while the step is still this one: at its end the run already stands in the next; the isle's summary
      // is the part's own, though the hero already stands in the next one.
      fight = read(step) ?? fight;
      boss = game.boss?.() ?? null;
      if (isIsle(run.level)) isleWas = game.isle?.() ?? null;
      const { pace } = game, cpu = ended - started;
      frames.frame(now, draws, cpu, started - now, pace);
      if (draws) probe.drawn(game.view.renderer.getContext(), pace.every * 1000 / pace.rate, cpu);
    },
    finish,
    fell() { falls++; },
    /** A guardian of the isle woke: tries and help, by count of fires. */
    won(data) { if (on) tell('fight_won', data); },
    loaded(place, ms) {
      if (!on) return;
      tell('place_loaded', { level: place, ms: Math.round(ms), first: !loadedOnce });
      loadedOnce = true;
      sender.start();
    },
    /** Each kind of trouble once per page. */
    trouble(kind, data = {}) {
      const key = `${kind} ${data.where ?? ''}`;
      if (!on || told.has(key) || told.size > 9) return;
      told.add(key);
      tell('trouble', { kind, level: level ?? undefined, step: step ?? undefined, ...data }, kind === 'lost');
      sender.start();
    }
  };
}
