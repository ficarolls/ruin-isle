// `weapons`: what an old gift does with each of Tavi's weapons on the isle (the meadow of the prologue knows only the sword).
export const CARDS = [
  { id: 'edge', name: 'Long Edge', line: 'Your sword reaches farther and swings wider.',
    weapons: { sword: 'reach and arc', spear: 'whirl and lunge reach farther', hammer: 'smash and fall reach farther' } },
  { id: 'wind', name: 'Wind Cut', line: 'A third strike that hits sends a blade of wind forward.',
    weapons: { sword: 'the third cut', spear: 'the whirl, the third blow', hammer: 'nothing: the hammer is the fourth' } },
  { id: 'ember', name: 'Ember', line: 'Sword hits set enemies alight.',
    weapons: { sword: 'sets alight; with the flame, burns twice as long', spear: 'the same', hammer: 'the same' } },
  { id: 'storm', name: 'Storm Step', line: 'Dashing through enemies shocks them once every few seconds.',
    weapons: { sword: 'rolls and dashes', spear: 'the lunge too', hammer: 'rolls and dashes' } },
  { id: 'heart', name: 'Stone Heart', line: 'Gain two heart containers and fill two hearts.',
    weapons: { sword: 'two hearts', spear: 'two hearts', hammer: 'two hearts' } },
  { id: 'quick', name: 'Quick Hands', line: 'Your three sword strikes finish faster.',
    weapons: { sword: 'the cuts', spear: 'the whirl', hammer: 'the smash' } },
  { id: 'ward', name: 'Ward Stone', line: 'A stone takes one enemy blow, ready again after 12 seconds.',
    weapons: { sword: 'one blow', spear: 'one blow', hammer: 'one blow' } },
  { id: 'fleet', name: 'Fleet Foot', line: 'Your dash is ready again much sooner.',
    weapons: { sword: 'the roll', spear: 'the roll, and so the lunge after it', hammer: 'the roll' } },
  { id: 'luck', name: 'Green Luck', line: 'Bushes drop more hearts, and foes sometimes drop one.',
    weapons: { sword: 'hearts', spear: 'hearts', hammer: 'hearts' } },
  { id: 'seeker', name: "Seeker's Chime", line: 'A soft chime and light guide you to nearby hidden chests.',
    weapons: { sword: 'chests', spear: 'chests', hammer: 'chests' } }
];

/** The gifts of the powers, two for each; a chest offers one only once its power is won (`needs`). */
export const POWER_CARDS = [
  { id: 'twin', needs: 'spear', name: 'Twin Gale', line: 'Lunge with the spear twice in a row.' },
  { id: 'skewer', needs: 'spear', name: 'Skewer', line: 'Your lunge drags light foes along, over edges too.' },
  { id: 'wildfire', needs: 'flame', name: 'Wildfire', line: 'A burning foe sets its neighbour alight.' },
  { id: 'warmHeart', needs: 'flame', name: 'Warm Heart', line: 'Every eighth foe that burns away drops a heart.' },
  { id: 'aftershock', needs: 'hammer', name: 'Aftershock', line: 'A second ring follows every blow of the hammer.' },
  { id: 'stonebreaker', needs: 'hammer', name: 'Stonebreaker', line: 'Everything you bring down hits twice as hard.' },
  { id: 'morning', needs: 'dawn', name: 'Long Morning', line: 'The Dawn slows time for three seconds.' },
  { id: 'firstLight', needs: 'dawn', name: 'First Light', line: 'The Dawn fills a third faster.' }
];

/** Every gift the isle knows: the ten old ones and the eight of the powers. */
export const ALL_CARDS = [...CARDS, ...POWER_CARDS];
export const cardOf = id => ALL_CARDS.find(card => card.id === id);

export const OLD_GIFTS = CARDS.slice(0, 6).map(card => card.id);
export const CHESTS = ['small', 'big', 'thicket', 'stones', 'tower'];
const salts = { small: 0x5582c99c, big: 0xf4568ef2, thicket: 0xc977c417, stones: 0x9fdf5b21, tower: 0xc4187e35 };

export function seeded(seed, salt) {
  let state = (seed ^ salt) >>> 0;
  return () => {
    state = (state + 0x9e3779b9) >>> 0;
    let n = state;
    n = Math.imul(n ^ (n >>> 16), 0x21f0aaad);
    n = Math.imul(n ^ (n >>> 15), 0x735a2d97);
    return ((n ^ (n >>> 15)) >>> 0) / 4294967296;
  };
}

/** A chest of the isle has a name of its own; its salt comes from the name, so a new chest needs no table row. */
export function saltOf(chest) {
  if (Object.hasOwn(salts, chest)) return salts[chest];
  let h = 0x811c9dc5;
  for (const c of chest) h = Math.imul(h ^ c.charCodeAt(0), 0x01000193) >>> 0;
  return h;
}

/** The gifts a chest may offer a hero with these powers: never one whose power he has not won. */
export const giftsFor = (powers, pool = ALL_CARDS.map(card => card.id)) =>
  pool.filter(id => { const needs = cardOf(id)?.needs; return !needs || Boolean(powers?.[needs]); });

export function deal(seed, owned, chest, pool = CARDS.map(card => card.id)) {
  const random = seeded(seed, saltOf(chest));
  const available = pool.filter(id => !owned.includes(id));
  // A small pool (the six old gifts of the recorded runs) may hold fewer than three: offer what is left.
  return Array.from({ length: Math.min(3, available.length) }, () => available.splice(Math.floor(random() * available.length), 1)[0]);
}
