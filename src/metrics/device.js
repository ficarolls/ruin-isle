// What the browser says about the device, in groups: enough to find what runs badly, too little to know a person by.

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

/** An iPad calls itself a Mac, but no Mac has a touch screen. */
export function deviceOf({ userAgent = '', maxTouchPoints = 0 } = {}) {
  const pad = /iPad/.test(userAgent) || /Macintosh/.test(userAgent) && maxTouchPoints > 1;
  const os = /iPhone|iPod/.test(userAgent) || pad ? 'ios' : /Android/.test(userAgent) ? 'android' : /Windows/.test(userAgent) ? 'windows'
    : /Macintosh/.test(userAgent) ? 'mac' : /CrOS/.test(userAgent) ? 'chromeos' : /Linux/.test(userAgent) ? 'linux' : 'other';
  const phone = /iPhone|iPod/.test(userAgent) || os === 'android' && /Mobile/.test(userAgent);
  return { os, device: phone ? 'phone' : pad || os === 'android' ? 'tablet' : 'computer' };
}
