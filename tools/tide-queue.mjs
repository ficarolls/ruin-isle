// Start with the fast and slow roads and both late orders. Keep each seed's four
// careful fights together, then its four skilled fights, to share the longer jobs.
const roads = ['meadow-forest:spear-flame-dawn', 'meadow:spear-hammer',
  'meadow-forest-cave:spear-flame-hammer-dawn', 'meadow-cave-forest:spear-flame-hammer'];
const first = [11, 19, 12, 13, 1, 5, 7, 3, 4, 6, 8];

function priority({ job: { entry, bot, seed } }) {
  const road = roads.indexOf(entry);
  if (road < 0 || bot === 'masher') return Number.MAX_SAFE_INTEGER;
  const rank = first.indexOf(seed);
  return ((rank < 0 ? first.length + seed : rank) * 2 + Number(bot === 'skilled')) * roads.length + road;
}

export function tideGroups(pending, lanes, full) {
  const queue = full ? [...pending].sort((a, b) => priority(a) - priority(b)) : pending;
  const groups = Array.from({ length: Math.min(lanes, queue.length) }, () => []);
  queue.forEach((item, i) => groups[i % lanes].push(item));
  return groups;
}

// Without a resume directory, restore the same order as the numbered files.
export function tideRuns(batches) {
  return batches.flat().sort((a, b) => a.index - b.index).map(item => item.row);
}
