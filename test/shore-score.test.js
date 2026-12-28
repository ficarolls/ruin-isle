// Route real tide and fight transitions through the score. The output
// records ramps and sources so a restart cannot look like a gain change.
import assert from 'node:assert/strict';
import { readdir } from 'node:fs/promises';
import test from 'node:test';

globalThis.MUSIC_FILES = (await readdir(new URL('../public/music/', import.meta.url), { recursive: true }))
  .map(p => p.replaceAll('\\', '/')).filter(p => p.endsWith('.ogg')).sort();
const { sceneOf, createScore, SCENES } = await import('../src/sound/score.js');
const { SCENE_TRACKS, TRACK_GAIN } = await import('../src/sound/music.js');
const { TIMES } = await import('../src/levels/isle/shore/tide.js');
const { step } = await import('../src/sim.js');
const { hurtGuardian } = await import('../src/guardian.js');
const { LEVELS } = await import('../src/levels/index.js');
const { FIGHTS } = await import('../src/lab/fights.js');
const scene = (story, part = 'shore') => sceneOf({ state: 'playing', level: 'isle', part, story });
const mother = r => r.enemies.find(e => e.guard === 'tide');
const fight = () => FIGHTS['tide-1'].setup({ seed: 7 });
function until(r, ok, input = {}) {
  for (let i = 0; i < 800 && !ok(); i++) step(r, input);
  assert.ok(ok());
}
function shift(r) {
  const e = mother(r);
  e.state = 'open';
  e.tide.out = true;
  hurtGuardian(r, e, { way: 'blow', amount: e.maxHp }, []);
  assert.equal(e.state, 'shift');
  const tick = r.tick;
  until(r, () => r.tick > tick);
}
function retry(r) {
  r.status = 'down';
  r.downTick = r.tuning.stage.retry - 1;
  until(r, () => r.status === 'play');
}
test('a returning wave makes the same climb louder without replacing its playing or queued pieces', t => {
  t.mock.timers.enable({ apis: ['setTimeout'] });
  const starts = [], outputs = {};
  const score = createScore({
    open: true, now: () => 1, air() {}, musicPart() {}, under() {},
    track() {
      const gain = { value: 0, cancelScheduledValues() {}, setValueAtTime(v) { this.value = v; },
        linearRampToValueAtTime(v, at) { this.value = v; this.end = at; } };
      return { gain, play({ name, index }) {
        outputs[name] = gain;
        starts.push([name, index]);
        return { stop() { assert.fail('unexpected restart'); } };
      } };
    }
  }, { piece: (name, index) => ({ name, index, duration: 8 }) });
  const change = (name, track) => {
    assert.ok(SCENES[name]);
    assert.deepEqual(SCENES[name].parts, {});
    score.scene(name);
    assert.equal(score.music.wanted, track);
    return outputs[track]?.value;
  };
  const coast = change(scene({}), 'theme');
  const sea = t => change(scene({ tide: { phase: 'low', t } }), 'climb');
  const first = sea(0), out = sea(TIMES.fall), warn = sea(TIMES.warn);
  assert.equal(sea(TIMES.wave), warn);
  assert.ok(first > 0 && first < out && out < warn && warn < TRACK_GAIN.climb);
  assert.equal(outputs.climb.end, 1.6);
  assert.deepEqual(starts.filter(([name]) => name === 'climb'), [['climb', 0], ['climb', 1]]);
  const r = fight(), f = r.story.fight;
  const wall = change(scene(r.story), 'shadow');
  shift(r);
  assert.equal(change(scene(r.story), 'climb'), TRACK_GAIN.climb);
  until(r, () => f.closed === .5);
  assert.equal(scene(r.story), 'tideCross');
  until(r, () => f.closed === 1);
  retry(r); // Return to the middle, in front of the mouth.
  shift(r);
  until(r, () => f.closed === .5);
  assert.equal(change(scene(r.story), 'shadow'), TRACK_GAIN.shadow);
  assert.ok(wall < TRACK_GAIN.shadow);
  until(r, () => mother(r).move === 'gulp' && mother(r).state === 'tell');
  r.charge = 1;
  mother(r).hp = 1;
  until(r, () => f.state === 'won', { power: true });
  assert.equal(change(scene(r.story), 'theme'), TRACK_GAIN.theme);
  assert.ok(coast < TRACK_GAIN.theme);
  const cage = sceneOf({ state: 'playing', level: 'isle', part: 'terrace', film: 'memory', story: { n: 4 } });
  change(cage, null);
  assert.equal(outputs.theme.value, 0);
  assert.equal(outputs.theme.end, 1.15);
  assert.equal(change(scene({ fight: { state: 'won' } }), 'theme'), coast);
});

test('the very first frame of retry is the Narrow Sea. Walking out clears her part', () => {
  const r = fight();
  shift(r);
  retry(r);
  shift(r);
  assert.equal(scene(r.story), 'tideMouth');
  retry(r);
  assert.equal(scene(r.story), 'tideCross');
  LEVELS.isle.goTo(r, 'hearth', []);
  LEVELS.isle.goTo(r, 'shore', []);
  assert.equal(r.story.fight.state, 'idle');
  step(r, {});
  assert.equal(scene(r.story), 'tideWall');
});

test('menu shore, first three memories and cave keep their own loops', () => {
  assert.equal(sceneOf({ state: 'shore', level: 'isle', part: 'shore' }), 'shore');
  assert.equal(sceneOf({ state: 'shore', waking: true }), 'dawn');
  for (const n of [1, 2, 3]) assert.equal(scene({ n }, 'terrace'), 'memory');
  assert.equal(SCENE_TRACKS.memory, 'theme');
  assert.equal(scene({ held: true }, 'cave'), 'caveHeld');
  assert.equal(scene({}, 'cave'), 'caveHush');
});
