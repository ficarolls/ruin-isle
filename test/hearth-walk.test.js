import assert from 'node:assert/strict';
import test from 'node:test';
import { kindle } from '../src/arsenal.js';
import { heightAt, world } from '../src/board.js';
import { LEVELS } from '../src/levels/index.js';
import { BOARDS, CHESTS, DOORS, LAMP, LECTERN, PLINTH, SHELLS, TOWER_SHELL, into, out } from '../src/levels/isle/hearth/shell.js';
import { ROAD, THINGS } from '../src/levels/isle/hearth/toys.js';
import { FIRE_PLACE, HOUSES, ROADS } from '../src/levels/isle/hearth/village.js';
import { SECRET_CHESTS } from '../src/levels/isle/meadow/land.js';
import { createRun, step } from '../src/sim.js';

import { createScreens } from '../src/app/screens.js';
import { keepIsle } from '../src/story.js';
import { glide } from '../src/glide.js';
import { boxGapOf } from '../src/geometry.js';

const level = LEVELS.isle;
const gap = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);
function hearth(at, y = level.land(at.x, at.z)) {
  const run = createRun({ level: 'isle' });
  level.goTo(run, 'hearth', []);
  level.setup(run, 'play');
  assert.deepEqual(run.enemies, []);
  run.tale.phase = 'isle';
  run.lit = ['meadow'];
  Object.assign(run.hero, { ...at, y, px: at.x, pz: at.z, py: y, safe: { ...at, y, support: 0 } });
  return run;
}

function walk(run, to, ticks = 180) {
  let near = false;
  for (let t = 0; t < ticks && !near; t++) {
    const d = gap(to, run.hero);
    near = d < .09;
    if (!near) step(run, { x: (to.x - run.hero.x) / d, z: (to.z - run.hero.z) / d });
    assert.deepEqual(run.enemies, []);
  }
  return near;
}

test('three lines across each staircase walk up to the landing and back down', () => {
  const stairs = SHELLS.map((s, i) => ({ ...s, frame: HOUSES[i], name: `house ${i}` }));
  stairs.push({ ...TOWER_SHELL, name: 'tower' });
  const failures = [];
  for (const { frame, stairs: treads, plinth, door, name } of stairs) {
    if (!plinth) continue;
    const lowest = treads.at(-1);
    const a0 = lowest?.a0 ?? (door?.a ?? 0) - PLINTH.width / 2;
    const a1 = lowest?.a1 ?? a0 + PLINTH.width;
    for (const fraction of [.03, .5, .97]) {
      const a = a0 + (a1 - a0) * fraction;
      const bottom = out(frame, a, (lowest?.f1 ?? plinth.f1) + .55);
      const top = out(frame, a, plinth.f1 - .22);
      const run = hearth(bottom), y = run.hero.y;
      const up = walk(run, top);
      if (!up || Math.abs(run.hero.y - level.land(run.hero.x, run.hero.z)) > 1e-3 || run.hero.air) {
        failures.push(`${name}, width ${fraction}, up: ${JSON.stringify(into(frame, run.hero.x, run.hero.z))}, y=${run.hero.y}`);
        continue;
      }
      const down = walk(run, bottom);
      for (let t = 0; t < 12; t++) step(run);
      if (!down || Math.abs(run.hero.y - y) > .03 || run.hero.air) {
        failures.push(`${name}, width ${fraction}, down: ${JSON.stringify(into(frame, run.hero.x, run.hero.z))}, y=${run.hero.y}, want ${y}`);
      }
    }
  }
  assert.deepEqual(failures, []);
});

test('each house roof board has an edge with less than 7.5 m to the land', () => {
  const roofs = BOARDS.slice(0, SHELLS.reduce((n, s) => n + s.boards.length, 0));
  for (const b of roofs) {
    const drops = [];
    for (let i = -10; i <= 10; i++) {
      for (const side of [-1, 1]) {
        for (const [a, s, da, ds] of [[side * b.hl, i / 10 * b.hw, side, 0], [i / 10 * b.hl, side * b.hw, 0, side]]) {
          const p = world(b.pose, a + da * .15, s + ds * .15), land = level.land(p.x, p.z);
          if (land !== null) drops.push(heightAt(b.pose, a, s) - land);
        }
      }
    }
    assert.ok(drops.some(d => d >= 0 && d < 7.5), `roof ${b.id}, least drop ${Math.min(...drops)} m`);
  }
});

