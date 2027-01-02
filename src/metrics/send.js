// The way out. Only the events and fields named here leave the device, each checked; everything else is dropped.
import { BANDS, bandName } from './frames.js';

const LEVELS = ['vigil', 'meadow', 'isle'];
// The isle: its parts, the pages of the Book of Falls (src/app/book.js) and the guardians, by name only.
const PARTS = ['meadow', 'hearth', 'forest', 'cave', 'shore', 'summit', 'yard'];
const FALLS = ['gravity', 'gravityAgain', 'goat', 'timber', 'structural', 'warm', 'gourd', 'chain', 'bees', 'cannonball', 'tide', 'ring',
  'mushroom', 'butterKnife', 'shallow', 'glide', 'tree', 'lantern', 'cart', 'roll', 'hand', 'teacher', 'king', 'again', 'outnumbered'];
const oneOf = (...values) => value => values.includes(value);
const word = value => typeof value === 'string' && /^[\w.-]{1,24}$/.test(value);
const name = value => typeof value === 'string' && /^[\w .+()-]{1,40}$/.test(value);          // a model's name
const names = value => typeof value === 'string' && value.length <= 60 && value.split(' / ').every(name);       // the models it may be
const flag = value => typeof value === 'boolean';
const number = (max = 1e7) => value => Number.isFinite(value) && value >= 0 && value <= max;
const count = number(), ms = number(6e5), share = number(1);

export const EVENTS = {
  place_played: {
    level: oneOf(...LEVELS), step: word, end: oneOf('next', 'over', 'hidden'), falls: count, seconds: count,
    hits: count, rolls: count, run_s: count, hints: count, foe_left: number(100), foe_beaten: flag,
    powers_taken: number(4), fight_end: oneOf('won', 'lost', 'late'),
    fps: number(500), drawn: count, missed: count, missed_share: share, frame_p50: ms, frame_p95: ms, longest_ms: ms,
    ...Object.fromEntries(BANDS.map((_, i) => [bandName(i), count])),
    cpu_avg: ms, cpu_p95: ms, card_p50: ms, card_p95: ms, browser_p50: ms, browser_p95: ms,
    held_by: oneOf('none', 'game', 'page', 'card', 'browser', 'unclear'), late_pace: count, late_game: count, late_page: count, late_other: count,
    tier: oneOf(0, 1, 2, 3), scale: share, detail: share, slow: flag,
    // On the isle: where, which fire by count, how one died most, minutes since the game began. Never a place in metres.
    part: oneOf(...PARTS), fire: number(4), main_cause: oneOf(...FALLS), minutes: number(6000)
  },
  // A guardian woken on the isle: after how many tries, with help or not.
  fight_won: { guard: word, part: oneOf(...PARTS), fire: number(4), tries: count, help: flag, minutes: number(6000) },
  place_loaded: { level: oneOf(...LEVELS), ms, first: flag },
  trouble: { kind: oneOf('start', 'load', 'lost', 'script'), level: oneOf(...LEVELS), step: word, late: flag,
    error: value => /^[A-Z]\w{1,39}$/.test(value), where: value => /^[\w-]{1,24}\.js:\d+:\d+$/.test(value) }
};
// What every event carries.
export const ABOUT = {
  visit: word, order: count, version: word, device: oneOf('phone', 'tablet', 'computer'), os: word, os_version: word,
  model: names, chip: names, cpu_type: word, card_group: word, card: name,
  cores: number(1024), memory_gb: number(4096), memory_by_model: names, screen_hz: number(1000), picture_w: number(1e5), picture_h: number(1e5), pixel_ratio: number(16),
  control: oneOf('keys', 'pad', 'touch'), pad: oneOf('none', 'xbox', 'playstation', 'nintendo', 'other'), touch_screen: flag,
  picture_setting: oneOf('auto', 'sharp', 'smooth'), music_setting: share, effects_setting: share, shake_setting: share, camera_setting: number(2)
};

