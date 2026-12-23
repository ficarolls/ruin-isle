import assert from 'node:assert/strict';
import test from 'node:test';
import { BANDS, bandName, createFrames } from '../src/metrics/frames.js';
import { cardGroup, cardModel, chipOf, deviceOf, hardwareOf, padOf, systemOf } from '../src/metrics/device.js';
import { iphoneOf } from '../src/metrics/iphone.js';
import { ABOUT, EVENTS, cleanUrl, cleaned, counts, createSender, onlyKnown } from '../src/metrics/send.js';
import { errorPlace } from '../src/metrics/index.js';

const pace = (rate = 60, every = 1) => ({ rate, every, scale: 1, detail: 1, slow: false });
/** Plays `n` pictures `gap` ms apart. */
function play(frames, n, { gap = 1000 / 60, cpu = 4, wait = 0, from = 0, rhythm = pace() } = {}) {
  let now = from;
  for (let i = 0; i < n; i++, now += gap) frames.frame(now, true, cpu, wait, rhythm);
  return now;
}

test('a steady place misses nothing, also with jittery stamps', () => {
  const frames = createFrames();
  for (let i = 0; i < 600; i++) frames.frame(i * 1000 / 60 + (i % 2 ? 3 : -3), true, 4, 0, pace());
  const s = frames.summary();
  assert.equal(s.missed, 0);
  assert.equal(s.held_by, 'none');
  assert.equal(s.seconds, 10);
  assert.ok(Math.abs(s.fps - 60) < .3, s.fps);
  assert.ok(Math.abs(s.cpu_avg - 4) < .01);
  assert.equal(BANDS.reduce((sum, _, i) => sum + s[bandName(i)], 0), 599);
});

test('a pause costs nothing, a gap in play does', () => {
  const frames = createFrames();
  let now = play(frames, 1200);
  frames.rest();
  now = play(frames, 600, { from: now + 60000 });
  assert.equal(frames.summary().seconds, 30);
  assert.equal(frames.summary().missed, 0);
  play(frames, 60, { from: now + 200 });
  assert.equal(frames.summary().missed, 12);
  assert.ok(frames.summary().longest_ms >= 200);
});

test('a device that slept is not a late picture', () => {
  const frames = createFrames();
  const now = play(frames, 60);
  play(frames, 60, { from: now + 20000 });
  assert.equal(frames.summary().missed, 0);
  assert.equal(frames.summary().seconds, 2);
});

test('every second refresh of a 120 Hz screen is a whole rhythm', () => {
  const frames = createFrames(), rhythm = pace(120, 2);
  for (let i = 0; i < 1200; i++) frames.frame(i * 1000 / 120, i % 2 === 0, 4, 0, rhythm);
  const s = frames.summary();
  assert.equal(s.missed, 0);
  assert.ok(Math.abs(s.fps - 60) < .3, s.fps);
});

test('the summary names what held the pictures up', () => {
  const slow = 1000 / 30, slot = 1000 / 60;
  const held = (options, sample, n = 20) => {
    const frames = createFrames();
    play(frames, 600, { gap: slow, ...options });
    if (sample) for (let i = 0; i < n; i++) frames.sample(slot, ...sample);
    return frames.summary().held_by;
  };
  assert.equal(held({ cpu: 20 }), 'game');
  assert.equal(held({}, [4, 2, 24]), 'card');
  assert.equal(held({}, [4, 14, 6]), 'browser');
  assert.equal(held({ wait: 9 }), 'page');
  assert.equal(held({}, [4, 2, 6]), 'unclear');
  assert.equal(held({}, [4, 2, 24], 3), 'unclear', 'three samples prove nothing');
});

test('a summary fits the fields that may be sent, whole', () => {
  const frames = createFrames();
  play(frames, 600, { gap: 1000 / 30 });
  for (let i = 0; i < 20; i++) frames.sample(16.7, 4, 2, 100);
  const sent = { level: 'vigil', step: 'king', end: 'next', falls: 0, hits: 2, rolls: 3, run_s: 4, hints: 0, foe_left: 40, foe_beaten: false, powers_taken: 3, fight_end: 'late', tier: 0, part: 'meadow', fire: 1, main_cause: 'goat', minutes: 4, ...frames.summary() };
  assert.deepEqual(Object.keys(cleaned(EVENTS.place_played, sent)).sort(), Object.keys(EVENTS.place_played).sort());
  assert.deepEqual(cleaned(EVENTS.place_played, sent), sent);
});