test('every door blocks a walk and then opens to its own action', () => {
  for (const door of DOORS) {
    const frame = HOUSES[door.house], d = SHELLS[door.house].door;
    const start = out(frame, d.a, d.f + 1), inside = out(frame, d.a, d.f - 1);
    const run = hearth(start, d.base);
    assert.ok(!walk(run, inside, 75), `${door.name} blocks`);
    assert.ok(into(frame, run.hero.x, run.hero.z).f > d.f, `${door.name} kept the hero outside`);
    if (door.opens === 'press') step(run, { power: true });
    else {
      kindle(run, []);
      const len = gap(run.hero, LAMP);
      Object.assign(run.hero, { fx: (run.hero.x - LAMP.x) / len, fz: (run.hero.z - LAMP.z) / len });
      step(run, { strike: true });
      for (let t = 0; t < 60; t++) step(run);
      assert.notEqual(run.gates['door-lamp'], 'open', 'a flaming blow facing away misses the lamp');
      Object.assign(run.hero, { fx: (LAMP.x - run.hero.x) / len, fz: (LAMP.z - run.hero.z) / len });
      step(run, { strike: true });
      for (let t = 0; t < 60; t++) step(run);
    }
    assert.equal(run.gates[`door-${door.name}`], 'open', door.name);
    assert.ok(walk(run, inside), `${door.name} lets the hero through`);
  }
});

test('the Hearth has no foe at setup or along the west road', () => {
  const run = hearth(ROAD.from);
  assert.ok(walk(run, { x: 0, z: -173 }));
  assert.ok(walk(run, { x: -5, z: -175 }));
  for (const [x, z] of ROADS[0].points) assert.ok(walk(run, { x, z }, 540), `${x}, ${z}`);
  assert.deepEqual(run.enemies, []);
});

test('a flaming blow from behind the lamp wall leaves the door shut', () => {
  const frame = HOUSES[DOORS.find(d => d.name === 'lamp').house];
  const run = hearth(out(frame, 1.7, frame.d / 2 - .6), LAMP.y - 1);
  kindle(run, []);
  const events = [];
  level.contact(run, { kind: 'sector', x: run.hero.x, z: run.hero.z,
    fx: Math.sin(frame.yaw), fz: Math.cos(frame.yaw), r: 2.2, half: Math.PI / 3 }, events);
  assert.notEqual(run.gates['door-lamp'], 'open');
  assert.deepEqual(events, []);
});

function keepMeadowFire(run) {
  run.powers.spear = true;
  run.parts.meadow.done = true;
  run.tale.memory = 1;
}

const reload = run => createRun({ checkpoint: JSON.parse(JSON.stringify(keepIsle(run))), gifts: run.gifts });

test('the belfry catches a landing, offers gifts, and keeps its anchor and lessons on reload', () => {
  const chest = CHESTS[0], belfry = BOARDS.find(b => b.pose === TOWER_SHELL.boards[0].pose);
  const run = hearth(chest, chest.y + 2);
  keepMeadowFire(run);
  Object.assign(run.hero, { air: 1, vy: -2, on: null });
  const events = [];
  for (let i = 0; i < 60 && run.status === 'play'; i++) events.push(...step(run));
  assert.ok(events.some(e => e.type === 'chest' && e.which === 'belfry'));
  assert.equal(run.status, 'choosing');
  assert.ok(run.offer.length > 0);
  assert.equal(run.hero.on, belfry.id);
  assert.equal(run.hero.y, chest.y);
  assert.ok(gap(chest, run.hero) < 1e-6);
  run.taught = { reopen: true };
  run.lost = { goal: 'hearth:lectern', ticks: 885, best: 25, count: { hearth: 2 } };
  const again = reload(run);
  assert.deepEqual(again.taught, run.taught);
  assert.deepEqual(again.lost, run.lost);
  assert.equal(again.parts.hearth.anchor.support, belfry.id);
  assert.equal(again.hero.y, chest.y);
  assert.ok(gap(chest, again.hero) < 1e-6);
  assert.ok(step(again).some(e => e.type === 'offer'), 'a chest still awaiting a choice offers again');
});

test('an empty Hearth chest heals once, stays found, and saves', () => {
  const chest = CHESTS[1], run = hearth(chest, chest.y);
  run.gifts = [];
  run.hero.hearts = 1;
  const events = step(run);
  assert.ok(events.some(e => e.type === 'chestHeal' && e.chest === chest.name));
  assert.ok(events.some(e => e.type === 'save' && e.why === 'chest'));
  assert.equal(run.hero.hearts, run.hero.maxHearts);
  assert.deepEqual(run.story.found, [chest.name]);
  assert.ok(!step(run).some(e => e.type === 'chest' || e.type === 'chestHeal'));
});

