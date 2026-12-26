// The wrecker: the Hearth wrecked by each seed (every thing that breaks broken, in an order the seed gives), a way back
// from every reachable floor, then the traveller flies in and plays it. Exit 1 on a trap or a fault.
// Usage: node tools/wreck.mjs [--seeds 10]
import { wreckedFlight } from '../src/lab/wreck.js';

const at = process.argv.indexOf('--seeds'), count = at < 0 ? 10 : Number(process.argv[at + 1]);
let bad = 0;
for (let seed = 1; seed <= count; seed++) {
  const { result, trip } = wreckedFlight(seed);
  const ok = !result.stuck.length && trip.won && !trip.faults.length;
  if (!ok) bad++;
  console.log(`hearth wrecked, seed ${seed}: ${result.broken.length} broken, ${result.stuck.length} trapped floors${result.stuck[0] ? ` (first at ${result.stuck[0].x}, ${result.stuck[0].z})` : ''}, traveller ${trip.won ? 'through' : `stopped after ${trip.completed.join(', ') || 'nothing'}`}${trip.faults.length ? `, ${trip.faults.length} faults` : ''}`);
}
console.log(`wrecker: ${count - bad}/${count} seeds clean`);
process.exit(bad ? 1 : 0);
