// The Moves page of the pause (design decision 18): one table of what each hero can do, read by the page and its tests.
// A press order is a list of signs: `tap` (a short press of strike), `hold` (strike kept down), `long` (kept down
// longer), `near` (a foe close in front), `roll`, `jump`, `run` (at full haste) and `power`. The page draws each sign
// as the key, button or thumb of the device in use. `blow` names the record of src/arsenal.js the press gives (for the
// chain, its first blow; `air` the blows in the air after it); `power` the power it needs; `pose` the picture.
const ROWS = {
  keeper: [
    // keeper-weapons: the weapon in hand (`weapon`, keys 1 2 3) decides; one grammar for all three.
    { id: 'chain', name: 'Blade Chain', press: ['tap', 'tap', 'tap'], blow: 'slash', power: null, weapon: 'sword' },
    { id: 'launch', name: 'Sky Chain', press: ['hold', 'tap', 'tap', 'tap'], blow: 'launch', air: ['air1', 'air2', 'air3'], power: null, weapon: 'sword' },
    { id: 'wheel', name: 'Fire Wheel', press: ['tap', 'tap', 'hold'], blow: 'wheel', power: null, weapon: 'sword' },
    { id: 'sweep', name: 'Low Sweep', press: ['roll', 'tap'], blow: 'sweep', power: null, weapon: 'sword' },
    { id: 'throw', name: 'Spear Throw', press: ['hold'], blow: 'throw', power: 'spear', weapon: 'spear' },
    { id: 'volley', name: 'Light Volley', press: ['long'], blow: 'throw', power: 'spear', weapon: 'spear' },
    { id: 'storm', name: 'Spear Storm', press: ['tap', 'tap', 'hold'], blow: 'storm', power: 'spear', weapon: 'spear' },
    { id: 'lunge', name: 'Spear Lunge', press: ['run', 'tap'], blow: 'lunge', power: 'spear', weapon: 'spear' },
    { id: 'crack', name: 'Stone Crack', press: ['hold'], blow: 'crack', power: 'hammer', weapon: 'hammer' },
    { id: 'dawn', name: 'Dawn Light', press: ['power'], blow: 'dawn', power: 'dawn' }
  ]
};

/** The heroes the table knows. */
export const HEROES = Object.keys(ROWS);

/** Where each row's still pose sits in the hero's picture (`moves-<hero>.webp`): a strip of square cells, in row order. */
export const sprite = hero => ({ src: `./moves-${hero}.webp`, cells: ROWS[hero]?.length ?? 0 });

/**
 * The rows the hero has now, in the order of the page. `powers` is the run's `story.powers` (missing: all owned); a row
 * whose power is gone stays, marked `taken`, so the player sees what the Hollow King took.
 */
export function movesFor(hero, powers) {
  return (ROWS[hero] ?? []).map((row, cell) => ({ ...row, press: [...row.press], cell, taken: Boolean(row.power) && powers?.[row.power] === false }));
}

// keeper-weapons: the three signs of each weapon the switcher shows on a switch (and the page's rows where they are the
// same move): its chain of three taps, its hold, its great finisher (tap tap hold). `blow` is the record a sign gives;
// `at` the place in the chain (the chain's third blow lights its line); `heavy` the hammer's great smash.
const LINES = {
  sword: [
    { id: 'chain', row: 'chain', press: ['tap', 'tap', 'tap'], blow: 'rise', at: 2 },
    { id: 'hold', name: 'Sky Launch', press: ['hold'], blow: 'launch' },
    { id: 'finish', row: 'wheel', press: ['tap', 'tap', 'hold'], blow: 'wheel' }
  ],
  spear: [
    { id: 'chain', name: 'Spear Chain', press: ['tap', 'tap', 'tap'], blow: 'whirl', at: 2 },
    { id: 'hold', row: 'throw', press: ['hold'], blow: 'throw' },
    { id: 'finish', row: 'storm', press: ['tap', 'tap', 'hold'], blow: 'storm' }
  ],
  hammer: [
    { id: 'chain', name: 'Hammer Chain', press: ['tap', 'tap', 'tap'], blow: 'smash', at: 2, heavy: false },
    { id: 'hold', row: 'crack', press: ['hold'], blow: 'crack' },
    { id: 'finish', name: 'Earth Breaker', press: ['tap', 'tap', 'hold'], blow: 'smash', heavy: true }
  ]
};

/** The weapon's three signs, each with its name (from its row of the page where it has one) and press. */
export function linesOf(weapon) {
  return (LINES[weapon] ?? []).map(({ row, ...line }) => ({ ...line, name: line.name ?? ROWS.keeper.find(r => r.id === row).name, press: [...line.press] }));
}

/**
 * Which sign of the weapon a blow's wind-up plays (the event of src/sim.js: `move`, `at`, `heavy`, `opens`), or null.
 * A blow that opens a chain (run, roll, switch) plays none.
 */
export function lineOf(weapon, windup) {
  if (!windup?.move || windup.opens) return null;
  const line = (LINES[weapon] ?? []).find(l => l.blow === windup.move && (l.at === undefined || l.at === windup.at) &&
    (l.heavy === undefined || l.heavy === Boolean(windup.heavy)));
  return line?.id ?? null;
}