test('Hearth chests use the Meadow secrets to decide whether Seeker is useful', () => {
  const chest = CHESTS[1];
  for (const meadowHasSecrets of [true, false]) {
    const run = hearth(chest, chest.y);
    run.parts.meadow.story.found = meadowHasSecrets ? [] : SECRET_CHESTS.map(c => c.name);
    run.story.found = meadowHasSecrets ? [CHESTS[0].name] : [];
    run.gifts = ['seeker', 'heart'];
    step(run);
    assert.deepEqual([...run.offer].sort(), meadowHasSecrets ? ['heart', 'seeker'] : ['heart']);
  }
});

test('a locked gift cannot displace Seeker as the only eligible gift', () => {
  const chest = CHESTS[1], run = hearth(chest, chest.y);
  run.parts.meadow.story.found = SECRET_CHESTS.map(c => c.name);
  run.gifts = ['seeker', 'aftershock'];
  assert.equal(run.powers.hammer, false);
  step(run);
  assert.deepEqual(run.offer, ['seeker']);
});

test('a sweep can kindle the blade by cutting the side of the ring', () => {
  const point = { x: FIRE_PLACE.x, z: FIRE_PLACE.z + FIRE_PLACE.r + 1 };
  const run = hearth(point);
  run.story.kindled = true;
  run.hero.fx = 0;
  run.hero.fz = 1;
  const swing = () => {
    const events = step(run, { strike: true });
    for (let t = 0; t < 60; t++) events.push(...step(run));
    return events;
  };
  assert.ok(!swing().some(e => e.type === 'kindle'));
  run.hero.fx = Math.sin(75 * Math.PI / 180);
  run.hero.fz = -Math.cos(75 * Math.PI / 180);
  assert.ok(swing().some(e => e.type === 'kindle'));
});

test('a blow without explicit heights uses the hero’s feet and reach above them', () => {
  const at = { x: FIRE_PLACE.x, z: FIRE_PLACE.z + FIRE_PLACE.r + 1 }, run = hearth(at);
  run.story.kindled = true;
  const events = [], dawn = { kind: 'circle', ...at, r: 4 };
  const ground = run.hero.y;
  run.hero.y = ground + 8;
  level.contact(run, dawn, events);
  assert.deepEqual(events, []);
  run.hero.y = ground;
  level.contact(run, dawn, events);
  assert.ok(events.some(e => e.type === 'kindle'));
});

test('a reload keeps the camp fire countdown and restores defaults in older Hearth stories', () => {
  const point = { x: FIRE_PLACE.x, z: FIRE_PLACE.z + FIRE_PLACE.r + 1 }, run = hearth(point);
  keepMeadowFire(run);
  run.tick = 2400;
  assert.ok(step(run).some(e => e.type === 'say' && e.line === 'clueFlame'));
  for (let t = 0; t < 40; t++) step(run);
  const remaining = run.story.flameWait, fresh = reload(run);
  assert.ok(remaining > 0 && remaining < 150);
  assert.equal(fresh.story.flameWait, remaining);
  assert.equal(fresh.tick, 0);
  const events = [];
  // The countdown, then a second of quiet facing the fire (QUIET), then it takes.
  for (let t = 0; t <= remaining + 61; t++) events.push(...step(fresh));
  assert.equal(events.filter(e => e.type === 'hearthFire').length, 1);
  assert.ok(!events.some(e => e.type === 'say' && e.line === 'clueFlame'));

  const old = JSON.parse(JSON.stringify(keepIsle(run)));
  old.parts.hearth.story = { flame: true };
  const fromOld = createRun({ checkpoint: old });
  assert.equal(fromOld.story.seen, 0);
  assert.deepEqual(fromOld.story.found, []);
  const oldEvents = [];
  for (let t = 0; t <= 150 + 61; t++) oldEvents.push(...step(fromOld));
  assert.equal(oldEvents.filter(e => e.type === 'hearthFire').length, 1);
  assert.ok(!oldEvents.some(e => e.type === 'say' && e.line === 'clueFlame'));
});

