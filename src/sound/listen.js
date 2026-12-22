import { AMBIENCE_NOISE, createEngine, layers } from './engine.js';
import { RECIPES, SOUNDS } from './effects.js';
import { FILES, MUSIC } from './files.js';
import { createQueue } from './queue.js';
import { PARTS, SCENES, createScore } from './score.js';
import { db } from './synth.js';

const RATE = 48000, LEAD = .2;
// ITU-R BS.1770-4, Annex 1 coefficients at 48 kHz.
const shelf = [1.53512485958697, -2.69169618940638, 1.19839281085285, -1.69065929318241, .73248077421585];
const highpass = [1, -2, 1, -1.99004745483398, .99007225036621];
const lu = power => -.691 + 10 * Math.log10(power);

function biquad(input, [b0, b1, b2, a1, a2]) {
  const output = new Float64Array(input.length);
  let x1 = 0, x2 = 0, y1 = 0, y2 = 0;
  for (let i = 0; i < input.length; i++) {
    const x = input[i], y = b0 * x + b1 * x1 + b2 * x2 - a1 * y1 - a2 * y2;
    output[i] = y;
    x2 = x1; x1 = x;
    y2 = y1; y1 = y;
  }
  return output;
}

function loudness(left, right) {
  const l = biquad(biquad(left, shelf), highpass), r = biquad(biquad(right, shelf), highpass);
  const block = RATE * .4, hop = RATE * .1, absolute = [];
  for (let start = 0; start + block <= l.length; start += hop) {
    let energy = 0;
    for (let i = start; i < start + block; i++) energy += l[i] ** 2 + r[i] ** 2;
    const power = energy / block;
    if (lu(power) >= -70) absolute.push(power);
  }
  if (!absolute.length) return -Infinity;
  const average = values => values.reduce((sum, value) => sum + value, 0) / values.length;
  const relative = average(absolute) / 10;
  return lu(average(absolute.filter(power => power >= relative)));
}

function metrics(left, right, leadIn) {
  const window = RATE * .05;
  let peak = 0, clipped = 0, energy = 0, quiet = 0, longest = 0, lead = Infinity;
  for (let i = 0; i < left.length; i++) {
    const l = Math.abs(left[i]), r = Math.abs(right[i]), max = Math.max(l, r);
    peak = Math.max(peak, max);
    clipped += Number(l >= 1) + Number(r >= 1);
    if (lead === Infinity && max > .01) lead = Math.max(0, i / RATE - leadIn);
    energy += l * l + r * r;
    if ((i + 1) % window === 0 || i === left.length - 1) {
      const size = i % window + 1;
      quiet = energy / (size * 2) < 1e-6 ? quiet + size : 0;
      longest = Math.max(longest, quiet);
      energy = 0;
    }
  }
  return { peak: db(peak), lufs: loudness(left, right), clipped, silence: longest / RATE, lead };
}

function wav(left, right) {
  const data = new Uint8Array(44 + left.length * 4), view = new DataView(data.buffer);
  function label(at, letters) {
    for (let i = 0; i < letters.length; i++) data[at + i] = letters.charCodeAt(i);
  }
  label(0, 'RIFF');
  view.setUint32(4, data.length - 8, true);
  label(8, 'WAVEfmt ');
  view.setUint32(16, 16, true);
  view.setUint16(20, 1, true);
  view.setUint16(22, 2, true);
  view.setUint32(24, RATE, true);
  view.setUint32(28, RATE * 4, true);
  view.setUint16(32, 4, true);
  view.setUint16(34, 16, true);
  label(36, 'data');
  view.setUint32(40, data.length - 44, true);
  const pcm = value => Math.round(Math.min(1, Math.max(-1, value)) * (value < 0 ? 32768 : 32767));
  for (let i = 0; i < left.length; i++) {
    view.setInt16(44 + i * 4, pcm(left[i]), true);
    view.setInt16(46 + i * 4, pcm(right[i]), true);
  }
  if (data.toBase64) return data.toBase64();
  let binary = '';
  for (let i = 0; i < data.length; i += 8192) binary += String.fromCharCode(...data.subarray(i, i + 8192));
  return btoa(binary);
}

