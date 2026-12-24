// The Moves page of the pause (design decision 18): one table of what each hero can do, read by the page and its tests.
// A press order is a list of signs: `tap` (a short press of strike), `hold` (strike kept down), `long` (kept down
// longer), `near` (a foe close in front), `roll`, `jump`, `run` (at full haste) and `power`. The page draws each sign
// as the key, button or thumb of the device in use. `blow` names the record of src/arsenal.js the press gives (for the
// chain, its first blow; `air` the blows in the air after it); `power` the power it needs; `pose` the picture.
const ROWS = {
  keeper: [
    { id: 'chain', name: 'Blade Chain', press: ['tap', 'tap', 'tap', 'tap', 'tap', 'tap'], blow: 'slash', power: null },
    { id: 'throw', name: 'Spear Throw', press: ['hold'], blow: 'throw', power: 'spear' },
    { id: 'volley', name: 'Light Volley', press: ['long'], blow: 'throw', power: 'spear' },
    { id: 'crack', name: 'Stone Crack', press: ['near', 'hold'], blow: 'crack', power: 'hammer' },
    { id: 'launch', name: 'Sky Chain', press: ['tap', 'hold', 'tap', 'tap', 'tap'], blow: 'launch', air: ['air1', 'air2', 'air3'], power: null },
    { id: 'storm', name: 'Spear Storm', press: ['tap', 'tap', 'hold'], blow: 'storm', power: 'spear' },
    { id: 'wheel', name: 'Fire Wheel', press: ['tap', 'tap', 'tap', 'hold'], blow: 'wheel', power: null },
    { id: 'sweep', name: 'Low Sweep', press: ['roll', 'tap'], blow: 'sweep', power: null },
    { id: 'lunge', name: 'Spear Lunge', press: ['run', 'tap'], blow: 'lunge', power: 'spear' },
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
