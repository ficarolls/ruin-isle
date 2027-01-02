export const SETTINGS_KEY = 'ruin-isle.settings';
export const DEFAULTS = { music: .8, effects: .9, camera: 1, shake: 1, picture: 'auto', stats: 'on', flick: 'often' };

function number(value, key, min = 0, max = 1) {
  const n = value?.[key];
  return Number.isFinite(n) && n >= min && n <= max ? n : DEFAULTS[key];
}

export function clean(value) {
  return {
    music: number(value, 'music'), effects: number(value, 'effects'), camera: number(value, 'camera', .5, 2),
    shake: number(value, 'shake'), picture: ['auto', 'sharp', 'smooth'].includes(value?.picture) ? value.picture : DEFAULTS.picture,
    stats: value?.stats === 'off' ? 'off' : 'on',
    // How often Flick talks on the way (talk spec): his story lines are said either way.
    flick: value?.flick === 'rarely' ? 'rarely' : 'often'
  };
}

export function readSettings(storage) {
  try {
    const raw = storage.getItem(SETTINGS_KEY);
    if (raw == null && storage.getItem('ruin-isle.sound') === 'off') return { ...DEFAULTS, music: 0, effects: 0 };
    return clean(JSON.parse(raw));
  } catch { return { ...DEFAULTS }; }
}

export function writeSettings(storage, settings) {
  try {
    storage.setItem(SETTINGS_KEY, JSON.stringify(clean(settings)));
    return true;
  } catch { return false; }
}