test('unknown and unsound fields never leave', () => {
  assert.deepEqual(cleaned(EVENTS.trouble, { kind: 'script', message: 'Bob at C:/Users/bob', error: 'TypeError', where: 'main.js:1:200', step: 'a b' }),
    { kind: 'script', error: 'TypeError', where: 'main.js:1:200' });
  assert.deepEqual(cleaned(EVENTS.trouble, { kind: 'other', where: 'https://x/main.js:1:2' }), {});
  assert.equal(cleanUrl('https://u:p@a.b/c?token=1&utm_source=x#h'), 'https://a.b/c?utm_source=x');
  assert.equal(cleanUrl('android-app://com.x'), undefined);
});

test('what the library adds by itself stays here', () => {
  const event = onlyKnown({ event: 'place_loaded', $set: { a: 1 }, $set_once: { b: 1 }, properties: { $os: 'iOS', $current_url: 'https://a.b/?fbclid=7#x',
    $referrer: '$direct', token: 't', distinct_id: 'd', fbclid: '7', gclid: null, title: 'x', utm_source: 'mail', level: 'vigil', ms: 5, falls: 1 } });
  assert.deepEqual(event, { event: 'place_loaded', properties: { $os: 'iOS', $current_url: 'https://a.b/', $referrer: '$direct', token: 't', distinct_id: 'd',
    utm_source: 'mail', level: 'vigil', ms: 5 } });
});

test('cards become groups', () => {
  for (const [name, group] of [
    ['ANGLE (NVIDIA, NVIDIA GeForce RTX 4070 (0x00002786) Direct3D11 vs_5_0 ps_5_0, D3D11)', 'nvidia-rtx'],
    ['NVIDIA GeForce GTX 1060/PCIe/SSE2', 'nvidia-gtx'], ['Quadro P2000', 'nvidia-other'],
    ['ANGLE (AMD, AMD Radeon RX 6700 XT Direct3D11 vs_5_0 ps_5_0, D3D11)', 'amd-radeon'],
    ['ANGLE (AMD, AMD Radeon(TM) Graphics (0x00001638) Direct3D11 vs_5_0 ps_5_0, D3D11)', 'amd-built-in'],
    ['ANGLE (Intel, Intel(R) Iris(R) Xe Graphics (0x000046A6) Direct3D11, D3D11)', 'intel-built-in'], ['Intel(R) Arc(TM) A770 Graphics', 'intel-arc'],
    ['ANGLE (Apple, ANGLE Metal Renderer: Apple M1, Unspecified Version)', 'apple'], ['Apple GPU', 'apple'],
    ['ANGLE (Qualcomm, Adreno (TM) 740, OpenGL ES 3.2)', 'adreno-7xx'], ['Mali-G78', 'mali'], ['ANGLE (Samsung Xclipse 940)', 'xclipse'],
    ['ANGLE (Google, Vulkan 1.3.0 (SwiftShader Device (Subzero) (0x0000C0DE)), SwiftShader driver)', 'software'], ['Something new', 'other'], [null, 'hidden']
  ]) assert.equal(cardGroup(name), group, name);
});

