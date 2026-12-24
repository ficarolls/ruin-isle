// The weapon switcher of the Keeper (keeper-weapons): the weapon in hand large and lit, the others small beside it
// with their key. A part of its own with a plain input; it knows nothing of the rules. On a switch the weapon's name
// shows for 2 s, the first three times only. A touch on a weapon asks for it (`pick`).

export const WEAPON_VIEW = [
  { name: 'sword', title: 'Sword', icon: 'i-blade', key: '1' },
  { name: 'spear', title: 'Spear', icon: 'i-spear', key: '2' },
  { name: 'hammer', title: 'Hammer', icon: 'i-hammer', key: '3' }
];
/** How long the name shows after a switch, and how many switches show it. */
export const NAME_MS = 2000, NAMED = 3;

/**
 * What the switcher shows, from its input and the time (ms): each weapon 'held', 'owned' or 'gone', and the name to
 * show or null. `memory` keeps the last weapon and when it changed; pass the same object every call.
 */
export function weaponStates({ owned = [], held = null }, now, memory = {}) {
  memory.switches ??= 0;
  if (held && held !== memory.held) {
    if (memory.held) memory.switches++;
    memory.held = held;
    memory.at = now;
  }
  const named = held && memory.switches > 0 && memory.switches <= NAMED && now - memory.at < NAME_MS;
  return {
    states: WEAPON_VIEW.map(w => w.name === held ? 'held' : owned.includes(w.name) ? 'owned' : 'gone'),
    name: named ? WEAPON_VIEW.find(w => w.name === held).title : null
  };
}

export function createWeapons(root, { now = () => performance.now(), pick = () => {} } = {}) {
  if (!root) return { update() {}, reset() {} };
  root.innerHTML = WEAPON_VIEW.map(w =>
    `<button type="button" class="weapon" data-weapon="${w.name}" aria-label="${w.title}"><svg aria-hidden="true"><use href="#${w.icon}"/></svg><kbd data-for="keys">${w.key}</kbd></button>`
  ).join('') + '<span class="name" aria-hidden="true"></span>';
  const buttons = [...root.querySelectorAll('.weapon')], label = root.querySelector('.name');
  for (const b of buttons) b.addEventListener('click', () => pick(b.dataset.weapon));
  let memory = {}, shown = '';
  return {
    update(input) {
      const { states, name } = weaponStates(input, now(), memory), key = states.join() + (name ?? '');
      if (key === shown) return;
      shown = key;
      buttons.forEach((b, i) => { b.dataset.state = states[i]; b.disabled = states[i] === 'gone'; });
      label.textContent = name ?? '';
      label.hidden = !name;
    },
    reset() { memory = {}; shown = ''; }
  };
}