test('touch shows the usable power thumb at the book door and the lectern', t => {
  const d = SHELLS[DOORS.find(door => door.name === 'book').house].door;
  const run = hearth(out(HOUSES[d.house], d.a, d.f + .4), d.base);
  const word = { textContent: 'Dawn' };
  const power = { classList: new Set(['taken', 'empty', 'prompt']), style: { getPropertyValue: () => '' }, querySelector: () => word, setAttribute() {} };
  power.classList.remove = name => power.classList.delete(name);
  const documentBefore = globalThis.document;
  const node = { addEventListener() {}, querySelectorAll: () => [], querySelector: () => node };
  globalThis.document = { ...node, body: { dataset: {} } };
  t.after(() => { if (documentBefore) globalThis.document = documentBefore; else delete globalThis.document; });
  const ui = new Proxy({ power, controls: {} }, { get: (owner, key) => owner[key] ?? node });
  const screens = createScreens(ui, {});
  screens.showDevice('touch', true);
  screens.power(run);
  assert.equal(power.hidden, false);
  assert.equal(power.inert, false);
  assert.equal(power.classList.size, 0);
  assert.equal(word.textContent, 'Open', 'the key says what it does here');
  step(run, { power: true });
  screens.power(run);
  assert.equal(power.hidden, true);
  Object.assign(run.hero, LECTERN);
  screens.power(run);
  assert.equal(power.hidden, false);
  assert.equal(power.inert, false);
});

test('hit, strike, dash and status closures never teach the cloak; releasing jump does', () => {
  for (const cause of ['hit', 'strike', 'dash', 'status', 'release']) {
    const run = hearth(ROAD.from), events = [];
    Object.assign(run.hero, { air: 2, y: 25, vy: -1, cloak: 3 });
    if (cause === 'hit') run.hero.state = 'hurt';
    if (cause === 'strike' || cause === 'dash') run.buffer[cause] = true;
    if (cause === 'status') run.status = 'choosing';
    run.buttons.jumpHeld = false;
    glide(run, level, {}, events);
    assert.equal(run.hero.closedAt, cause === 'release' ? 25 : undefined, cause);
    run.hero.state = 'move';
    run.status = 'play';
    run.hero.y = 18;
    glide(run, level, {}, events);
    assert.equal(events.some(e => e.type === 'cloakHint'), cause === 'release');
  }
});

test('the cracked garden stone uses the turned shape of its drawn block', () => {
  const run = hearth(ROAD.from), stone = level.solids(run).find(s => s.name === 'toy-1013');
  assert.deepEqual([stone.hx, stone.hz], [.75, .33]);
  const c = Math.cos(stone.turn), s = Math.sin(stone.turn);
  assert.ok(boxGapOf(stone, stone.x + .7 * c, stone.z - .7 * s) === 0);
  assert.ok(boxGapOf(stone, stone.x + .7 * s, stone.z + .7 * c) > 0);
  assert.deepEqual(level.colliders.filter(solid => /^figure-/.test(solid.name)).map(solid => solid.name),
    ['figure-warmer', 'figure-child', 'figure-heart']);
});

test('the family stands round the fire, faces to it and to who comes in by the south gap; the guests close the ring', async () => {
  const { FIGURES, FOLK_SPOTS, WELL, STALL, BENCH, FIRE_PLACE } = await import('../src/levels/isle/hearth/village.js');
  const { HEARTH } = await import('../src/levels/isle/hearth/base.js');
  const { tuning } = createRun({ level: 'isle' });
  const eye = { x: -1, z: -158.5 }, all = [...FIGURES, ...FOLK_SPOTS.map(s => ({ ...s, name: s.id, r: .5 }))];
  for (const f of FIGURES) {
    // Seen from the gap from the front or in profile, never from behind.
    const fx = HEARTH.x - f.x, fz = HEARTH.z - f.z, ex = eye.x - f.x, ez = eye.z - f.z;
    const angle = Math.acos((fx * ex + fz * ez) / Math.hypot(fx, fz) / Math.hypot(ex, ez)) * 180 / Math.PI;
    assert.ok(angle < 95, `${f.name} turns ${angle.toFixed(0)}° from the gap`);
  }
  // The south stays open: the first flight's landing and the way in from the gap.
  const landing = LEVELS.isle.firstLanding;
  for (const p of all) {
    const turn = ((Math.atan2(p.z - HEARTH.z, p.x - HEARTH.x) + Math.PI / 2) / (Math.PI * 2) + 1) % 1;
    assert.ok(turn <= .3 + 1e-9 || turn >= .7 - 1e-9, `${p.name} stands in the open south (turn ${turn.toFixed(2)})`);
    assert.ok(Math.hypot(p.x - landing.x, p.z - landing.z) > 4, `${p.name} by the landing`);
    assert.ok(Math.hypot(p.x - HEARTH.x, p.z - HEARTH.z) - (p.r ?? .5) > FIRE_PLACE.r + 1.2, `${p.name} in the fire`);
    // He walks between any two of them.
    for (const q of all) if (q !== p) assert.ok(Math.hypot(p.x - q.x, p.z - q.z) - p.r - q.r > 2 * tuning.hero.radius + .2, `${p.name} and ${q.name} too close`);
    for (const [name, o, r] of [['well', WELL, WELL.r], ['stall', STALL, Math.hypot(STALL.w, STALL.d) / 2], ['bench', BENCH, Math.hypot(BENCH.w, BENCH.d) / 2]])
      assert.ok(Math.hypot(p.x - o.x, p.z - o.z) - p.r - r > 1.2, `${p.name} by the ${name}`);
  }
});

