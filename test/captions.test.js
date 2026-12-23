import assert from 'node:assert/strict';
import test from 'node:test';
import { createCaptions, lasts } from '../src/app/captions.js';
import { LINES, SPEAKERS, words } from '../src/app/lines.js';

test('every line names a speaker, has at most eight words, and its answer exists', () => {
  for (const [name, line] of Object.entries(LINES)) {
    assert.ok(SPEAKERS[line.who], name);
    assert.ok(words(line.text) <= 8, `${name}: ${line.text}`);
    if (line.next) assert.ok(LINES[line.next], name);
  }
});

test('a line stays 1.2 s and a quarter second a word, then its answer follows', () => {
  const c = createCaptions();
  c.say('awake');
  assert.equal(c.line.speaker, 'Tavi');
  assert.equal(lasts('awake'), 1.2 + .25 * 6);
  assert.equal(c.advance(2.6).name, 'awake');
  assert.equal(c.advance(.2).name, 'hold');
  assert.equal(c.line.who, 'keeper');
  assert.equal(c.advance(lasts('hold')), null);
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
  c.say('fires');
  c.advance(.5);
  c.say('mine');
  assert.equal(c.line.name, 'mine');
  // The answer of the line cut off is not said.
  assert.equal(c.advance(lasts('mine')), null);
});

test('an important line does not cut another important one: it waits, before the plain ones', () => {
  const c = createCaptions();
  c.say('king');
  c.say('more');
  c.say('mine');
  assert.equal(c.line.name, 'king');
  assert.equal(c.advance(lasts('king')).name, 'mine');
});

test('a plain line that waited longer than 3 s is dropped, an important one is not', () => {
  const c = createCaptions();
  c.say('king');             // 3.2 s on screen
  c.say('more');
  c.say('out');
  c.advance(lasts('king'));
  assert.equal(c.line.name, 'out');
  assert.equal(c.advance(lasts('out')), null, 'the plain line waited too long');
});

test('a skip drops what is on screen and what waits', () => {
  const c = createCaptions();
  c.say('awake');
  c.say('more');
  c.reset();
  assert.equal(c.line, null);
  assert.equal(c.advance(10), null);
  assert.throws(() => c.say('nobody'), /No line/);
});
