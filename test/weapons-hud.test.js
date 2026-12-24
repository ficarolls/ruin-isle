import assert from 'node:assert/strict';
import test from 'node:test';
import { weaponStates, NAME_MS, NAMED } from '../src/app/weapons.js';

test('the switcher shows the weapon in hand, the owned ones and the gone ones; a name for 2 s the first three switches', () => {
  const memory = {};
  let shown = weaponStates({ owned: ['sword', 'spear', 'hammer'], held: 'sword' }, 0, memory);
  assert.deepEqual(shown.states, ['held', 'owned', 'owned']);
  assert.equal(shown.name, null, 'no name before any switch');
  shown = weaponStates({ owned: ['sword', 'spear', 'hammer'], held: 'spear' }, 100, memory);
  assert.deepEqual(shown.states, ['owned', 'held', 'owned']);
  assert.equal(shown.name, 'Spear');
  assert.equal(weaponStates({ owned: ['sword', 'spear', 'hammer'], held: 'spear' }, 100 + NAME_MS + 1, memory).name, null);
  for (let n = 1; n < NAMED + 2; n++) shown = weaponStates({ owned: ['sword', 'spear'], held: n % 2 ? 'sword' : 'spear' }, 5000 * n, memory);
  assert.equal(shown.name, null, 'after the first three only the icon');
  assert.deepEqual(weaponStates({ owned: ['sword'], held: 'sword' }, 1e6, memory).states, ['held', 'gone', 'gone']);
});