test('the card is named without its wrapping', () => {
  for (const [name, model] of [
    ['ANGLE (NVIDIA, NVIDIA GeForce RTX 4070 (0x00002786) Direct3D11 vs_5_0 ps_5_0, D3D11)', 'GeForce RTX 4070'],
    ['ANGLE (NVIDIA, NVIDIA GeForce RTX 3060 Laptop GPU (0x00002520) Direct3D11 vs_5_0 ps_5_0, D3D11-31.0.15.3623)', 'GeForce RTX 3060 Laptop GPU'],
    ['ANGLE (NVIDIA, Vulkan 1.3.205 (NVIDIA NVIDIA GeForce RTX 3060 (0x00002504)), NVIDIA-510.47.3.0)', 'GeForce RTX 3060'],
    ['ANGLE (NVIDIA Corporation, NVIDIA GeForce GTX 1060/PCIe/SSE2, OpenGL 4.5.0)', 'GeForce GTX 1060'], ['NVIDIA GeForce GTX 1060/PCIe/SSE2', 'GeForce GTX 1060'],
    ['ANGLE (AMD, AMD Radeon(TM) Graphics (0x00001638) Direct3D11 vs_5_0 ps_5_0, D3D11)', 'Radeon Graphics'],
    ['AMD Radeon RX 6700 XT (radeonsi, navi22, LLVM 15.0.7, DRM 3.49)', 'Radeon RX 6700 XT'],
    ['ANGLE (AMD, AMD Radeon RX 6700 XT (radeonsi, navi22, LLVM 15.0.7), OpenGL 4.6)', 'Radeon RX 6700 XT'],
    ['ANGLE (Intel, Intel(R) Iris(R) Xe Graphics (0x000046A6) Direct3D11 vs_5_0 ps_5_0, D3D11)', 'Intel Iris Xe Graphics'],
    ['Mesa Intel(R) UHD Graphics 620 (KBL GT2)', 'Intel UHD Graphics 620'],
    ['ANGLE (Apple, ANGLE Metal Renderer: Apple M1 Pro, Unspecified Version)', 'Apple M1 Pro'], ['Apple GPU', 'Apple GPU'],
    ['ANGLE (Qualcomm, Adreno (TM) 740, OpenGL ES 3.2 V@0676.0)', 'Adreno 740'], ['Adreno (TM) 740', 'Adreno 740'],
    ['ANGLE (ARM, Mali-G715-Immortalis MC11, OpenGL ES 3.2)', 'Mali-G715-Immortalis MC11'], ['ANGLE (Samsung Xclipse 940) on Vulkan 1.3.279', 'Xclipse 940'],
    ['NVIDIA RTX A2000 Laptop GPU', 'NVIDIA RTX A2000 Laptop GPU'], ['Intel(R) Arc(TM) A770 Graphics', 'Intel Arc A770 Graphics'], ['Intel(R) HD Graphics 4000', 'Intel HD Graphics 4000'],
    ['ANGLE (AMD, AMD Radeon 780M Graphics (0x000015BF) Direct3D11, D3D11)', 'Radeon 780M Graphics'], ['PowerVR Rogue GE8320', 'PowerVR Rogue GE8320'],
    ['ANGLE (Google, Vulkan 1.3.0 (SwiftShader Device (Subzero) (0x0000C0DE)), SwiftShader driver)', null], ['Bob\'s own card', null], ['', null], [null, null]
  ]) assert.equal(cardModel(name), model, name);
});

test('the hardware a browser tells when asked, and one that refuses', async () => {
  const says = values => ({ userAgentData: { getHighEntropyValues: async () => values } });
  assert.deepEqual(await hardwareOf(says({ model: 'Pixel 9', architecture: '', platform: 'Android' })), { model: 'Pixel 9' });
  assert.deepEqual(await hardwareOf(says({ model: '', architecture: 'x86' })), { cpu_type: 'x86' });
  assert.deepEqual(await hardwareOf({}), {});
  assert.deepEqual(await hardwareOf({ userAgentData: { getHighEntropyValues: async () => { throw new Error('no'); } } }), {});
});

test('an iPhone is narrowed down to the models it may be', () => {
  const is = (screen, model, chip, memory_by_model) => assert.deepEqual(iphoneOf(screen), { model, ...(chip && { chip, memory_by_model }) }, JSON.stringify(screen));
  // A real phone told a screen rounded to 414, and a window of 430. The 14 Pro Max and the 15 Pro Max differ only in the formats.
  is({ width: 430, screenWidth: 414, ratio: 3, ios: 27, bc: false }, 'iPhone 14 Pro Max / 15 Plus', 'A16', '6');
  is({ width: 430, screenWidth: 430, ratio: 3, ios: 27, bc: true }, 'iPhone 15 Pro Max / 16 Plus', 'A17 Pro / A18', '8');
  is({ width: 932, screenWidth: 430, ratio: 3, ios: 27 }, 'iPhone 14 Pro Max / 15 Plus / 15 Pro Max / 16 Plus', 'A16 / A17 Pro / A18', '6 / 8');
  is({ width: 402, screenWidth: 414, ratio: 3, ios: 26, bc: true }, 'iPhone 16 Pro / 17 / 17 Pro / 18 Pro', 'A18 Pro / A19 / A19 Pro / A20 Pro', '8 / 12');
  is({ width: 390, screenWidth: 390, ratio: 3, ios: 26, bc: true }, 'iPhone 16e / 17e', 'A18 / A19', '8');
  is({ width: 414, screenWidth: 414, ratio: 2, ios: 18, bc: false }, 'iPhone XR / 11', 'A12 / A13', '3 / 4');
  is({ width: 414, screenWidth: 414, ratio: 2, ios: 26, bc: false }, 'iPhone 11', 'A13', '4');
  is({ width: 382, screenWidth: 390, ratio: 3, ios: 27, bc: true }, 'iPhone Duo', 'A20 Pro', '12');
  is({ width: 506, screenWidth: 430, ratio: 3, ios: 27, bc: false }, 'iPhone 14 Pro Max / 15 Plus', 'A16', '6');     // the page made smaller
  is({ width: 506, screenWidth: 414, ratio: 3, ios: 27, bc: false }, 'iPhone');                                         // and the screen rounded
  is({ width: 375, screenWidth: 375, ratio: 3, ios: 27, bc: false }, 'iPhone', 'A13 / A14 / A15 / A16', '4 / 6');       // a small one, or a big one zoomed
  is({ width: 999, screenWidth: 999, ratio: 3, ios: 30, bc: true }, 'iPhone');                                          // newer than the table
});