test('a pot by a plinth does not shove the hero into the plinth, where he sank to the sea (house 9)', () => {
  const level = LEVELS.isle, at = { x: -7.72, z: -201.79 };
  const run = createRun({ level: 'isle' });
  level.goTo(run, 'hearth', []);
  level.setup(run, 'play');
  run.tale.phase = 'isle';
  run.lit = ['meadow'];
  const y = level.land(at.x, at.z);
  Object.assign(run.hero, { ...at, y, px: at.x, pz: at.z, py: y, safe: { ...at, y, support: 0 } });
  const b = Math.atan2(-8.13 - at.x, -198.79 - at.z), dir = { x: Math.sin(b), z: Math.cos(b) };
  for (let t = 0; t < 90; t++) {
    const events = step(run, dir);
    assert.ok(!events.some(e => e.type === 'fell'), `fell at tick ${t}`);
    assert.ok(run.hero.y > 1.5, `sank to ${run.hero.y} at tick ${t}`);
  }
});

test('after a rest on the bench he stands again by the bench, also after a fall from the meadow side, never on the crag', async () => {
  const { BENCH } = await import('../src/levels/isle/hearth/village.js');
  const level = LEVELS.isle, run = createRun({ level: 'isle' });
  level.goTo(run, 'hearth', []);
  level.setup(run, 'play');
  run.tale.phase = 'isle';
  run.lit = ['meadow'];
  const at = { x: BENCH.x + .8, z: BENCH.z + .4 }, y = level.land(at.x, at.z);
  Object.assign(run.hero, { ...at, y, px: at.x, pz: at.z, py: y, safe: { ...at, y, support: 0 } });
  for (let t = 0; t < 5; t++) step(run, {});
  assert.equal(run.tale.anchor?.part, 'hearth');
  run.tale.back = run.tale.anchor;
  level.goTo(run, 'meadow', []);
  run.tale.back = run.tale.back ?? run.tale.anchor;
  const place = level.start('play', null, run);
  assert.equal(run.part, 'hearth');
  assert.ok(Math.hypot(place.x - at.x, place.z - at.z) < .5, JSON.stringify(place));
});

test('the camp fire takes only in front of him: not with his back to it, not from among the people', () => {
  const point = { x: FIRE_PLACE.x, z: FIRE_PLACE.z + FIRE_PLACE.r + 1 }, run = hearth(point);
  keepMeadowFire(run);
  run.tick = 2400;
  step(run);
  Object.assign(run.hero, { fx: 0, fz: 1 });
  const away = [];
  for (let t = 0; t < 400; t++) away.push(...step(run));
  assert.equal(away.filter(e => e.type === 'hearthFire').length, 0, 'his back to it');
  Object.assign(run.hero, { fx: 0, fz: -1 });
  const facing = [];
  for (let t = 0; t < 59; t++) facing.push(...step(run));
  assert.equal(facing.filter(e => e.type === 'hearthFire').length, 0, 'a second of quiet first');
  for (let t = 0; t < 3; t++) facing.push(...step(run));
  assert.equal(facing.filter(e => e.type === 'hearthFire').length, 1, 'then it takes');
});

test('the warmer answers the power key with her three lines in turn; a stone one only knocks, and Flick says so once', async () => {
  const { FIGURES } = await import('../src/levels/isle/hearth/village.js');
  const by = name => FIGURES.find(f => f.name === name);
  const said = events => events.filter(e => e.type === 'say').map(e => e.line);
  const press = run => { const out = step(run, { power: true }); out.push(...step(run, {})); return out; };
  const w = by('warmer'), run = hearth({ x: w.x, z: w.z + w.r + .9 });
  keepMeadowFire(run);
  const lines = [];
  for (let i = 0; i < 4; i++) { lines.push(...said(press(run))); for (let t = 0; t < 30; t++) step(run, {}); }
  assert.deepEqual(lines.filter(l => l.startsWith('warmer')), ['warmer1', 'warmer2', 'warmer3', 'warmer1']);
  const c = by('child');
  Object.assign(run.hero, { x: c.x, z: c.z + c.r + .9, px: c.x, pz: c.z + c.r + .9 });
  const first = press(run);
  assert.ok(first.some(e => e.type === 'stoneKnock' && e.name === 'child'));
  assert.ok(said(first).includes('stoneNotYet'));
  for (let t = 0; t < 30; t++) step(run, {});
  const again = press(run);
  assert.ok(again.some(e => e.type === 'stoneKnock') && !said(again).includes('stoneNotYet'), 'Flick once');
});

