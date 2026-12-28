// The shore's look for the lab and its frames (isle-shore): `__lab.shoreAt({ view })` stands Tavi where a view of the
// coast is taken, sets the sea to the view's level (and the floater laid where the view wants it), and lets the eye
// settle. Views: road (the road's end on the Hearth's rim), tower-low, tower-middle, tower-high (the bell tower from the
// beach at each level), floater (the bridge across the gut), ledge (the Crown ledge before the trench), hole (the
// Dawn's hole from its rim at low water), dawn (at its stone), rim-low and deck-low (the floor at low water to the hole).
import { freeHands } from '../levels/isle/shore/folk.js';
import { tideGuardian } from '../levels/isle/shore/tide-guardian.js';
import { hurtGuardian } from '../guardian.js';
import { apply } from '../toys.js';
import { GEAR, CENTER } from '../levels/isle/shore/narrow.js';
import { notesOf } from '../levels/isle/shore/index.js';
import { FLOATER_AT, HOLE, LEDGE, TOWER, TRENCH } from '../levels/isle/shore/land.js';
import { BELLS } from '../levels/isle/shore/index.js';
import { LEVEL, TIMES } from '../levels/isle/shore/tide.js';

const spot = (x,z,fx = 0,fz = -1,level = 'middle') => ({ at: { x,z }, face: { fx,fz }, level, floated: true });
const VIEWS = {
  summit: spot(48,-430,0,-1), approach: spot(59,-339),
  statue: spot(-43,-341), nib: spot(59,-341), mirel: spot(-43,-342),
  wheel: spot(-8,-447,0,-1,'low'), burden: spot(-8,-452,0,1,'low'), helped: spot(-44,-342),
  nest: spot(-96,-447,0,-1,'low'), shell: spot(-68.85,-426.9,-.45,-1,'low'),
  hall: spot(-139,-432,-1,0,'low'), treasure: spot(-144,-430.8,-1,-.2,'low'),
  hatch: spot(-135,-425), cabin: spot(127,-386,1,0), cabinOpen: spot(128,-386,1,0),
  bend: spot(33.7,-433.2,0,1), back: spot(46,-433.2,-1,0), causeway: spot(33,-421,-1,0),
  road: { at: { x: 18, z: -331 }, face: { fx: .2, fz: -1 }, level: 'middle' },
  // The rim and the tower at low water, looking out over the floor to the Dawn's hole (the tone's two views).
  'rim-low': { at: { x: 18, z: -331 }, face: { fx: -.3, fz: -1 }, level: 'low' },
  'deck-low': { at: { x: TOWER.x - 1, z: TOWER.z - 3 }, face: { fx: -.58, fz: -.82 }, level: 'low' },
  'tower-low': { at: { x: 10, z: -344 }, face: { fx: .5, fz: -1 }, level: 'low' },
  'tower-middle': { at: { x: 10, z: -344 }, face: { fx: .5, fz: -1 }, level: 'middle' },
  'tower-high': { at: { x: TOWER.x - 1, z: TOWER.z - 3 }, face: { fx: -.4, fz: -1 }, level: 'high' },
  floater: { at: { x: 41, z: -383 }, face: { fx: 0, fz: -1 }, level: 'middle', floated: true },
  // Where one decides to go on it: the bar before its ramp, and the Kettle's deck beside it.
  'floater-bar': { at: { x: 42.5, z: -380 }, face: { fx: -.08, fz: -1 }, level: 'middle', floated: true },
  'floater-kettle': { at: { x: 38, z: -386 }, face: { fx: .25, fz: -1 }, level: 'middle', floated: true },
  // The bells as the player meets them at the causeway's top; the floater bobbing on its mooring at the middle level;
  // the bay's east end where the first blind player walked to nothing.
  'deck-bells': { at: { x: TOWER.x - 2.5, z: TOWER.z - 1.2 }, face: { fx: .1, fz: -1 }, level: 'middle' },
  'bar-middle': { at: { x: 30, z: -366 }, face: { fx: .5, fz: -1 }, level: 'middle' },
  'east-end': { at: { x: 128, z: -378 }, face: { fx: .7, fz: -1 }, level: 'low' },
  // Where the eye looked straight down by hand (piece 4): beside the floater's ramp against the Kettle's hull, by the
  // tower's rock below the causeway, at the causeway's foot.
  'kettle-side': { at: { x: 40.4, z: -387.1 }, face: { fx: 0, fz: -1 }, level: 'low', floated: true },
  'rock-foot': { at: { x: 34.6, z: -358.2 }, face: { fx: 0, fz: -1 }, level: 'low', floated: true },
  'causeway-foot': { at: { x: 22.8, z: -336.9 }, face: { fx: 0, fz: -1 }, level: 'low', floated: true },
  // The new ground (the driver, after two blind players): from the deck at low water the ship lies on the gold line;
  // the great bell rung first, the ship on the sand before the gut, the stumps' gap beside it; the crossing itself.
  'deck-ship': { at: { x: TOWER.x - 3, z: TOWER.z - 2.2 }, face: { fx: -.57, fz: -.82 }, level: 'low', floated: true },
  'berth-low': { at: { x: -6, z: -370 }, face: { fx: -.3, fz: -1 }, level: 'low', floated: false },
  'on-ship': { at: { x: -12, z: -398 }, face: { fx: 0, fz: -1 }, level: 'low', floated: true },
  // Where he stands after each blow (the driver: these two frames decide the next blind player): before the small bell
  // as the ship lifts and swims; before the great bell, the sea gone, the ship across and the gold behind her. And on
  // the ship at the middle level, the sea in round it: the refuge halfway.
  'small-struck': { at: { x: BELLS.high.x, z: BELLS.high.z + 1.3 }, face: { fx: 0, fz: -1 }, level: 'middle', tide: { phase: 'high', t: 7 * 60 }, share: .45 },
  'great-struck': { at: { x: BELLS.low.x, z: BELLS.low.z + 1.3 }, face: { fx: 0, fz: -1 }, level: 'low', tide: { phase: 'low', t: 60 }, floated: true },
  'ship-refuge': { at: { x: -12, z: -404 }, face: { fx: .3, fz: 1 }, level: 'middle', floated: true, aboard: true },
  // Each trench view starts a fresh first lesson. Let the rules carry her to the frame.
  'tide-shadow': trench('move', 50),
  'tide-swell': trench('tell', 30, 'burst'),
  'tide-burst': trench('tell', 42, 'burst'),
  'tide-open': trench('open', 38, 'burst'),
  'tide-snap': trench('tell', 38, 'snap', 38),
  'tide-tail': trench('tell', 53, 'tail'),
  'tide-wall': trench('move', 6, null, TRENCH.x0 + .38),
  'tide-start': trench('move', 1, null, 56),
  // On the gut's lip where the straight line from the tower meets it, by the old bridge's stumps, at low water.
  lip: { at: { x: -10, z: -396.5 }, face: { fx: .55, fz: -1 }, level: 'low', floated: true },
  // From the bells at high water, the floater still lying afloat on its bar.
  'bells-high': { at: { x: TOWER.x - 1, z: TOWER.z - 3 }, face: { fx: .45, fz: -1 }, level: 'high', floated: false },
  // Off the floater's bow on the ledge, turned to where the way goes on: west down to the reef and the hole's light.
  'ledge-west': { at: { x: 42, z: -421 }, face: { fx: -1, fz: -.2 }, level: 'low', floated: true },
  ledge: { at: { x: 56, z: -420 }, face: { fx: .7, fz: -1 }, level: 'middle', floated: true },
  hole: { at: { x: HOLE.x + 10, z: HOLE.z }, face: { fx: -1, fz: 0 }, level: 'low', floated: true },
  dawn: { at: { x: HOLE.x + 3.4, z: HOLE.z + 1.2 }, face: { fx: -1, fz: -.35 }, level: 'low', floated: true }
};