function makeEngine(seconds, options) {
  const context = new OfflineAudioContext(2, Math.ceil(seconds * RATE), RATE);
  const engine = createEngine(() => context, options);
  engine.unlock(true);
  if (!engine.open) throw new Error('Offline audio engine did not start');
  return { context, engine };
}

export async function renderAll() {
  // The bank holds every place's sounds at once, more than the game ever keeps (sound.test.js checks each place).
  const bank = makeEngine(.05, { limit: Infinity });
  await createQueue(bank.engine, null, { every: true }).drain();
  await bank.context.startRendering();
  // Every piece of every music loop, decoded here; the game decodes each when it is due.
  const music = {};
  for (const [name, files] of Object.entries(MUSIC)) {
    music[name] = [];
    for (const file of files) {
      const response = await fetch(`./music/${file}`);
      if (!response.ok) throw new Error(`Music ${file} is unavailable`);
      music[name].push(await bank.context.decodeAudioData(await response.arrayBuffer()));
    }
  }
  const output = [];

  async function capture(name, kind, seconds, render, leadIn = 0) {
    const { context, engine } = makeEngine(seconds);
    const load = key => engine.keep(key, bank.engine.buffer(key));
    render(engine, load);
    const buffer = await context.startRendering();
    const left = buffer.getChannelData(0), right = buffer.getChannelData(1);
    output.push({ name, kind, wav: wav(left, right), ...metrics(left, right, leadIn) });
  }
  function scene(engine, load, name, fires) {
    if (Object.keys(SCENES[name].ambience).length) {
      load(AMBIENCE_NOISE);
      for (const layer of layers) if (bank.engine.ready(layer)) load(layer);
    }
    for (const part of Object.keys(SCENES[name].parts)) {
      if (PARTS[part]) load(part);
    }
    const score = createScore(engine, { piece: (track, index) => music[track][index] });
    score.scene(name, { fires, now: true });
    score.air(0);
  }
  for (const name of Object.keys(SCENES)) {
    await capture(name, 'scene', 16, (engine, load) => scene(engine, load, name, 4));
  }
  await capture('hush-2', 'scene', 16, (engine, load) => scene(engine, load, 'hush', 2));
  // Each music loop alone across its seam, as the game joins its pieces: the last piece, then the first two.
  for (const [name, pieces] of Object.entries(music)) {
    const order = [pieces.at(-1), pieces[0], pieces[1]];
    await capture(`music-${name}`, 'music', order.reduce((sum, b) => sum + b.duration, 0), engine => {
      const track = engine.track();
      track.gain.setValueAtTime(1, 0);
      let at = 0;
      for (const buffer of order) { track.play(buffer, at); at += buffer.duration; }
    });
  }
  // Each ambience layer alone, at the swell the storm gives it: 16 s, so a recorded loop is heard across its seam.
  const swell = { wind: .16, rain: .84, sea: .73 };
  for (const name of layers) {
    await capture(`air-${name}`, 'air', 16, (engine, load) => {
      load(AMBIENCE_NOISE);
      if (bank.engine.ready(name)) load(name);
      engine.air(name, 1, .005);
      engine.swell(name, swell[name], .005);
    });
  }
  for (const name of new Set([...Object.keys(RECIPES), ...Object.keys(FILES).filter(file => !layers.includes(file))])) {
    await capture(name, 'effect', bank.engine.buffer(name).duration + .3, (engine, load) => {
      load(name);
      engine.play(name, { at: LEAD });
    }, LEAD);
  }
  await capture('worst-overlap', 'mix', 6, (engine, load) => {
    scene(engine, load, 'fight', 4);
    const hit = SOUNDS.hit.choose({ enemyType: 'warden', index: 2 });
    for (const name of ['thunder0', 'crumble', 'strikeWarden', ...hit]) {
      load(name);
      engine.play(name, { at: 1 });
    }
  });
  return output;
}
