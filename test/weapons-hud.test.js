import assert from 'node:assert/strict';
import test from 'node:test';
import { weaponStates, played, CARD_MS, NAME_MS, CARDS, LIT_MS } from '../src/app/weapons.js';
import { linesOf, lineOf } from '../src/app/moves.js';
import { SETS } from '../src/arsenal.js';

const ALL = ['sword', 'spear', 'hammer'];

test('the switcher shows the weapon in hand, the owned ones and the gone ones', () => {
  const memory = {};
  let shown = weaponStates({ owned: ALL, held: 'sword' }, 0, memory);
  assert.deepEqual(shown.states, ['held', 'owned', 'owned']);
  assert.equal(shown.name, null, 'no name before any switch');
  assert.equal(shown.card, false);
  shown = weaponStates({ owned: ALL, held: 'spear' }, 100, memory);
  assert.deepEqual(shown.states, ['owned', 'held', 'owned']);
  assert.deepEqual([shown.name, shown.card], ['Spear', true]);
  assert.equal(weaponStates({ owned: ALL, held: 'spear' }, 100 + CARD_MS + 1, memory).name, null);
  assert.deepEqual(weaponStates({ owned: ['sword'], held: 'sword' }, 1e6, memory).states, ['held', 'gone', 'gone']);
});

test('the first five switches show the card for 3 s, the later ones only the name for 2 s', () => {
  const memory = {};
  weaponStates({ owned: ALL, held: 'sword' }, 0, memory);
  for (let n = 1; n <= CARDS + 1; n++) {
    const at = 10000 * n, held = n % 2 ? 'hammer' : 'sword', shown = weaponStates({ owned: ALL, held }, at, memory);
    assert.equal(shown.card, n <= CARDS, `switch ${n}`);
    assert.ok(shown.name);
    const later = weaponStates({ owned: ALL, held }, at + NAME_MS + 1, memory);
    assert.equal(Boolean(later.name), n <= CARDS, `switch ${n}, after 2 s`);
  }
});

test('a sign played lights its line while the card shows', () => {
  const memory = {};
  weaponStates({ owned: ALL, held: 'sword' }, 0, memory);
  weaponStates({ owned: ALL, held: 'hammer' }, 100, memory);
  played(memory, 'hold', 500);
  assert.equal(weaponStates({ owned: ALL, held: 'hammer' }, 600, memory).lit, 'hold');
  assert.equal(weaponStates({ owned: ALL, held: 'hammer' }, 500 + LIT_MS + 1, memory).lit, null);
});

test('each weapon has three signs, named, and its blows light the right one', () => {
  for (const weapon of ALL) {
    const lines = linesOf(weapon), set = SETS[weapon];
    assert.deepEqual(lines.map(l => l.id), ['chain', 'hold', 'finish']);
    assert.deepEqual(lines.map(l => l.press.join(' ')), ['tap tap tap', 'hold', 'tap tap hold']);
    for (const l of lines) assert.match(l.name, /^[A-Z][a-z]+ [A-Z][a-z]+$/);
    assert.equal(lineOf(weapon, { move: set.chain[2], at: 2 }), 'chain');
    assert.equal(lineOf(weapon, { move: set.chain[0], at: 0 }), null, 'the first tap is not the chain yet');
    assert.equal(lineOf(weapon, { move: set.hold, at: 0, finisher: true }), 'hold');
    assert.equal(lineOf(weapon, { move: set.finish, at: 2, finisher: true, heavy: weapon === 'hammer' }), 'finish');
    assert.equal(lineOf(weapon, { move: set.swap, at: 0, opens: true, swap: true }), null, 'a switch blow plays no sign');
  }
});
