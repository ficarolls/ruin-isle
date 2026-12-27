// The shore's look for the lab and its frames (isle-shore): `__lab.shoreAt({ view })` stands Tavi where a view of the
// coast is taken, sets the sea to the view's level (and the floater laid where the view wants it), and lets the eye
// settle. Views: road (the road's end on the Hearth's rim), tower-low, tower-middle, tower-high (the bell tower from the
// beach at each level), floater (the bridge across the gut), ledge (the Crown ledge before the trench), hole (the
// Dawn's hole from its rim at low water), dawn (at its stone), rim-low and deck-low (the floor at low water to the hole).
import { notesOf } from '../levels/isle/shore/index.js';
import { HOLE, LEDGE, TOWER } from '../levels/isle/shore/land.js';
import { LEVEL, TIMES } from '../levels/isle/shore/tide.js';

const VIEWS = {
  road: { at: { x: 18, z: -331 }, face: { fx: .2, fz: -1 }, level: 'middle' },
  // The rim and the tower at low water, looking out over the floor to the Dawn's hole (the tone's two views).
  'rim-low': { at: { x: 18, z: -331 }, face: { fx: -.3, fz: -1 }, level: 'low' },
  'deck-low': { at: { x: TOWER.x - 1, z: TOWER.z - 3 }, face: { fx: -.58, fz: -.82 }, level: 'low' },
  'tower-low': { at: { x: 10, z: -344 }, face: { fx: .5, fz: -1 }, level: 'low' },
  'tower-middle': { at: { x: 10, z: -344 }, face: { fx: .5, fz: -1 }, level: 'middle' },
  'tower-high': { at: { x: TOWER.x - 1, z: TOWER.z - 3 }, face: { fx: -.4, fz: -1 }, level: 'high' },
  floater: { at: { x: 41, z: -383 }, face: { fx: 0, fz: -1 }, level: 'middle', floated: true },
  ledge: { at: { x: 56, z: -420 }, face: { fx: .7, fz: -1 }, level: 'middle', floated: true },
  hole: { at: { x: HOLE.x + 10, z: HOLE.z }, face: { fx: -1, fz: 0 }, level: 'low', floated: true },
  dawn: { at: { x: HOLE.x + 2, z: HOLE.z + 1 }, face: { fx: -1, fz: -.3 }, level: 'low', floated: true }
};

export function shoreAt(lab, game, { view = 'road' } = {}) {
  const v = VIEWS[view];
  if (!v) throw new Error(`Views: ${Object.keys(VIEWS).join(', ')}`);
  const run = game.run;
  lab.stand({ at: v.at, face: v.face });
  game.advance(0);
  const s = notesOf(run);
  if (!s) throw new Error('Not on the shore');
  for (const g of Object.values(s.groups)) g.state = 'cleared';
  run.enemies = [];
  // The sea at the view's level, still (low: lying out; high: standing high).
  Object.assign(s.tide, v.level === 'low' ? { phase: 'low', t: TIMES.fall + 60 } : v.level === 'high' ? { phase: 'high', t: TIMES.rise + 60 } : { phase: 'middle', t: 0 });
  s.tide.queue = [];
  if (v.floated) Object.assign(s.floater, { floated: true, share: 1, pose: null, prev: null });
  if (view === 'ledge') Object.assign(run.hero, { y: LEDGE.y });
  lab.advance(90);
  return { view, level: v.level, levelY: LEVEL[v.level], hero: { x: run.hero.x, y: run.hero.y, z: run.hero.z }, part: run.part };
}