/** The known fields with sound values; a field that is not known or not sound is left out. */
export function cleaned(fields, data) {
  const out = {};
  for (const [name, sound] of Object.entries(fields)) if (data[name] !== undefined && sound(data[name])) out[name] = data[name];
  return out;
}

const OWN = 'ruin-isle.no-stats';
const CAMPAIGN = /^utm_(source|medium|campaign|content|term)$/, URLS = ['$current_url', '$referrer'];
// Links that change the game, or how it draws, show no player's game.
const DEBUG = ['lab', 'level', 'step', 'seed', 'quality'];

/** An address without its query and hash, except where the visitor came from. */
export function cleanUrl(value) {
  let url;
  try { url = new URL(value); } catch { return undefined; }
  if (!/^https?:$/.test(url.protocol)) return undefined;
  url.search = new URLSearchParams([...url.searchParams].filter(([key]) => CAMPAIGN.test(key))).toString();
  url.hash = url.username = url.password = '';
  return url.href;
}

/** The last look at an event: what the library adds by itself, such as the click numbers of ad networks, stays here. */
export function onlyKnown(event) {
  const own = { ...ABOUT, ...EVENTS[event.event] }, properties = {};
  for (const [key, value] of Object.entries(event.properties ?? {})) {
    if (value == null || !(key[0] === '$' || CAMPAIGN.test(key) || key === 'token' || key === 'distinct_id' || Object.hasOwn(own, key))) continue;
    properties[key] = URLS.includes(key) && value !== '$direct' ? cleanUrl(value) : value;
  }
  const { $set, $set_once, ...rest } = event;
  return { ...rest, properties };
}

/** Real players only; `robots` lets tools/metrics.py in. The author marks a browser of their own with ?nostats, and takes it back with ?stats. */
export function counts({ key, host, sites = [], robots = false }, env = globalThis) {
  const params = new URLSearchParams(env.location?.search);
  let own = params.has('nostats');
  try {
    if (own) env.localStorage.setItem(OWN, '1');
    else if (params.has('stats')) env.localStorage.removeItem(OWN);
    own ||= env.localStorage.getItem(OWN) === '1';
  } catch { /* blocked storage: the link alone decides */ }
  const { navigator: nav } = env;
  return !!key && !!host && !own && sites.includes(env.location?.hostname) &&
    (robots || !nav?.webdriver && !DEBUG.some(name => params.has(name))) && nav?.doNotTrack !== '1' && !nav?.globalPrivacyControl;
}

export function createSender(config, load) {
  let allowed = true, client = null, starting = false, waiting = [];
  function start() {
    if (starting || !allowed) return;
    starting = true;
    load().then(({ default: posthog }) => {
      if (!allowed) { starting = false; return; }
      posthog.init(config.key, {
        api_host: config.host, ui_host: config.ui, defaults: '2026-08-30',
        cookieless_mode: 'always', person_profiles: 'never', request_batching: false,
        autocapture: false, capture_pageview: true, capture_pageleave: false, capture_heatmaps: false, capture_dead_clicks: false,
        capture_performance: false, capture_exceptions: false, rageclick: false, disable_session_recording: true, disable_surveys: true,
        disable_product_tours: true, disable_conversations: true, disable_external_dependency_loading: true, advanced_disable_flags: true,
        opt_out_useragent_filter: !!config.robots,
        before_send: event => allowed && event ? onlyKnown(event) : null,
        loaded(instance) {
          client = instance;
          for (const [name, data, at] of waiting.splice(0)) client.capture(name, data, { timestamp: at });
        }
      });
    }).catch(() => { waiting = []; });                    // a blocker or no network: the game goes on without
  }
  return {
    start,
    /** `leaving`: the page may be gone in a moment, so the browser itself must see it through. */
    send(name, data, leaving = false) {
      if (!allowed) return;
      if (client) {
        try { client.capture(name, data, leaving ? { transport: 'sendBeacon' } : undefined); } catch { /* never the player's problem */ }
      } else if (waiting.length < 32) waiting.push([name, data, new Date()]);
    },
    allow(value) {
      allowed = value;
      if (!value) waiting = [];
    }
  };
}