test('a plank leads from the tall house\'s roof down to the belfry, and walking it opens the belfry chest', async () => {
  const { PLANK_BOARDS, TOWER_SHELL: T } = await import('../src/levels/isle/hearth/shell.js');
  const { floor } = await import('../src/levels/ground.js');
  const b = PLANK_BOARDS.find(p => p.plank[1] === 'belfry'), half = b.hl - .2;
  const start = { x: b.pose.x - Math.cos(b.pose.yaw) * half, z: b.pose.z - Math.sin(b.pose.yaw) * half };
  const run = hearth(start);
  keepMeadowFire(run);
  const top = floor(run, start.x, start.z, b.pose.y + 3);
  Object.assign(run.hero, { y: top.y, py: top.y, on: top.id, safe: { ...start, y: top.y, support: top.id } });
  const d = Math.hypot(T.frame.x - start.x, T.frame.z - start.z), dir = { x: (T.frame.x - start.x) / d, z: (T.frame.z - start.z) / d };
  const events = [];
  for (let t = 0; t < 120; t++) events.push(...step(run, dir));
  assert.ok(events.some(e => e.type === 'chest' && e.name === 'belfry' || e.type === 'offer'), events.map(e => e.type).join(','));
  assert.ok(!events.some(e => e.type === 'fell'));
});

test('by inputs alone: up the camp fire\'s warm air, a glide to the tall house\'s roof, down the plank to the belfry chest', async () => {
  const { PLANK_BOARDS, TOWER_SHELL: T } = await import('../src/levels/isle/hearth/shell.js');
  const at = { x: FIRE_PLACE.x, z: FIRE_PLACE.z + FIRE_PLACE.r + .9 }, run = hearth(at);
  keepMeadowFire(run);
  Object.assign(run.story, { kindled: true, flame: true });
  Object.assign(run.hero, { fx: 0, fz: -1 });
  const toward = q => { const d = Math.hypot(q.x - run.hero.x, q.z - run.hero.z) || 1; return { x: (q.x - run.hero.x) / d, z: (q.z - run.hero.z) / d }; };
  const plank = PLANK_BOARDS.find(p => p.plank[1] === 'belfry'), half = plank.hl - .2;
  const top = { x: plank.pose.x - Math.cos(plank.pose.yaw) * half, z: plank.pose.z - Math.sin(plank.pose.yaw) * half };
  const events = [...step(run, { jump: true, jumpHeld: true, x: 0, z: -1 })];
  let t = 0;
  for (; t < 400 && run.hero.y < 16; t++) events.push(...step(run, { jumpHeld: true, x: 0, z: -.15 }));
  assert.ok(run.hero.y >= 16, 'the warm air lifts the open cloak');
  for (; t < 1200 && run.hero.air; t++) events.push(...step(run, { jumpHeld: true, ...toward(top) }));
  for (let k = 0; k < 240; k++) events.push(...step(run, toward(top)));
  for (let k = 0; k < 200; k++) events.push(...step(run, toward(T.frame)));
  assert.ok(events.some(e => e.type === 'offer'), 'the belfry chest offers its gifts');
  assert.ok(!events.some(e => e.type === 'down' || e.type === 'fell'));
});

test('walking north to the shore he goes down the bank and stands on land at the seam, no slot (x -8..14)', () => {
  // The shore's beach meets the seam at 1.2 (isle-shore); the bank's foot is not lower, land up to and with z -334.
  for (let x = -8; x <= 14; x += .25) {
    const y = level.land(x, -334);
    assert.ok(y !== null && y >= 1.2, `x ${x}: the seam stands at ${y}`);
  }
  for (const from of [{ x: 6, z: -300 }, { x: -4, z: -320 }]) {
    const run = hearth(from);
    let lowest = Infinity;
    // Without the shore's part the seam is a wall: he stands against it, his body's half width short of it.
    for (let t = 0; t < 900 && run.hero.z > -333.5; t++) {
      step(run, { x: 0, z: -1 });
      if (!run.hero.air) lowest = Math.min(lowest, run.hero.y);
    }
    assert.ok(run.hero.z <= -333.5, `from ${from.x},${from.z} he stopped at ${run.hero.x.toFixed(2)},${run.hero.z.toFixed(2)}`);
    for (let t = 0; t < 60; t++) step(run, { x: 0, z: -1 });
    assert.ok(!run.hero.air, `from ${from.x},${from.z} he is not on the ground at the seam`);
    assert.ok(run.hero.y >= 1.2 && lowest >= 1.2, `from ${from.x},${from.z}: down to ${lowest}, stands at ${run.hero.y}`);
    assert.ok(run.status !== 'down', `from ${from.x},${from.z} he fell`);
  }
});

