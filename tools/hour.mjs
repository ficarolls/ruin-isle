// The whole hour played by a bot, one run from the isle's shore to the free play after the credits (src/lab/hour.js):
//   node tools/hour.mjs [--order forest,cave,shore] [--seeds 1] [--guard] [--verbose]
// Without --order every order of the last three fires is played. --guard refills the hearts each tick: then only the
// way is tried, not the fights. --keep DIR writes the save at the
// start of every leg; --from FILE goes on from one. Prints each leg's minutes and defeats; a run that stops short, or a broken rule, exits 1.
import { readFileSync, writeFileSync } from 'node:fs';
import { ORDERS, playHour } from '../src/lab/hour.js';
import { createRun } from '../src/sim.js';
import { keepIsle } from '../src/story.js';

const args = process.argv.slice(2), value = key => args.includes(key) ? args[args.indexOf(key) + 1] : null;
const orders = value('--order') ? [value('--order').split(',')] : ORDERS, seeds = Number(value('--seeds')) || 1;
const seed0 = Number(value('--seed')) || 1;
let bad = 0;
for (const order of orders) for (let seed = seed0; seed < seed0 + seeds; seed++) {
  const kept = value('--from') && JSON.parse(readFileSync(value('--from'), 'utf8'));
  let n = 0;
  const r = playHour(order, seed, { guard: args.includes('--guard'), ...value('--stuck') ? { stuck: Number(value('--stuck')) * 3600 } : {},
    ...kept ? { next: kept.next, run: createRun({ level: 'isle', checkpoint: kept.save }) } : {},
    onLeg(leg, run) {
      if (args.includes('--verbose')) console.error(`${(run.tick / 3600).toFixed(1)} min  ${leg.name}  hearts ${run.hero.hearts}/${run.hero.maxHearts}`);
      if (value('--keep')) writeFileSync(`${value('--keep')}/${order.map(p => p[0]).join('')}-${n++}-${leg.name.replaceAll(' ', '-')}.json`, JSON.stringify({ next: leg.name.startsWith('home from ') ? order.indexOf(leg.name.slice(10)) : order.filter(p => run.lit.includes(p)).length, save: keepIsle(run) }));
    } });
  console.log(`${r.won ? 'whole' : 'STOPPED'} ${order.join(' > ')} seed ${seed}: ${(r.seconds / 60).toFixed(1)} min, ${r.saves} saves`);
  for (const leg of r.legs) console.log(`   ${leg.name.padEnd(18)} ${(leg.seconds / 60).toFixed(1).padStart(5)} min  ${leg.downs} defeats`);
  if (!r.won) console.log('   ended', JSON.stringify(r.end));
  const rules = {};
  for (const f of r.faults) (rules[f.rule ?? f.text] ??= []).push(f);
  for (const [rule, list] of Object.entries(rules)) console.log(`   FAULT ${rule} x${list.length}, first ${JSON.stringify(list[0]).slice(0, 300)}`);
  if (!r.won || r.faults.length) bad = 1;
}
process.exitCode = bad;
