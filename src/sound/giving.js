// The summit changes the mix without changing the clock of the surviving layers.
// A saved run can reach the scene before the first press opens the audio context.
export function givingControl(group, stockScene) {
  let owner, mask, hushed, priming, shown;

  function reset() {
    group.leave();
    owner = mask = hushed = priming = shown = undefined;
  }

  function unlock() {
    if (priming) group.prime(priming);
    if (owner) group.set(owner, mask, hushed);
  }

  // Only the live picture can confirm the cut. The step can change while the
  // cloak is still moving, and a camera update need not result in a draw.
  function showMorning(run) {
    if (shown === run || run.level !== 'summit' || run.stepName !== 'dawn') return false;
    shown = run;
    return true;
  }

  function select(where, run) {
    const summit = where.state === 'playing' && where.level === 'summit';
    if (!summit || where.step !== 'dawn' || shown !== run) shown = undefined;
    if (summit && where.step === 'halden') {
      if (priming !== run) {
        reset();
        priming = run;
        group.prime(run);
      }
    } else if (summit && where.step === 'let') {
      const n = where.story.n ?? 0, quiet = where.story.remindedAt === n;
      priming = undefined;
      if (owner !== run || mask !== n || hushed !== quiet) {
        owner = run;
        mask = n;
        hushed = quiet;
        group.set(run, n, quiet);
      }
      return 'giving';
    } else if (owner || priming) reset();
    if (summit && where.step === 'dawn') return shown === run ? 'morning' : null;
    return stockScene(where);
  }

  return { select, showMorning, reset, unlock };
}