test('at two fires the child runs round the well and waits while he is by her; her place by the fire is free meanwhile', async () => {
  const { FIGURES, CHILD, childOnLoop } = await import('../src/levels/isle/hearth/village.js');
  const run = hearth({ x: -10, z: -165 });
  keepMeadowFire(run);
  run.lit = ['meadow', 'forest'];
  for (let t = 0; t < 120; t++) step(run, {});
  const phase = run.story.childRun;
  assert.ok(phase >= 119, `she ran ${phase} ticks`);
  assert.equal(run.gates['figure-child'], 'open');
  // He walks through her place by the fire.
  const home = FIGURES.find(f => f.name === 'child'), from = { x: home.x, z: home.z + 2 };
  Object.assign(run.hero, { ...from, px: from.x, pz: from.z });
  assert.ok(walk(run, { x: home.x, z: home.z - 1.5 }), 'her place is free while she runs');
  // By her she waits, and answers the power key.
  const at = childOnLoop(run.story.childRun), by = { x: at.x + 1.2, z: at.z };
  Object.assign(run.hero, { ...by, y: level.land(by.x, by.z), px: by.x, pz: by.z });
  const still = run.story.childRun;
  for (let t = 0; t < 60; t++) step(run, {});
  assert.equal(run.story.childRun, still, 'she waits for him');
  const said = [...step(run, { power: true }), ...step(run, {})].filter(e => e.type === 'say').map(e => e.line);
  assert.deepEqual(said, ['child1']);
  // Four fires: she is home, her place a solid again.
  run.lit = ['meadow', 'forest', 'cave', 'shore'];
  step(run, {});
  assert.equal(run.gates['figure-child'], 'shut');
  assert.ok(CHILD.near > 1.2);
});

test('at three fires the tall one wakes when he comes up to her, not before; her first line waits for the child\'s second', async () => {
  const { FIGURES, awakeOf } = await import('../src/levels/isle/hearth/village.js');
  const heart = FIGURES.find(f => f.name === 'heart');
  const run = hearth({ x: -10, z: -162 });
  keepMeadowFire(run);
  run.lit = ['meadow', 'forest', 'cave'];
  const events = [];
  for (let t = 0; t < 60; t++) events.push(...step(run, {}));
  assert.ok(!awakeOf(run, 'heart') && !events.some(e => e.type === 'heartWakes'), 'still stone far off');
  const near = { x: heart.x, z: heart.z + 3 };
  Object.assign(run.hero, { ...near, y: level.land(near.x, near.z), px: near.x, pz: near.z });
  for (let t = 0; t < 3; t++) events.push(...step(run, {}));
  assert.equal(events.filter(e => e.type === 'heartWakes').length, 1);
  assert.ok(awakeOf(run, 'heart'));
  // Up to her: the child's second line not heard yet, so she begins with her second.
  const by = { x: heart.x, z: heart.z + heart.r + .9 };
  Object.assign(run.hero, { ...by, px: by.x, pz: by.z });
  const lines = [];
  for (let i = 0; i < 3; i++) {
    lines.push(...[...step(run, { power: true }), ...step(run, {})].filter(e => e.type === 'say').map(e => e.line));
    for (let t = 0; t < 30; t++) step(run, {});
  }
  assert.deepEqual(lines.filter(l => l.startsWith('heart')), ['heart2', 'heart3', 'heart2']);
  run.story.childTalks = 2;
  const after = [...step(run, { power: true }), ...step(run, {})].filter(e => e.type === 'say').map(e => e.line);
  assert.equal(after.length, 1);
  assert.ok(after[0].startsWith('heart'));
});

