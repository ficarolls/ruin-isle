// The forest's things (rules in src/toys.js): what to try along the way, the riddle of fire and moss, the mushrooms
// that throw one up, the thorns. Data only. Ids 2000-2999 (IDS); ids are kept for good: never reuse one.
//
// The riddle, east to west along one row of cells (z -202..-200): embers by the torch that smoulder for good, two
// tufts of wet moss (the fire stops there until they are cut), the dead tree on its spit (struck from the east it falls
// over the deep pool, the way it leans; burning, it falls the same way), the dry grass beyond, the ring of thorns round
// the burning tree. From the embers to the ring 22 m: under the fire's reach of 30.
import { ELDER, EMBER, FLOOR, GLADE, POOL, ROAD_LINES, SHELVES, UPPER, WATER, WELL, land } from './land.js';
import { STATIONS } from './antler.js';

const on = (x, z) => land(x, z) ?? FLOOR;
const at = (id, kind, x, z, extra = {}) => ({ id, kind, x, z, y: extra.y ?? on(x, z), ...extra });
const ACROSS = 9;                             // west and a little north: the dead tree's fall over the water to the gold

export const RIDDLE = {
  // On the mossy rise: the torch by the road, its embers, one tuft of moss, the dead tree on the lip (06's frame).
  torch: at(2003, 'brazier', -126.4, -199.2),
  embers: at(2004, 'embers', -127.1, -197),
  moss: [at(2040, 'moss', -128.6, -197)],
  deadwood: at(2050, 'deadwood', -130.3, -196.5, { lean: ACROSS }),
  ring: Array.from({ length: 12 }, (_, i) => {
    const a = i * Math.PI / 6;
    return at(2060 + i, 'thorn', EMBER.x + Math.cos(a) * EMBER.ring, EMBER.z + Math.sin(a) * EMBER.ring);
  })
};

/** Trees round the glade's rim: Old Antler runs among them burning, and they fall where he runs. */
export const GLADE_TREES = Array.from({ length: 8 }, (_, i) => {
  // 6 m in from the rim: they fall inward across his lap. (At the rim, 2.5 m in, they fell on him twice a fight and his
  // third part shrank to 18 s; the duel's eye stands behind the hero, so they rarely stand in its way.)
  const a = (-70 + i * 40) * Math.PI / 180, r = GLADE.r - 6;
  return at(2110 + i, 'tree', GLADE.x + Math.cos(a) * r, GLADE.z + Math.sin(a) * r);
});

/** The mushrooms: the fork by the hall, the four up the Elder's side, the one in the well. */
export const MUSHROOMS = {
  // By the first deck's rim: straight up it lands on itself again (it catches a fall); a step toward the deck in the
  // air lands on the deck. Never a fall of 16 m to the ground by itself.
  hall: at(2020, 'mushroom', -120, -204.6, { launch: 17.5 }),
  elder0: at(2090, 'mushroom', -154, -267.5),
  elder1: at(2091, 'mushroom', -152, -276, { y: SHELVES.s1 }),
  elder2: at(2092, 'mushroom', -156, -264, { y: SHELVES.s2 }),
  elder3: at(2093, 'mushroom', -153, -256, { y: SHELVES.s3 }),
  well: at(2094, 'mushroom', WELL.x, WELL.z, { y: WELL.floor }),
  // Under his left flank at each station of his round: back up onto him in his first part.
  ...Object.fromEntries(STATIONS.map((st, i) => [`station${i}`, at(2120 + i, 'mushroom', st.mushroom.x, st.mushroom.z)]))
};

export const THINGS = [
  // The felling wood south-west of the hall: small trees that fall where they are struck, a brazier at its edge and dry
  // grass round it, where the first thornlings come: a blade swung through the brazier's flame lights them.
  at(2001, 'brazier', -133, -229),
  ...[[-141, -237], [-137, -240], [-144, -232], [-135, -242], [-146, -238]].map(([x, z], i) => at(2010 + i, 'tree', x, z)),
  at(2100, 'crate', -145, -229),
  // The way above: a lantern on the first deck, thorns across the bridge west of it.
  at(2002, 'brazier', -123, -209.5, { y: UPPER }),
  at(2030, 'thorn', -126.5, -210, { y: UPPER }), at(2031, 'thorn', -128, -210, { y: UPPER }),
  RIDDLE.torch, RIDDLE.embers, ...RIDDLE.moss, RIDDLE.deadwood, ...RIDDLE.ring,
  // By the burning tree, out of its ring: two dry bushes and a third, the flame's first try, with nobody near.
  at(2080, 'bush', -164, -194), at(2081, 'bush', -166, -195.5), at(2082, 'bush', -167, -198.5),
  ...GLADE_TREES,
  ...Object.values(MUSHROOMS)
];

/** Dry grass, pale gold (`dry`: what burns looks it): the felling wood, the riddle's two stretches (a puzzle's cells are
 *  never put out to keep the count), the thicket, the glade (Old Antler fears a fire under him). */
export const FIELDS = [
  { x0: -142, x1: -132, z0: -238, z1: -228, dry: true },
  { x0: -132, x1: -126, z0: -198, z1: -196, puzzle: true, dry: true },
  // The far bank's gold starts 1.5 m back from the water, so the water leads the eye to the burning tree (06).
  { x0: -166, x1: -144, z0: -204, z1: -188, puzzle: true, dry: true },
  { x0: -178, x1: -162, z0: -191, z1: -181, dry: true },
  // The glade is green moss; three patches of dry gold by its rim are the fire that makes him panic (a hero who falls
  // off his back and strikes with a burning blade does not set the whole glade alight round himself).
  ...[30, 150, 270].map(d => {
    const a = d * Math.PI / 180, x = GLADE.x + Math.cos(a) * 20, z = GLADE.z + Math.sin(a) * 20;
    return { x0: x - 5, x1: x + 5, z0: z - 5, z1: z + 5, dry: true, glade: true };
  })
];
/** The glade's three dry patches, by their middles: where his stamps strike sparks and he shies from the smoke. */
export const GLADE_DRY = FIELDS.filter(f => f.glade).map(f => ({ x: (f.x0 + f.x1) / 2, z: (f.z0 + f.z1) / 2, r: 5 }));

/** The road of the story (land.js ROAD_LINES): what falls on it crumbles into rubble. */
export const ROAD = { width: 3, lines: ROAD_LINES };

export const forestToys = { things: THINGS, fields: FIELDS, water: WATER, road: ROAD, bounds: { x0: -240, x1: -72, z0: -334, z1: -120 } };

export { ELDER, POOL };