test('every answer about an iPhone may be sent', () => {
  for (const width of [320, 375, 382, 390, 393, 402, 414, 420, 428, 430, 440]) for (const ratio of [2, 3]) for (const ios of [15, 16, 18, 27]) for (const bc of [true, false, undefined]) {
    const found = iphoneOf({ width, screenWidth: width, ratio, ios, bc });
    assert.deepEqual(cleaned(ABOUT, found), found);
  }
});

test('the system\'s version is the real one, not the frozen one', () => {
  const iphone = 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_7 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) ', mac = 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) ';
  for (const [userAgent, told, version, maxTouchPoints] of [
    [iphone + 'Version/27.3 Mobile/15E148 Safari/604.1', '', '27.3'], [iphone + 'Version/26.0 Mobile/15E148 Safari/604.1', '', '26'],
    [iphone.replace('18_7', '17_2_1') + 'CriOS/159.0 Mobile/15E148 Safari/604.1', '', '17.2'],
    [mac + 'AppleWebKit/605.1.15 (KHTML, like Gecko) Version/27.1 Safari/605.1.15', '', '27.1', 5],
    [mac + 'AppleWebKit/605.1.15 (KHTML, like Gecko) Version/27.1 Safari/605.1.15', '', undefined], [mac + 'Chrome/159.0.0.0', '26.2.0', '26.2'],
    ['Mozilla/5.0 (Windows NT 10.0; Win64; x64) Chrome/159.0.0.0', '19.0.0', '11'], ['Mozilla/5.0 (Windows NT 10.0; Win64; x64) Chrome/159.0.0.0', '10.0.0', '10'],
    ['Mozilla/5.0 (Windows NT 10.0; Win64; x64; rv:150.0) Firefox/150.0', '', undefined],
    ['Mozilla/5.0 (Linux; Android 10; K) Chrome/159.0.0.0 Mobile Safari/537.36', '16.0.0', '16'], ['Mozilla/5.0 (Linux; Android 10; K) Chrome/159.0.0.0 Mobile Safari/537.36', '', undefined],
    ['Mozilla/5.0 (Android 15; Mobile; rv:150.0) Gecko/150.0 Firefox/150.0', '', '15'], ['Mozilla/5.0 (X11; Linux x86_64) Chrome/159.0.0.0', '6.5.0', undefined]
  ]) assert.equal(systemOf({ userAgent, maxTouchPoints }, told), version, `${userAgent} ${told}`);
});

test('a Mac\'s processor is named by its card', () => {
  assert.equal(chipOf('Apple M1 Pro'), 'M1 Pro');
  for (const card of ['Apple GPU', 'GeForce RTX 4070', undefined]) assert.equal(chipOf(card), undefined);
});

test('gamepads become kinds', () => {
  const pad = id => [null, { connected: true, id }];
  for (const [pads, kind] of [[undefined, 'none'], [[null, null], 'none'], [[{ connected: false, id: 'Xbox' }], 'none'], [pad('Xbox 360 Controller (XInput STANDARD GAMEPAD)'), 'xbox'],
    [pad('DualSense Wireless Controller (STANDARD GAMEPAD Vendor: 054c Product: 0ce6)'), 'playstation'], [pad('Pro Controller (STANDARD GAMEPAD Vendor: 057e Product: 2009)'), 'nintendo'],
    [pad('8BitDo'), 'other']]) assert.equal(padOf(pads), kind);
});

