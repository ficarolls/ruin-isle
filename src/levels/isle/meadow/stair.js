// Back to the last rest: who leaves the rock's stair (falls through a gap where the kerb is down, jumps over the kerb,
// slides off its rock) and comes to stand off the way more than STAIR.below metres under where he left it, is brought
// back to the last rest he stood on, as from the sea: one heart less (a fall that already cost hearts costs no more),
// with his last heart the usual end. Not when he opened the cloak in that fall, and not at all once the meadow's fire is
// lit: then the glide is his and the isle is free. The state lives in run.story.stair; the meadow's script calls
// stairWatch every tick.
import { harm } from '../../../harm.js';
import { dropPresses } from '../../../script.js';
import { LANDINGS, RAMPS, STACKS, kerbAt, nearCrag, rampAt } from './crag.js';
import { land } from './land.js';

export const STAIR = { below: 3, settle: 12, inside: .8 };
// the foot of the stair, on the breach's ledge: the rest of one who has not reached the first one yet
const FOOT = (() => { const [x, z, y] = RAMPS[0].points[1]; return { x, z, y }; })();

/** The rest or landing (x, z) stands on, where he may be put back (at least .8 m inside its edge), or null. */
function restAt(x, z, y) {
  for (const s of STACKS) if (Math.abs(y - s.top) < .1 && Math.hypot(x - s.x, z - s.z) < s.r * .9 - STAIR.inside) return s;
  for (const l of LANDINGS) if (Math.abs(y - l.y) < .1 && Math.hypot(x - l.x, z - l.z) < l.r - STAIR.inside) return l;
  return null;
}

/** Whether (x, z) is on the way: a ramp's band, its kerb, a landing or a rest. */
const onWay = (x, z, y) => !!rampAt(x, z) || kerbAt(x, z) !== null || !!restAt(x, z, y) || LANDINGS.some(l => Math.hypot(x - l.x, z - l.z) < l.r)
  || STACKS.some(s => Math.abs(y - s.top) < .1 && Math.hypot(x - s.x, z - s.z) < s.r * .9);

export function stairWatch(run, events) {
  const h = run.hero, story = run.story;
  if (run.status !== 'play' || run.part !== 'meadow') return;
  const st = story.stair ??= { rest: { ...FOOT }, left: null, still: 0 };
  if (run.lit?.includes('meadow')) { st.left = null; return; }
  const grounded = !h.air && h.state !== 'fallen' && h.state !== 'held';
  if (grounded && nearCrag(h.x, h.z) && onWay(h.x, h.z, h.y)) {
    // on the way: where he stands now is where he left it from, if he leaves it
    if (restAt(h.x, h.z, h.y)) st.rest = { x: h.x, z: h.z, y: h.y };
    st.left = { y: h.y, cloak: false, hearts: h.hearts };
    st.still = 0;
    return;
  }
  if (!st.left) return;
  if (h.cloak > 0) st.left.cloak = true;
  // off the way: once he stands (not in the air, not sliding) under where he left it, he is put back
  if (!grounded || h.sliding === run.tick) { st.still = 0; return; }
  if (++st.still < STAIR.settle) return;
  const fell = st.left.y - h.y, gone = st.left;
  st.left = null; st.still = 0;
  if (gone.cloak || fell <= STAIR.below || !(nearCrag(h.x, h.z) || land(h.x, h.z) !== null)) return;
  const { x, z, y } = st.rest;
  Object.assign(h, { x, z, y, px: x, pz: z, py: y, vx: 0, vz: 0, vy: 0, air: 0, leap: false, airDash: false, top: y, cloak: 0,
    immune: Math.max(h.immune, run.tuning.fall.immune), state: 'move', stateTick: 0, haste: 0, roll: false });
  h.safe = { x, z, y, support: 0 };
  dropPresses(run);
  events.push({ type: 'back', x, z, stair: true });
  // one heart less, as from the sea; a fall that already cost hearts costs no more
  if (h.hearts >= gone.hearts) harm(run, h, { amount: 1, way: 'fall', source: null, forced: true, x, z }, events);
}
