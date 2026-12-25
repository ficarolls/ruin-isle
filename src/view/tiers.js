// The largest picture of each tier, in pixels. Pace only changes the part drawn.
// A phone draws tier 0: no MSAA, no glow. On an iPhone in play the card took 17-21 ms a picture at tier 1, also at 55%
// pixels, while a measured burst said 9 ms, so the burst cannot choose a phone's tier. ?quality= may still force one.
// What a place may ask of the two phone tiers: 120 draws and 450 000 triangles in view, 90 MB of targets, shadow maps and
// textures; of the top tier 250, 1 900 000 and 260 MB. A tier above the memory is never chosen; ?quality= may force one.
export const MEMORY = { phone: 90e6, other: 260e6 };
const tiers = [
  { grass: .34, most: 800000, samples: 0, glow: false, shadow: 1024, rain: .35 },
  { grass: .50, most: 1000000, samples: 4, glow: true, shadow: 1024, rain: .50 },
  { grass: .74, most: 3000000, samples: 4, glow: true, shadow: 2048, rain: .75 },
  // The screen's own pixels on a large retina screen: so many that edge smoothing in the grade (FXAA) replaces MSAA.
  // Under 1.5 pixels to the CSS pixel it stays as before: at most 3.7 M pixels, with MSAA for the edges.
  { grass: 1, most: 5500000, samples: 0, glow: true, shadow: 2048, rain: 1 }
].map((row, index) => ({ ...row, index }));

export function pictureTiers(width, height, dpr, phone) {
  return tiers.map(base => {
    const row = base.index === 3 && dpr < 1.5 ? { ...base, most: 3700000, samples: 4 } : base;
    const ratio = Math.min(row.index === 3 ? Math.max(dpr, 1.25) : dpr, Math.sqrt(row.most / (width * height)));
    const w = Math.max(1, Math.floor(width * ratio)), h = Math.max(1, Math.floor(height * ratio));
    return { ...row, phone, w, h };
  });
}

/** The highest tier, from `from` down, whose memory fits; tier 0 when none does, as there is nothing lower. */
export function highest(tiers, fits, from = tiers.length - 1) {
  let i = from;
  while (i > 0 && !fits(tiers[i])) i--;
  return i;
}

/** Where the choice starts: a forced ?quality=, else phones 0 and others the highest of 0-2 under the memory cap
 *  (tier 3 has no MSAA, so it may fit where tier 2 does not). */
export const startTier = (tiers, fits, quality = null) => quality ?? highest(tiers, fits, tiers[0].phone ? 0 : 2);

const rooms = { auto: [.70, .50], sharp: [.95, .70], smooth: [.45, .35] };

/** top: the highest tier the memory allows; fits: whether a tier's memory fits, as tiers do not grow in order. */
export async function chooseTier(tiers, mode, slot, measure, top = 3, fits = () => true) {
  const phone = tiers[0].phone, room = slot * rooms[mode][Number(phone)];
  top = Math.min(top, phone ? 0 : 3);
  let i = highest(tiers, fits, Math.min(phone ? 0 : 2, top)), cost = await measure(tiers[i]);
  // A card that was asleep answers slowly at first: ask twice before giving up quality.
  if (cost > room) cost = Math.min(cost, await measure(tiers[i]));
  // Without MSAA the top tier may cost less than the one under it: it is measured, not guessed from its pixels.
  const lighter = j => j <= top && fits(tiers[j]) && tiers[j].samples < tiers[i].samples;
  if (cost > room) {
    if (lighter(3) && await measure(tiers[3]) <= room) return tiers[3];
    while (i > 0 && cost > room) cost = await measure(tiers[--i]);
  } else {
    while (i < top) {
      let j = i + 1;
      while (j <= top && !fits(tiers[j])) j++;
      if (j > top) break;
      const from = tiers[i], next = tiers[j];
      if (next.samples >= from.samples && cost * next.w * next.h > room * from.w * from.h) break;
      const nextCost = await measure(next);
      if (nextCost > room) break;
      cost = nextCost;
      i = j;
    }
  }
  return tiers[i];
}

export async function batchCost(drawBatch) {
  const costs = [];
  // A batch measured while the page was hidden says nothing (Infinity): it is asked again.
  for (let tries = 0; costs.length < 5 && tries < 12; tries++) {
    const cost = await drawBatch();
    if (cost === Infinity) continue;
    const agrees = costs.some(ms => Math.max(cost, ms) <= 1.1 * Math.min(cost, ms));
    costs.push(cost);
    if (agrees) break;
  }
  return costs.length ? Math.min(...costs) : Infinity;
}
