// Flick's words and the one place that decides what is heard (src/app/words.js, src/app/talk.js).
import test from 'node:test';
import assert from 'node:assert/strict';
import { LIMIT, LINES, OCCASIONS, SPEAKERS, VOICES, nameOf, wordsOf } from '../src/app/words.js';
import { PAUSE, SHOW, createTalk, exchangeOf } from '../src/app/talk.js';

const variants = occasion => occasion.lines.map(v => Array.isArray(v) ? v : [['flick', v]]);

test('every line has a speaker and an occasion, 8 words at most where a fight may hear it, 12 in quiet', () => {
  for (const [id, line] of Object.entries(LINES)) {
    assert.ok(SPEAKERS[line.who] && VOICES[line.who], id);
    assert.equal(line.important, true, id);
    assert.ok(wordsOf(line.text) >= 1 && wordsOf(line.text) <= LIMIT.quiet, `${id}: ${line.text}`);
    if (line.next) assert.ok(LINES[line.next], `${id} -> ${line.next}`);
  }
  for (const [name, occasion] of Object.entries(OCCASIONS)) {
    for (const exchange of variants(occasion)) {
      for (const [who, text] of exchange) {
        assert.ok(SPEAKERS[who], name);
        const limit = occasion.fight ? LIMIT.fight : LIMIT.quiet;
        assert.ok(wordsOf(text) <= limit, `${name}: "${text}" has ${wordsOf(text)} words`);
      }
    }
  }
  // Nobody says "chosen", "prophecy" or "evil".
  const all = [...Object.values(LINES).map(l => l.text), ...Object.values(OCCASIONS).flatMap(o => variants(o).flat().map(([, t]) => t))];
  for (const text of all) assert.ok(!/\b(chosen|prophecy|evil)\b/i.test(text), text);
});

test('Flick notices at least twelve things, with three lines or more for each', () => {
  const banter = Object.entries(OCCASIONS).filter(([, o]) => o.weight !== 'story');
  assert.ok(banter.length >= 12, `${banter.length}`);
  for (const [name, occasion] of Object.entries(OCCASIONS)) assert.ok(occasion.lines.length >= 3, name);
});

test('a line shows for 1.2 s and .25 s a word, one at a time; an exchange keeps its order', () => {
  const talk = createTalk();
  talk.say('shoreSpark', 0);
  const first = talk.tick(0);
  assert.equal(first.id, 'shoreSpark');
  assert.ok(Math.abs(first.seconds - (SHOW.base + SHOW.word * 7)) < 1e-9);
  const order = [];
  for (let t = 0; t < 30; t += .05) { const now = talk.tick(t); if (now && order.at(-1) !== now.id) order.push(now.id); }
  assert.deepEqual(order, exchangeOf('shoreSpark').map(l => l.name));
});

test('three fires set by hand give three different lines, none again until all were said', () => {
  const talk = createTalk(), heard = [];
  for (let i = 0; i < 8; i++) {
    const t = i * 100;
    assert.equal(talk.notice('burn', t), 'said');
    heard.push(talk.tick(t).text);
    talk.tick(t + 10);
  }
  const n = OCCASIONS.burn.lines.length;
  assert.equal(new Set(heard.slice(0, 3)).size, 3);
  assert.equal(new Set(heard.slice(0, n)).size, n);
  assert.deepEqual(heard.slice(n, 2 * n).sort(), heard.slice(0, n).sort());
});

test('a minute of smashing pots: Flick speaks three times at most; set to rarely, once', () => {
  for (const [rate, most] of [['often', 3], ['rarely', 1]]) {
    const talk = createTalk({ rate: () => rate });
    let said = 0;
    for (let t = 0; t < 60; t += .5) {
      // Every pot is a chance to speak; only the pause decides.
      for (const name of ['pots', 'burn', 'timber']) if (talk.notice(name, t) === 'said') said++;
      talk.tick(t);
    }
    assert.ok(said <= most && said >= 1, `${rate}: ${said}`);
    assert.ok(PAUSE[rate] > 0);
  }
});

test('in a fight Flick says only what belongs there', () => {
  const talk = createTalk();
  assert.equal(talk.notice('burn', 0, { fight: true }), 'busy');
  assert.equal(talk.notice('low', 0, { fight: true }), 'said');
});

test('story lines are never lost: they wait for each other and push banter off; banter late by 3 s is gone', () => {
  const talk = createTalk();
  talk.notice('idle', 0);
  assert.equal(talk.tick(0).weight, 'banter');
  talk.say('spearFell', .5);
  talk.say('bowlOut', .6);
  assert.equal(talk.tick(.5).id, 'spearFell', 'a story line takes the screen from banter');
  const heard = [];
  for (let t = .5; t < 40; t += .05) { const now = talk.tick(t); if (now && heard.at(-1) !== now.id) heard.push(now.id); }
  assert.deepEqual(heard, [...exchangeOf('spearFell'), ...exchangeOf('bowlOut')].map(l => l.name));
  // Banter that cannot be shown within 3 s is dropped.
  const busy = createTalk();
  busy.say('m2Rule', 0);
  busy.tick(0);
  busy.notice('death', 0);
  for (let t = 0; t < 20; t += .05) busy.tick(t);
  assert.equal(busy.waiting, 0);
});

