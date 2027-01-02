import assert from 'node:assert/strict';
import test from 'node:test';
import { createCaptions, lasts } from '../src/app/captions.js';
import { LINES, SPEAKERS, words } from '../src/app/lines.js';

test('every line names a speaker, has at most twelve words, its answer exists, and its voice is in public/voice', async () => {
  const { existsSync } = await import('node:fs');
  for (const [name, line] of Object.entries(LINES)) {
    assert.ok(SPEAKERS[line.who], name);
    assert.ok(words(line.text) <= 12, `${name}: ${line.text}`);
    if (line.next) assert.ok(LINES[line.next], name);
    if (line.voice) assert.ok(existsSync(new URL(`../public/voice/${name}.ogg`, import.meta.url)), `voice of ${name}`);
  }
});

test('a line stays 1.5 s and .3 s a word, or its voice and .4 s if that is longer, then its answer follows', () => {
  assert.equal(lasts('afraid'), 1.5 + .3 * 4);
  assert.equal(lasts('afraid', 4), 4.4);
  const c = createCaptions({ speak: name => name === 'shades' ? 3 : 0 });
  c.say('shades');
  assert.equal(c.line.speaker, 'Tavi');
  assert.equal(c.advance(3.3).name, 'shades', 'held for its voice');
  assert.equal(c.advance(.2).name, 'breath');
  assert.equal(c.line.who, 'keeper');
  assert.equal(c.advance(lasts('breath')), null);
});

test('one at a time: a plain line waits for the one on screen', () => {
  const c = createCaptions();
  c.say('more');
  c.say('dawn');
  assert.equal(c.line.name, 'more');
  assert.equal(c.advance(lasts('more')).name, 'dawn');
});

test('an important line takes the place of a plain one at once', () => {
  const c = createCaptions();
  c.say('shades');
  c.advance(.5);
  c.say('hammer');
  assert.equal(c.line.name, 'hammer');
  // The answer of the line cut off is not said; the important line's own answer is.
  assert.equal(c.advance(lasts('hammer')).name, 'fall');
});

test('an important line does not cut another important one: it waits, before the plain ones', () => {
  const c = createCaptions();
  c.say('before');
  c.say('more');
  c.say('hammer');
  assert.equal(c.line.name, 'before');
  assert.equal(c.advance(lasts('before')).name, 'hammer');
});

test('a plain line that waited longer than 3 s is dropped, an important one is not', () => {
  const c = createCaptions();
  c.say('before');
  c.say('more');
  c.say('yourdawn');
  c.advance(lasts('before'));
  assert.equal(c.line.name, 'yourdawn');
  assert.equal(c.advance(lasts('yourdawn')), null, 'the plain line waited too long');
});

test('a skip drops what is on screen and what waits', () => {
  const c = createCaptions();
  c.say('shades');
  c.say('more');
  c.reset();
  assert.equal(c.line, null);
  assert.equal(c.advance(10), null);
  assert.throws(() => c.say('nobody'), /No line/);
});


test('a line of the eye\'s look comes at once over a talk on screen; the talk is said again after it, whole', () => {
  const lines = {
    a: { who: 'tavi', text: 'One two three four five six.', important: true, next: 'b' },
    b: { who: 'flick', text: 'Seven eight.', important: true },
    look: { who: 'flick', text: 'See the smoke on that rock?', important: true }
  };
  const c = createCaptions({ lines });
  c.say('a');
  c.advance(1);
  c.say('look', { interrupt: true });
  assert.equal(c.advance(0).name, 'look');
  c.advance(lasts(lines.look) + .01);
  assert.equal(c.line.name, 'a', 'the cut line is said again');
  c.advance(lasts(lines.a) + .01);
  assert.equal(c.line.name, 'b', 'and its answer after it');
});

test('a silence trims replies by name and object without replaying the current voice or changing its deadline', () => {
  const line = (who, next) => ({ who, text: 'One.', important: true, voice: true, next });
  const lines = { first: line('a', 'middle'), middle: line('b', 'last'), last: line('c', 'tail'), tail: line('b') };
  const voices = [], c = createCaptions({ lines, speak: name => { voices.push(name); return 0; } });
  c.say('first');
  c.say({ name: 'head', ...line('b', { name: 'answer', ...line('d', 'tail') }) });
  c.advance(1);
  c.drop(l => l.who === 'b', { replies: true });
  assert.deepEqual(c.pending(), ['first', 'last', 'answer']);
  assert.equal(c.advance(.81).name, 'last');
  assert.equal(c.advance(2).name, 'answer');
  assert.deepEqual(voices, ['first', 'last', 'answer']);
  c.reset();
  c.say('first');
  assert.deepEqual(c.pending(), ['first', 'middle', 'last', 'tail']);
  c.drop(l => ['a', 'b'].includes(l.who), { replies: true });
  assert.equal(c.line.name, 'last');
  assert.deepEqual(c.pending(), ['last']);
  c.say('first');
  c.drop(l => l.who === 'a');
  assert.deepEqual(c.pending(), ['last']);
});

test('trimming preserves the age of waiting lines and advances past a removed speaker', () => {
  const c = createCaptions();
  c.say({ name: 'long', text: 'A long sentence occupying the screen.', who: 'a', important: true });
  c.say({ name: 'late', text: 'Late.', who: 'b' });
  c.advance(2.8);
  c.drop(l => l.who === 'c', { replies: true });
  assert.equal(c.advance(.6), null);
  c.say({ name: 'off', text: 'Off.', who: 'a', important: true });
  c.say({ name: 'on', text: 'On.', who: 'b', important: true });
  c.drop(l => l.who === 'a', { replies: true });
  assert.equal(c.line.name, 'on');
});