function trench(state, tick, move, x = (TRENCH.x0 + TRENCH.x1) / 2) {
  return { at: { x, z: -445 }, face: { fx: -1, fz: .15 }, level: 'middle', floated: true, trench: { state, tick, move } };
}

export function shoreAt(lab, game, { view = 'road', guns = [], walk, weapon } = {}) {
  if (view === 'cage') {
    shoreAt(lab, game, { view: 'summit' });
    const r = game.run;
    r.lit = ['meadow', 'forest', 'cave', 'shore'];
    Object.assign(r.powers, { spear: true, flame: true, hammer: true, dawn: true });
    Object.assign(r.tale, { phase: 'isle', hunt: 'done', huntFrom: 'forest', memory: 4, mended: true });
    r.film = null;
    r.hero.weapon = weapon === 'hammer' ? 'hammer' : 'spear';
    lab.advance(2);
    return r.part;
  }
  if (view === 'cage-cut') return import('./bots.js').then(async ({ LAB_BOTS }) => {
    const [x, z] = walk;
    LAB_BOTS.cut = () => ({ x, z, strike: true });
    try { return await lab.bot('cut', null, 1); } finally { delete LAB_BOTS.cut; }
  });
  // Start at the earned opening, then use the real shift, fuse, flight and retry clocks.
  if (view === 'narrow') {
    shoreAt(lab, game, { view: 'tide-open' });
    const r = game.run, e = r.enemies.find(f => f.guard === 'tide');
    Object.assign(r.hero, { x: TRENCH.x0 + .5, px: TRENCH.x0 + .5, z: CENTER.z, pz: CENTER.z, vx: 0, vz: 0 });
    tideGuardian(); // The lab bundle has its own guardian registry.
    hurtGuardian(r, e, { way: 'blow', amount: e.hp }, []);
    game.advance(0);
    return e.state;
  }
  if (view === 'mouth' || view === 'mouth-quiet') {
    shoreAt(lab, game, { view: 'tide-open' });
    const r = game.run, e = r.enemies.find(f => f.guard === 'tide');
    tideGuardian();
    Object.assign(e, { part: 1, hp: e.maxHp * (2 / 3), move: 'cross' });
    Object.assign(r.story.fight, { reached: true, closed: 1 });
    Object.assign(r.hero, { ...CENTER, px: CENTER.x, pz: CENTER.z, vx: 0, vz: 0, fx: 0, fz: -1 });
    r.charge = 1;
    r.tale.quietUntil = view === 'mouth-quiet' ? r.tale.clock + 1200 : null;
    r.tale.mended = false;
    hurtGuardian(r, e, { way: 'blow', amount: e.hp }, []);
    game.advance(0);
    return e.state;
  }
  if (view === 'mouth-light') {
    const r = game.run, e = r.enemies.find(f => f.guard === 'tide');
    if (e?.move !== 'gulp' || e.state !== 'tell') throw Error('No gulp');
    e.hp = 1;
    return import('./bots.js').then(async ({ LAB_BOTS }) => {
      LAB_BOTS.flash = () => ({ power: true });
      try { return await lab.bot('flash', null, 1); } finally { delete LAB_BOTS.flash; }
    });
  }
  if (view === 'narrow-walk') return import('./bots.js').then(async ({ LAB_BOTS }) => {
    const [x, z, n] = walk;
    LAB_BOTS.narrow = () => ({ x, z });
    try { return await lab.bot('narrow', null, n); } finally { delete LAB_BOTS.narrow; }
  });
  if (view === 'narrow-fire') {
    for (const i of guns) apply(game.run, GEAR[i], 'fire', { by: 'hero' }, []);
    return game.run.tick;
  }
  if (view === 'narrow-retry') {
    Object.assign(game.run, { status: 'down', downTick: 0 });
    return game.run.tuning.stage.retry;
  }
  if (view === 'wheel-wave') {
    game.run.story.tide.t = TIMES.wave + 63;
    return game.run.tick;
  }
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
  if (v.tide) Object.assign(s.tide, v.tide);
  if (v.share !== undefined) Object.assign(s.floater, { floated: false, share: v.share, pose: null, prev: null });
  if (v.floated) Object.assign(s.floater, { floated: true, share: 1, pose: null, prev: null });
  if (v.floated === false) Object.assign(s.floater, { floated: false, share: 0, pose: null, prev: null });
  if (s.wheel) freeHands(run);
  if (['mirel','wheel','burden','helped','back','causeway','bend','summit'].includes(view)) {
    run.lit = ['meadow','shore'];
    s.fight = { state: 'won' };
    run.powers.flame = true;
    if (view === 'mirel') run.friends.mirel = 'asleep';
    if (view === 'helped') run.friends.mirel = 'helped';
  }
  if (view === 'hall' || view === 'treasure') {
    Object.assign(run.hero, { y:-8, py:-8, vy:0, air:0, on:0 });
    s.hallMist = view === 'hall' ? 'standing' : 'gone';
  }
  if (view === 'back' || view === 'causeway' || view === 'bend') {
    const y = view === 'back' ? 25 : view === 'bend' ? 14 : 3.5;
    Object.assign(run.hero, { y, py:y, vy:0, air:0 });
  }
  if (view === 'cabinOpen') s.cabinOpen = true;
  if (view === 'ledge' || view === 'ledge-west') Object.assign(run.hero, { y: LEDGE.y });
  // On the ship as she floats: stood first on the floor under her, he is set down from over her walk instead.
  // (her walk floats 1.5 m over the still sea, as the level's floaterPose has it; the pose itself waits for a tick)
  if (v.aboard) { const y = Math.max(FLOATER_AT.gut.top, LEVEL[v.level] + 1.5) + 2.5; Object.assign(run.hero, { x: v.at.x, z: v.at.z, y, px: v.at.x, pz: v.at.z, py: y, vy: 0, air: 1 }); }
  if (v.trench) {
    const { state, tick, move } = v.trench;
    s.fight = null;
    run.marks = run.marks.filter(mark => !mark.enemyId);
    Object.assign(run.powers, { dawn: true, spear: true });
    Object.assign(run.hero, { y: TRENCH.y, py: TRENCH.y, vy: 0, air: 0, hearts: 6 });
    for (let k = 0; k < 900; k++) {
      game.advance(1000 / 60, false);
      const e = run.enemies.find(f => f.guard === 'tide');
      if (e?.state !== state || e.stateTick < tick || move && e.move !== move) continue;
      game.advance(0);
      return { view, state, tick: e.stateTick, move: e.move, x: e.x, z: e.z, hero: { x: run.hero.x, z: run.hero.z } };
    }
    throw new Error('Did not reach ' + view);
  }
  lab.advance(90);
  return { view, level: v.level, levelY: LEVEL[v.level], hero: { x: run.hero.x, y: run.hero.y, z: run.hero.z }, part: run.part };
}