test('while Flick keeps silent his banter is not said and new lines of his are left out; the revelation is', () => {
  const talk = createTalk();
  // M3 ends: his revelation is queued, then the silence begins; it is said whole.
  talk.say('m3Tavi', 0);
  const heard = [];
  for (let t = 0; t < 12; t += .05) { const now = talk.tick(t, { quiet: true }); if (now && heard.at(-1) !== now.id) heard.push(now.id); }
  assert.deepEqual(heard, ['m3Tavi', 'm3Know', 'm3Quiet']);
  assert.equal(talk.notice('burn', 20, { quiet: true }), 'quiet');
  assert.equal(talk.say('nibGone', 20, { quiet: true }), false);
  assert.equal(talk.tick(20, { quiet: true }), null);
  // Others still speak.
  talk.say('huntMean', 21, { quiet: true });
  assert.equal(talk.tick(21, { quiet: true }).who, 'tavi');
});

test('death: the same words most times, a rarer one every fourth', () => {
  const talk = createTalk(), heard = [];
  for (let i = 0; i < 8; i++) { talk.notice('death', i * 10); heard.push(talk.tick(i * 10).text); talk.tick(i * 10 + 9); }
  assert.equal(heard.filter(t => t === OCCASIONS.death.main).length, 6);
  assert.notEqual(heard[3], OCCASIONS.death.main);
  assert.notEqual(heard[7], heard[3]);
});

test('the clues stop at M3; reconciled, he speaks of the same things as one who knows; after the end, a tiny spark', () => {
  const talk = createTalk();
  assert.equal(talk.notice('hearth', 0, { memories: 2 }), 'said');
  assert.ok(OCCASIONS.hearth.lines.includes(talk.tick(0).text));
  talk.tick(50);
  assert.equal(talk.notice('hearth', 200, { memories: 3 }), 'busy');
  assert.equal(talk.notice('temple', 400, { memories: 3, mended: true }), 'said');
  assert.ok(OCCASIONS.temple.after.includes(talk.tick(400).text));
  talk.tick(500);
  assert.equal(talk.notice('burn', 1000, { over: true }), 'busy');
  assert.equal(talk.notice('death', 1000, { over: true }), 'said');
  assert.equal(talk.tick(1000).text, 'Again?');
  assert.equal(talk.tick(1003).text, '...But prettier.');
});

test('the song comes back: three times on three occasions', () => {
  const song = Object.entries(OCCASIONS).filter(([, o]) => o.lines.some(v => typeof v === 'string' && /song/.test(v)));
  assert.equal(song.length, 3);
});

test('Halden is "The Keeper" until memory 2 is over, then Halden', () => {
  assert.equal(nameOf('halden', 1), 'The Keeper');
  assert.equal(nameOf('halden', 2), 'Halden');
  const talk = createTalk();
  talk.say('m2Rule', 0);
  assert.equal(talk.tick(0, { memories: 1 }).name, 'The Keeper');
  assert.equal(talk.tick(.1, { memories: 2 }).name, 'Halden');
});

test('every line of Flick has a mood for his face; nobody else has one', async () => {
  const { MOODS, MOOD_OF } = await import('../src/app/words.js');
  for (const [id, line] of Object.entries(LINES)) if (line.who === 'flick') assert.ok(MOODS.includes(MOOD_OF[id]), id);
  for (const name of Object.keys(OCCASIONS)) assert.ok(MOODS.includes(MOOD_OF[name]), name);
  const talk = createTalk();
  talk.say('shoreSpark', 0);
  assert.equal(talk.tick(0).mood, 'shout');
  talk.say('huntMean', 1);
  for (let t = 0; t < 10; t += .1) { const now = talk.tick(t); if (now?.who === 'tavi') { assert.equal(now.mood, undefined); break; } }
});

test('story lines not heard to their end are owed, and said again alone', () => {
  const talk = createTalk();
  talk.say('m3Tavi', 0);
  talk.tick(0);
  assert.deepEqual(talk.owed(), ['m3Tavi', 'm3Know', 'm3Quiet']);
  const again = createTalk();
  for (const id of talk.owed()) again.say(id, 0, { only: true });
  assert.equal(again.tick(0).id, 'm3Tavi');
  assert.equal(again.waiting, 2);
});

test('after review: every owed line of a waiting exchange is kept; silence passes over Flick and keeps the answer', async () => {
  const { createCaptions } = await import('../src/app/captions.js');
  const talk = createTalk();
  talk.say('spearFell', 0);
  talk.say('bowlOut', 0);
  talk.tick(0);
  assert.deepEqual(talk.owed(), ['spearFell', 'spearHis', 'spearBorrow', 'bowlOut', 'bowlGet', 'bowlWhile']);
  // Silence begins while Flick and Tavi trade banter: Flick's next is passed over, Tavi's answer still comes.
  const c = createCaptions();
  const tavi = { name: 'secret', who: 'tavi', text: 'I didn\'t.', important: false };
  c.say({ name: 'secret', who: 'flick', text: 'How did you know?', important: false, next: tavi });
  c.mute = line => line.who === 'flick' && !line.important;
  c.drop(line => line.who === 'flick' && !line.important);
  assert.equal(c.line.who, 'tavi');
});
