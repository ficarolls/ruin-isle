// What a player's pictures were like in one place. Pure: times in, one summary out. Fixed storage, so counting makes
// no garbage while the game draws.

/** Why a picture came late: the pace drew nothing in a callback, the game's own frame ran long, other work on the page
 * ran before it, the browser's work after it did, the card did, or none of these (the browser or the system). */
export const WHY = ['pace', 'game', 'page', 'render', 'card', 'browser'];

/** The place of the reason in WHY. `slot` is the time a picture had, `passed` the callbacks since the last one. */
export function reason(slot, screenHz, passed, cpu, wait, render, card, nextSlot = slot) {
  // In the half rhythm every other callback draws nothing by design: only more than that is the pace's doing.
  return passed > Math.round(nextSlot * screenHz / 1000) - 1 ? 0 : cpu > slot * .75 ? 1 : wait > nextSlot * .25 ? 2
    : cpu + render > slot * .9 ? 3 : card > slot ? 4 : 5;
}

/** Counts of values in equal steps; the last step holds everything above. */
function counts(step, size) {
  const bins = new Uint32Array(size);
  let n = 0, sum = 0;
  return {
    add(value) { bins[Math.min(size - 1, Math.max(0, Math.floor(value / step)))]++; n++; sum += value; },
    clear() { bins.fill(0); n = sum = 0; },
    get n() { return n; },
    get mean() { return n ? sum / n : 0; },
    /** The middle of the step the share `p` of the values ends in. */
    at(p) {
      if (!n) return 0;
      let seen = 0;
      for (let i = 0; i < size; i++) if ((seen += bins[i]) >= n * p) return (i + .5) * step;
      return size * step;
    }
  };
}

// Pictures by the time since the one before. Unlike percentiles, these counts of many players may be added up.
export const BANDS = [9, 12, 17.5, 21, 26, 34, 51, 101, Infinity];
export const bandName = i => BANDS[i] === Infinity ? 'gaps_over_101' : `gaps_to_${Math.floor(BANDS[i])}`;

const LONG = 5000;              // a longer gap is a sleeping device or a dialog of the system, not a late picture
const round = n => Math.round(n * 10) / 10;

export function createFrames() {
  const gaps = counts(.5, 512), cpus = counts(.25, 512), cards = counts(1, 101), renders = counts(.5, 200);
  const bands = new Uint32Array(BANDS.length), why = new Uint32Array(WHY.length);
  let last, previous, debt, lastSlot, lastCpu, passed;
  let time, drawn, missed, longest, sampled, cardLate, renderLate, scale, detail, slow;

  /** The play stops for a while (a pause, a menu): the time until the next picture is nobody's fault. */
  function rest() {
    last = previous = NaN;
    debt = lastSlot = lastCpu = passed = 0;
  }
  function clear() {
    for (const list of [gaps, cpus, cards, renders]) list.clear();
    bands.fill(0);
    why.fill(0);
    time = drawn = missed = longest = sampled = cardLate = renderLate = 0;
    scale = detail = 1;
    slow = false;
    rest();
  }

  /** One callback: its stamp, whether it drew, the time the game took, the time lost before it, and the pace. */
  function frame(now, draws, cpu, wait, pace) {
    if (now - previous > LONG) rest();
    if (previous === previous) time += now - previous;
    previous = now;
    if (!draws) { passed++; return; }
    const slot = pace.every * 1000 / pace.rate;
    drawn++;
    cpus.add(cpu);
    scale = Math.min(scale, pace.scale);
    detail = Math.min(detail, pace.detail);
    slow ||= pace.slow;
    if (last === last) {
      const gap = now - last;
      gaps.add(gap);
      longest = Math.max(longest, gap);
      let band = 0;
      while (gap > BANDS[band]) band++;
      bands[band]++;
      // Only whole slots are charged; what is less waits for the next picture, as stamps jitter.
      if (Math.abs(lastSlot - slot) > slot * .1) debt = 0;
      debt += gap / lastSlot - 1;
      const late = Math.max(0, Math.round(debt));
      debt = Math.max(-.5, debt - late);
      if (late) {
        missed += late;
        // The card and the browser's work are known for a few pictures only: held() asks them for the whole place.
        why[reason(lastSlot, pace.rate, passed, lastCpu, wait, 0, 0, slot)] += late;
      }
    }
    last = now;
    lastSlot = slot;
    lastCpu = cpu;
    passed = 0;
  }

  /** One picture in thirty: the browser's work after it, and the time until the card had finished it. */
  function sample(slot, cpu, render, card) {
    sampled++;
    renders.add(render);
    cards.add(card);
    if (card > slot) cardLate++;
    else if (cpu + render > slot * .9) renderLate++;
  }

  /** What held the pictures up: the game's own frame, other work on the page (sound, loading), the card, or the browser.
   * It says `unclear` rather than guess. */
  function held() {
    if (missed / (drawn + missed || 1) < .02) return 'none';
    if (why[1] >= missed / 2) return 'game';
    if (why[2] >= missed / 2) return 'page';
    if (sampled < 8) return 'unclear';
    const enough = missed / (drawn + missed) / 2;        // late samples must explain half of what was missed
    if (cardLate / sampled >= enough && cardLate >= renderLate && cardLate > 1) return 'card';
    return renderLate / sampled >= enough && renderLate > 1 ? 'browser' : 'unclear';
  }

  clear();
  return {
    frame, sample, rest, clear,
    get seconds() { return time / 1000; },
    summary() {
      const card = cards.n > 0;
      return {
        seconds: Math.round(time / 1000), drawn, missed, missed_share: Math.round(missed / (drawn + missed || 1) * 1e4) / 1e4,
        fps: time ? round(drawn * 1000 / time) : 0, frame_p50: round(gaps.at(.5)), frame_p95: round(gaps.at(.95)), longest_ms: Math.round(longest),
        ...Object.fromEntries(BANDS.map((_, i) => [bandName(i), bands[i]])),
        cpu_avg: round(cpus.mean), cpu_p95: round(cpus.at(.95)),
        ...(card && { card_p50: round(cards.at(.5)), card_p95: round(cards.at(.95)), browser_p50: round(renders.at(.5)), browser_p95: round(renders.at(.95)) }),
        held_by: held(), late_pace: why[0], late_game: why[1], late_page: why[2], late_other: why[5],
        scale: Math.round(scale * 100) / 100, detail: Math.round(detail * 100) / 100, slow
      };
    }
  };
}
