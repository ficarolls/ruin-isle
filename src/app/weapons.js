// The weapon switcher of the Keeper (keeper-weapons): the weapon in hand large and lit, the others small beside it
// with their key. A part of its own with a plain input; it knows nothing of the rules. On a switch, for the first
// five switches of a run, a card beside the weapon shows for 3 s its name and its three signs (chain, hold, finisher)
// drawn with the keys of the device; the sign just played lights up. After the fifth switch only the name shows, for
// 2 s. Every switch also flashes the name for .6 s in the middle, near the Keeper. A touch on a weapon asks for it (`pick`).

export const WEAPON_VIEW = [
  { name: 'sword', title: 'Sword', icon: 'i-w-sword', key: '1' },
  { name: 'spear', title: 'Spear', icon: 'i-w-spear', key: '2' },
  { name: 'hammer', title: 'Hammer', icon: 'i-w-hammer', key: '3' }
];
/** How long the card (name and signs) and the name alone show after a switch, and how many switches get the card. */
export const CARD_MS = 3000, NAME_MS = 2000, CARDS = 5;
/** How long a sign stays lit after it is played. */
export const LIT_MS = 900;

/**
 * What the switcher shows, from its input and the time (ms): each weapon 'held', 'owned' or 'gone'; `name`, the held
 * weapon's title to show or null; `card`, whether its signs show with it; `lit`, the id of the sign just played or
 * null. `memory` keeps the last weapon, when it changed and the last sign played; pass the same object every call.
 */
export function weaponStates({ owned = [], held = null, filmed = null }, now, memory = {}) {
  memory.switches ??= 0;
  if (held && held !== memory.held) {
    if (memory.held) memory.switches++;
    memory.held = held;
    memory.at = now;
    memory.lit = null;
  }
  const since = now - memory.at, switched = Boolean(held) && memory.switches > 0;
  const card = switched && memory.switches <= CARDS && since < CARD_MS;
  const named = card || switched && memory.switches > CARDS && since < NAME_MS;
  return {
    // A weapon the King takes in a film stays owned until the cut back (`filmed`): it breaks where the player sees it.
    states: WEAPON_VIEW.map(w => w.name === held ? 'held' : owned.includes(w.name) || w.name === filmed ? 'owned' : 'gone'),
    name: named ? WEAPON_VIEW.find(w => w.name === held).title : null,
    card,
    lit: card && memory.lit && now - memory.lit.at < LIT_MS ? memory.lit.id : null
  };
}

/** How long a weapon the King took breaks in the switcher: it cracks, falls and is gone. */
export const BREAK_MS = 800;

/**
 * The states the switcher shows, from those of weaponStates: a weapon just gone waits as 'taken' (standing as it was,
 * no press takes it) until the switcher is seen whole again (`seen`: shown, its fade-in over), then is 'breaking' for
 * BREAK_MS, then 'gone' (no slot). A film, a pause or a switch before the break ends (`cut`) leaves it simply gone.
 * `memory` is the switcher's own; pass the same object every call.
 */
export function breaks(states, { seen, cut, now }, memory = {}) {
  memory.was ??= states.slice();
  memory.at ??= {};
  return states.map((state, i) => {
    const was = memory.was[i];
    memory.was[i] = state;
    if (state !== 'gone') { delete memory.at[i]; return state; }
    if (was !== 'gone' && was !== undefined) memory.at[i] = null;
    if (!(i in memory.at)) return 'gone';
    if (cut) { delete memory.at[i]; return 'gone'; }
    if (memory.at[i] === null) {
      if (!seen) return 'taken';
      memory.at[i] = now;
    }
    if (now - memory.at[i] >= BREAK_MS) { delete memory.at[i]; return 'gone'; }
    return 'breaking';
  });
}

/**
 * A sign of the held weapon was played (its id from lineOf of src/app/moves.js): it lights while the card shows. A
 * sign of another weapon (`weapon`: a throw let go after a switch) lights nothing.
 */
export function played(memory, id, now, weapon = null) {
  if (id && (!weapon || !memory.held || weapon === memory.held)) memory.lit = { id, at: now };
}

/**
 * `lines(weapon)`: the weapon's signs as { id, name, press }; `signs(press, device)`: a press drawn as the device's
 * keys (the Moves page's own drawing). `update` takes { owned, held, device, filmed }.
 */