test('devices: an iPad that says it is a Mac is a tablet', () => {
  const mac = 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Safari/605.1.15';
  assert.deepEqual(deviceOf({ userAgent: mac, maxTouchPoints: 0 }), { os: 'mac', device: 'computer' });
  assert.deepEqual(deviceOf({ userAgent: mac, maxTouchPoints: 5 }), { os: 'ios', device: 'tablet' });
  assert.deepEqual(deviceOf({ userAgent: 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X)', maxTouchPoints: 5 }), { os: 'ios', device: 'phone' });
  assert.deepEqual(deviceOf({ userAgent: 'Mozilla/5.0 (Linux; Android 15; Pixel 9) Chrome/140 Mobile Safari/537.36', maxTouchPoints: 5 }), { os: 'android', device: 'phone' });
  assert.deepEqual(deviceOf({ userAgent: 'Mozilla/5.0 (Windows NT 10.0; Win64; x64)', maxTouchPoints: 10 }), { os: 'windows', device: 'computer' });
});

test('only real players count', () => {
  const config = { key: 'k', host: 'h', sites: ['game.io'] }, stored = new Map();
  const localStorage = { getItem: k => stored.get(k) ?? null, setItem: (k, v) => stored.set(k, v), removeItem: k => stored.delete(k) };
  const env = (search = '', navigator = {}, hostname = 'game.io') => ({ location: { search, hostname }, navigator, localStorage });
  assert.equal(counts(config, env()), true);
  assert.equal(counts(config, env('?utm_source=x')), true);
  for (const search of ['?lab', '?lab=bench', '?step=court', '?level=vigil', '?seed=7', '?quality=0']) assert.equal(counts(config, env(search)), false, search);
  assert.equal(counts(config, env('', {}, 'localhost')), false);
  assert.equal(counts(config, env('', { webdriver: true })), false);
  assert.equal(counts(config, env('', { doNotTrack: '1' })), false);
  assert.equal(counts(config, env('', { globalPrivacyControl: true })), false);
  assert.equal(counts({ ...config, key: '' }, env()), false);
  assert.equal(counts(config, env('?nostats')), false);
  assert.equal(counts(config, env()), false, 'the author\'s mark stays');
  assert.equal(counts(config, env('?stats')), true);
  assert.equal(counts(config, { ...env(), get localStorage() { throw new Error('blocked'); } }), true);
});

test('events wait for the library, and a player who says no is heard at once', async () => {
  const sent = [];
  let options, loads = 0;
  const client = { init(key, o) { options = o; o.loaded(client); }, capture(name, data) { if (options.before_send({ properties: data })) sent.push(name); } };
  const make = () => createSender({ key: 'k', host: 'h' }, async () => { loads++; return { default: client }; });
  const sender = make();
  sender.send('place_loaded', {});
  sender.start();
  await new Promise(setImmediate);
  assert.deepEqual(sent, ['place_loaded']);
  sender.allow(false);
  sender.send('place_played', {});
  assert.equal(options.before_send({ properties: {} }), null, 'nor may the library speak by itself');
  assert.deepEqual(sent, ['place_loaded']);
  const silent = make();
  silent.allow(false);
  silent.start();
  await new Promise(setImmediate);
  assert.equal(loads, 1, 'the library was loaded against the player\'s word');
  const blocked = createSender({ key: 'k', host: 'h' }, async () => { throw new Error('blocked'); });
  blocked.send('place_loaded', {});
  blocked.start();
  await new Promise(setImmediate);
});

test('an error is placed in the game\'s own files, or is not ours', () => {
  const origin = 'https://game.io', stack = 'TypeError: x\n    at a (chrome-extension://abc/x.js:1:2)\n    at b (https://game.io/isle/main.js:1:345)';
  assert.equal(errorPlace({ stack }, {}, origin), 'main.js:1:345');
  assert.equal(errorPlace({ stack: 'Error\n at chrome-extension://abc/x.js:1:2' }, {}, origin), null);
  assert.equal(errorPlace(null, { filename: 'https://game.io/isle/main.js', lineno: 3, colno: 4 }, origin), 'main.js:3:4');
  assert.equal(errorPlace('a word', {}, origin), null);
});

test('the isle\'s numbers: part, fire by count, main cause, minutes, a guardian\'s tries and help; no place in metres', () => {
  const summary = { level: 'isle', step: 'cave.play', part: 'cave', fire: 2, main_cause: 'goat', minutes: 23, x: 12.5, z: -3, seed: 99 };
  assert.deepEqual(cleaned(EVENTS.place_played, summary), { level: 'isle', step: 'cave.play', part: 'cave', fire: 2, main_cause: 'goat', minutes: 23 });
  assert.deepEqual(cleaned(EVENTS.fight_won, { guard: 'antler', part: 'forest', fire: 2, tries: 3, help: false, minutes: 30, visit: 'abc', x: 1 }),
    { guard: 'antler', part: 'forest', fire: 2, tries: 3, help: false, minutes: 30 });
  assert.deepEqual(cleaned(EVENTS.place_played, { part: 'moon', main_cause: 'dragon', fire: 9 }), {});
});

test('the prologue\'s numbers: its steps, the powers taken and how a fight ended, nothing else', () => {
  const ok = { level: 'vigil', step: 'horde', powers_taken: 4, fight_end: 'won' };
  assert.deepEqual(cleaned(EVENTS.place_played, ok), ok);
  assert.deepEqual(cleaned(EVENTS.place_played, { powers_taken: 5, fight_end: 'fled', level: 'hall' }), {});
});
