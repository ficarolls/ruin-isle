export const CARDS = [
  { id: 'edge', name: 'Long Edge', line: 'Your sword reaches farther and swings wider.' },
  { id: 'wind', name: 'Wind Cut', line: 'A third strike that hits sends a blade of wind forward.' },
  { id: 'ember', name: 'Ember', line: 'Sword hits set enemies alight.' },
  { id: 'storm', name: 'Storm Step', line: 'Dashing through enemies shocks them once every few seconds.' },
  { id: 'heart', name: 'Stone Heart', line: 'Gain two heart containers and fill two hearts.' },
  { id: 'quick', name: 'Quick Hands', line: 'Your three sword strikes finish faster.' },
  { id: 'ward', name: 'Ward Stone', line: 'A stone takes one enemy blow, ready again after 12 seconds.' },
  { id: 'fleet', name: 'Fleet Foot', line: 'Your dash is ready again much sooner.' },
  { id: 'luck', name: 'Green Luck', line: 'Bushes drop more hearts, and foes sometimes drop one.' },
  { id: 'seeker', name: "Seeker's Chime", line: 'A soft chime and light guide you to nearby hidden chests.' }
];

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

export function deal(seed, owned, chest, pool = CARDS.map(card => card.id)) {
  const random = seeded(seed, salts[chest]);
  const available = pool.filter(id => !owned.includes(id));
  // A small pool (the six old gifts of the recorded runs) may hold fewer than three: offer what is left.
  return Array.from({ length: Math.min(3, available.length) }, () => available.splice(Math.floor(random() * available.length), 1)[0]);
}