export function createWeapons(root, { now = () => performance.now(), pick = () => {}, lines = () => [], signs = () => '' } = {}) {
  if (!root) return { update() {}, played() {}, reset() {} };
  root.innerHTML = WEAPON_VIEW.map(w =>
    `<button type="button" class="weapon" data-weapon="${w.name}" aria-label="${w.title}"><svg aria-hidden="true"><use href="#${w.icon}"/></svg>` +
    `<kbd data-for="keys">${w.key}</kbd><kbd data-for="pad">LB</kbd></button>`
  ).join('') + '<div class="loadout" aria-hidden="true" hidden><span class="name"></span><ul class="lines"></ul></div><span class="flash" aria-hidden="true"></span>';
  const buttons = [...root.querySelectorAll('.weapon')], card = root.querySelector('.loadout');
  const label = card.querySelector('.name'), list = card.querySelector('.lines'), flash = root.querySelector('.flash');
  for (const b of buttons) b.addEventListener('click', () => pick(b.dataset.weapon));
  // On touch the thumb finds the weapons without looking: they stand still in an arc by the strike thumb, a slide
  // across them marks the one under the finger and takes it on release, and a switch gives a short buzz where the
  // phone can.
  let sliding = null, over = null;
  const under = e => document.elementFromPoint(e.clientX, e.clientY)?.closest?.('#weapons .weapon:not([disabled])') ?? null;
  const mark = b => { if (over !== b) { over?.removeAttribute('data-over'); over = b; over?.setAttribute('data-over', ''); } };
  root.addEventListener('pointerdown', e => {
    if (e.pointerType === 'mouse') return;
    const b = under(e);
    if (!b) return;
    e.preventDefault();
    sliding = e.pointerId;
    try { root.setPointerCapture(e.pointerId); } catch { /* a pointer the page did not see begin */ }
    mark(b);
  });
  root.addEventListener('pointermove', e => { if (e.pointerId === sliding) mark(under(e)); });
  // The weapon under the finger where it lets go, still owned, is taken; a lost capture or a pause takes nothing.
  const release = take => e => {
    if (e.pointerId !== sliding) return;
    sliding = null;
    const at = take && !root.hidden ? under(e) : null;
    if (at) {
      pick(at.dataset.weapon);
      if (at.dataset.state !== 'held') navigator.vibrate?.(12);
    }
    mark(null);
  };
  root.addEventListener('pointerup', release(true));
  root.addEventListener('pointercancel', release(false));
  root.addEventListener('lostpointercapture', release(false));
  let memory = {}, broken = {}, shown = '', drawn = '', flashed = null, switches = 0;
  // Seen whole: shown, no fade or move of its own running, fully opaque (the HUD's return after a film has ended).
  const seen = () => !root.hidden && root.checkVisibility?.({ opacityProperty: true, visibilityProperty: true }) !== false &&
    !root.getAnimations().length && getComputedStyle(root).opacity === '1';
  return {
    update(input) {
      const view = weaponStates(input, now(), memory);
      const waiting = broken.at && Object.keys(broken.at).length > 0, body = document.body;
      const cut = waiting && (memory.switches !== switches || body.classList.contains('film') || body.dataset.state === 'paused');
      switches = memory.switches;
      view.states = breaks(view.states, { seen: waiting && !cut && seen(), cut, now: now() }, broken);
      if (sliding !== null && root.hidden) { sliding = null; mark(null); }
      // Every switch: the name flashes for .6 s near the Keeper, where the eye is (the corner is far from it).
      if (memory.switches > 0 && memory.at !== flashed) {
        flashed = memory.at;
        flash.textContent = WEAPON_VIEW.find(w => w.name === input.held)?.title ?? '';
        flash.classList.remove('on');
        void flash.offsetWidth;
        flash.classList.add('on');
      }
      const key = [view.states.join(), view.name, view.card, view.lit, input.device].join(' ');
      if (key === shown) return;
      shown = key;
      buttons.forEach((b, i) => {
        // A weapon the King takes stands, then breaks where the player sees it (breaks); no press takes it meanwhile.
        b.dataset.state = view.states[i];
        b.disabled = !['held', 'owned'].includes(view.states[i]);
      });
      card.hidden = !view.name;
      label.textContent = view.name ?? '';
      list.hidden = !view.card;
      const want = view.card ? `${input.held} ${input.device}` : '';
      if (want && want !== drawn) {
        drawn = want;
        list.innerHTML = lines(input.held).map(line => `<li data-line="${line.id}"><span class="press">` +
          `${signs(line.press, input.device)}</span><span class="what">${line.name}</span></li>`).join('');
      }
      for (const li of list.children) li.classList.toggle('lit', li.dataset.line === view.lit);
    },
    played(id, weapon) { played(memory, id, now(), weapon); },
    reset() { memory = {}; broken = {}; switches = 0; shown = ''; flashed = null; flash.classList.remove('on'); for (const b of buttons) delete b.dataset.state; }
  };
}
