// What the browser says about the hardware: models, which many people share, without drivers, serials or build numbers.

const GROUPS = [
  [/swiftshader|llvmpipe|softpipe|basic render|software/i, 'software'],
  [/adreno\D*(\d)\d\d/i, m => `adreno-${m[1]}xx`], [/adreno/i, 'adreno'], [/mali|immortalis/i, 'mali'], [/xclipse/i, 'xclipse'], [/powervr/i, 'powervr'],
  [/nvidia|geforce|quadro|tegra/i, (m, name) => /rtx/i.test(name) ? 'nvidia-rtx' : /gtx/i.test(name) ? 'nvidia-gtx' : 'nvidia-other'],
  [/radeon|\bamd\b|\bati\b/i, (m, name) => /\b(rx|pro|vii|r[579x])\b/i.test(name) ? 'amd-radeon' : 'amd-built-in'],
  [/intel/i, (m, name) => /\barc\b/i.test(name) ? 'intel-arc' : 'intel-built-in'],
  [/apple/i, 'apple']
];

export function cardGroup(name) {
  if (!name) return 'hidden';
  for (const [pattern, group] of GROUPS) {
    const found = pattern.exec(name);
    if (found) return typeof group === 'string' ? group : group(found, name);
  }
  return 'other';
}

export function cardName(gl) {
  const ext = gl?.getExtension('WEBGL_debug_renderer_info');
  return ext && gl.getParameter(ext.UNMASKED_RENDERER_WEBGL) || null;
}

// A family and the words that may follow it. What is not known here, such as a driver or a number of the board, ends the name.
const CARD = new RegExp('\\b(?:GeForce|Quadro|NVIDIA (?=RTX)|Radeon|Intel|Apple|Adreno|Mali|Immortalis|Xclipse|PowerVR)(?:[ -]?(?:' +
  '[A-Z]{0,2}\\d{1,4}[A-Z]{0,2}|RTX|GTX|GT|MX|RX|Ti|SUPER|XTX?|XL|Pro|PRO|Max|Ultra|Graphics|Laptop|GPU|Ada|Generation|Vega|VII|Series|' +
  'Iris|Xe|Plus|UHD|HD|Arc|Immortalis|Rogue|SGX|GE\\d+|GM\\d+)\\b)+', 'g');

/** The card's own name, out of what the browser wraps around it: `GeForce RTX 4070`, `Apple M1`, `Adreno 740`. */
export function cardModel(name) {
  const found = (name ?? '').replace(/\((?:TM|R)\)/gi, '').replace(/\s+/g, ' ').match(CARD) ?? [];
  return found.sort((a, b) => b.length - a.length)[0]?.slice(0, 40).trim() ?? null;
}

/** A Mac's processor and graphics are one chip, so the card names both: `M1 Pro`. */
export const chipOf = card => /^Apple (M\d.*)/.exec(card ?? '')?.[1];

/** What Chrome and its relatives tell when asked: an Android phone's model, the family of the processor, the system's version. */
export async function hardwareOf(nav = navigator) {
  try {
    const { model, architecture, platformVersion } = await nav.userAgentData.getHighEntropyValues(['model', 'architecture', 'platformVersion']);
    const system = systemOf(nav, platformVersion);
    return { ...(model && { model }), ...(architecture && { cpu_type: architecture }), ...(system && { os_version: system }) };
  } catch { return {}; }                                   // Safari and Firefox do not have it; a browser may refuse
}

/**
 * The system's version. Browsers froze the one in their name: Safari says iOS 18 on every later one, Chrome says Android 10, all say macOS 10.15
 * and Windows 10. So iOS is read from Safari's own version, the same number, and the others from `told`, or left out.
 */
export function systemOf({ userAgent = '', maxTouchPoints = 0 } = {}, told = '') {
  const { os } = deviceOf({ userAgent, maxTouchPoints }), short = version => version?.replace('_', '.').replace(/(\.0)+$/, '');
  if (os === 'ios') return short((/Version\/(\d+\.\d+)/.exec(userAgent) ?? /OS (\d+_\d+)/.exec(userAgent))?.[1]);
  if (os === 'windows') return parseInt(told) >= 13 ? '11' : parseInt(told) > 0 ? '10' : undefined;
  if (os === 'android' || os === 'mac') return short(/^\d+(\.\d+)?/.exec(told)?.[0] ?? /Android (\d+(?:\.\d+)?)(?=[;)])(?!; K\))/.exec(userAgent)?.[1]);
}

/** The kind of gamepad that is plugged in. A browser shows one only after a button on it was pressed. */
export function padOf(pads) {
  const id = [...pads ?? []].find(pad => pad?.connected)?.id;
  if (id === undefined) return 'none';
  return /xbox|xinput|045e/i.test(id) ? 'xbox' : /playstation|dualsense|dualshock|054c/i.test(id) ? 'playstation'
    : /nintendo|joy-con|057e/i.test(id) ? 'nintendo' : 'other';
}

/** An iPad calls itself a Mac, but no Mac has a touch screen. */
export function deviceOf({ userAgent = '', maxTouchPoints = 0 } = {}) {
  const pad = /iPad/.test(userAgent) || /Macintosh/.test(userAgent) && maxTouchPoints > 1;
  const os = /iPhone|iPod/.test(userAgent) || pad ? 'ios' : /Android/.test(userAgent) ? 'android' : /Windows/.test(userAgent) ? 'windows'
    : /Macintosh/.test(userAgent) ? 'mac' : /CrOS/.test(userAgent) ? 'chromeos' : /Linux/.test(userAgent) ? 'linux' : 'other';
  const phone = /iPhone|iPod/.test(userAgent) || os === 'android' && /Mobile/.test(userAgent);
  return { os, device: phone ? 'phone' : pad || os === 'android' ? 'tablet' : 'computer' };
}