test('the three loaves on the market stall crumble at a blow of the sword', async () => {
  const { STALL } = await import('../src/levels/isle/hearth/village.js');
  const { THINGS } = await import('../src/levels/isle/hearth/toys.js');
  const loaves = THINGS.filter(t => t.kind === 'loaf');
  assert.equal(loaves.length, 3);
  const broken = new Set();
  for (const loaf of loaves) {
    // Before the stall on its open side, facing the loaf.
    const fx = Math.sin(STALL.yaw), fz = Math.cos(STALL.yaw), at = { x: loaf.x + fx * 1.2, z: loaf.z + fz * 1.2 };
    const run = hearth(at);
    keepMeadowFire(run);
    Object.assign(run.hero, { fx: -fx, fz: -fz });
    const events = [...step(run, { strike: true })];
    for (let t = 0; t < 40; t++) events.push(...step(run, {}));
    for (const e of events) if (e.type === 'break') broken.add(e.id);
  }
  for (const loaf of loaves) assert.ok(broken.has(loaf.id), `loaf ${loaf.id} still whole`);
});

test('the bridge\'s foot answers: Flick counts its stones once for each number of fires; a blow or a leap at it knocks, shut', async () => {
  const { BRIDGE_FOOT } = await import('../src/levels/isle/hearth/village.js');
  const at = { x: BRIDGE_FOOT.x + BRIDGE_FOOT.r + 1.2, z: BRIDGE_FOOT.z }, run = hearth(at);
  keepMeadowFire(run);
  Object.assign(run.hero, { fx: -1, fz: 0 });
  const said = [], knocks = [];
  const tick = input => { for (const e of step(run, input)) { if (e.type === 'say') said.push(e.line); if (e.type === 'footShut') knocks.push(run.tick); } };
  for (let t = 0; t < 30; t++) tick({});
  assert.deepEqual(said.filter(l => l.startsWith('bridgeFoot')), ['bridgeFoot1']);
  for (let t = 0; t < 30; t++) tick({});
  assert.equal(said.filter(l => l.startsWith('bridgeFoot')).length, 1, 'once');
  tick({ strike: true });
  for (let t = 0; t < 30; t++) tick({});
  assert.equal(knocks.length, 1, 'a blow knocks once');
  tick({ jump: true, jumpHeld: true, x: -1, z: 0 });
  for (let t = 0; t < 90 && (t < 2 || run.hero.air); t++) tick({ x: -1, z: 0 });
  assert.equal(knocks.length, 2, 'a leap at it knocks once');
  // High over it: no contact, no knock.
  Object.assign(run.hero, { x: BRIDGE_FOOT.x, z: BRIDGE_FOOT.z + BRIDGE_FOOT.r - .2, y: 40, py: 40, top: 40, air: 1, vy: 0 });
  for (let t = 0; t < 10; t++) tick({});
  assert.equal(knocks.length, 2, 'passing over it high');
  Object.assign(run.hero, { ...at, y: level.land(at.x, at.z), py: level.land(at.x, at.z), air: 0, vy: 0, top: level.land(at.x, at.z) });
  for (let t = 0; t < 40; t++) tick({});
  // A cooldown saved at a later tick (before a reload) does not mute it.
  run.story.footShutAt = run.tick + 5000;
  tick({ strike: true });
  for (let t = 0; t < 30; t++) tick({});
  assert.equal(knocks.length, 3, 'a stale cooldown is no reason to keep quiet');
  run.lit = ['meadow', 'forest'];
  for (let t = 0; t < 30; t++) tick({});
  assert.deepEqual(said.filter(l => l.startsWith('bridgeFoot')), ['bridgeFoot1', 'bridgeFoot2'], 'again at a new count');
  run.lit = ['meadow', 'forest', 'cave', 'shore'];
  const before = knocks.length;
  tick({ strike: true });
  for (let t = 0; t < 40; t++) tick({});
  assert.equal(knocks.length, before, 'open at four fires');
});

test('a broken save does not pin the child, skip the tall one\'s waking or mute the bridge\'s foot', () => {
  const run = hearth({ x: -10, z: -165 });
  Object.assign(run.story, { childRun: 'bogus', heartUp: 'false', footSaid: 99, footShutAt: 9999, childTalks: -3 });
  level.setup(run, 'play');
  assert.equal(run.story.childRun, 0);
  assert.equal(run.story.heartUp, false);
  assert.equal(run.story.footSaid, 0);
  assert.equal(run.story.childTalks, 0);
  assert.equal(run.story.footShutAt, undefined);
});

test('replay precision of the Hearth solids derived from walls', () => {
  const unstable = [];
  for (const thing of THINGS) {
    if (thing.kind === 'loaf') continue;
    for (const key of ['x', 'y', 'z', 'turn']) {
      const n = thing[key];
      if (n !== undefined && n !== Math.round(n * 1e10) / 1e10) unstable.push([thing.kind, key, n]);
    }
  }
  assert.deepEqual(unstable, []);
});
