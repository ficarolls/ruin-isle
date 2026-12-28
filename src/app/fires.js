// The four fires of the Keeper: his powers and, in the King's duel, his lives. A part of its own with a plain input:
// it knows nothing of the King, the vigil or run.story; the place that shows it translates (src/main.js).
//
// Input, each frame: { burning: [4 booleans], dawn: 0..1, life: 0..1 or null (no life bar), lost: index or null (a fire
// lost this frame), won: index or null (a fire won this frame), ready: [4 booleans] usable now (optional), quiet: after
// the end, they glow calmly (optional) }, in the order of FIRES. A press of the Dawn while it is
// not full is answered by refuse().

/** The row, the same everywhere: spear, flame, hammer, Dawn. */
export const FIRES = ['spear', 'flame', 'hammer', 'dawn'];
export const DAWN = FIRES.indexOf('dawn');
/** How long a fire breaks or lights up before it rests dark or burning, in ms. */
export const CHANGE_MS = 900;

/**
 * The state of each fire, from the input and the time (ms): 'burning', 'breaking' (lost now), 'dark' (not owned),
 * 'lighting' (won now). `memory` keeps when each one last changed; pass the same object every call.
 */
export function fireStates(input, now, memory = {}) {
  memory.lostAt ??= FIRES.map(() => -Infinity);
  memory.wonAt ??= FIRES.map(() => -Infinity);
  if (input.lost !== null && input.lost !== undefined) memory.lostAt[input.lost] = now;
  if (input.won !== null && input.won !== undefined) memory.wonAt[input.won] = now;
  return FIRES.map((_, i) => {
    const burning = Boolean(input.burning?.[i]);
    if (!burning) return now - memory.lostAt[i] < CHANGE_MS ? 'breaking' : 'dark';
    return now - memory.wonAt[i] < CHANGE_MS ? 'lighting' : 'burning';
  });
}

/** The Dawn's own look: 'dark' when not owned, else 'empty', 'filling' or 'full'. */
export function dawnState(input) {
  if (!input.burning?.[DAWN]) return 'dark';
  const k = input.dawn ?? 0;
  return k >= 1 ? 'full' : k > 0 ? 'filling' : 'empty';
}

/**
 * A hit takes Dawn charge: on the ring `svg` the part it lost, from `to` up to `from` (0..1), flashes red-violet for
 * .3 s, so one sees why it went down. The flash is a third circle, made once, on the arc that was lost.
 */
export function ringLoss(svg, from, to) {
  if (!svg || !(from > to)) return;
  let arc = svg.querySelector('circle.loss');
  if (!arc) {
    // Under the fill (it lies where the fill no longer is), so the fill stays the ring's last circle for its CSS.
    const fill = svg.querySelector('circle:last-child');
    arc = fill.cloneNode();
    arc.classList.add('loss');
    arc.removeAttribute('style');
    svg.insertBefore(arc, fill);
  }
  arc.style.strokeDasharray = `${(from - to).toFixed(3)} 1`;
  arc.style.strokeDashoffset = String((-to).toFixed(3));
  arc.classList.remove('flash');
  void arc.getBoundingClientRect();
  arc.classList.add('flash');
}

/** The bar in the page: `root` holds one [data-fire] element per fire, a .ring in the Dawn's, and a .life bar. */
export function createFires(root, { now = () => performance.now() } = {}) {
  const memory = {}, slots = FIRES.map(name => root.querySelector(`[data-fire="${name}"]`));
  const ring = root.querySelector('.ring circle:last-child'), life = root.querySelector('.life');
  let shown = '', ringShown = '', lifeShown = '', dawnShown = '', readyShown = '', aimShown = '', presentUntil = 0;
  const spear = slots[FIRES.indexOf('spear')];
  // A one-time animation (lit, refused) leaves its class when it ends, so it never holds over the fire's later states.
  root.addEventListener('animationend', e => { if (e.animationName === 'dawn-lit') root.classList.remove('lit'); if (e.animationName === 'dawn-refused') root.classList.remove('refused'); });
  return {
    update(input) {
      const t = now(), states = fireStates(input, t, memory), dawn = dawnState(input);
      // A presentation ends by the player's time: a pause holds it.
      if (presentUntil && t >= presentUntil) { presentUntil = 0; root.classList.remove('show', 'intro', 'loss', 'inplace'); }
      const key = states.join();
      if (key !== shown) { shown = key; states.forEach((s, i) => { if (slots[i]) slots[i].dataset.state = s; }); }
      const ready = (input.ready ?? []).map(Boolean).join();
      if (ready !== readyShown) { readyShown = ready; slots.forEach((slot, i) => slot?.toggleAttribute('data-ready', Boolean(input.ready?.[i]))); }
      if (root.classList.contains('quiet') !== Boolean(input.quiet)) root.classList.toggle('quiet', Boolean(input.quiet));
      if (dawn !== dawnShown) {
        // Full: the sun lights up once (the .lit animation), then glows calmly.
        if (dawn === 'full' && dawnShown && dawnShown !== 'full') root.classList.remove('lit'), void root.offsetWidth, root.classList.add('lit');
        dawnShown = dawn;
        root.dataset.dawn = dawn;
      }
      const fill = String(Math.round(Math.max(0, Math.min(1, input.dawn ?? 0)) * 100) / 100);
      if (ring && fill !== ringShown) { ringShown = fill; ring.style.strokeDashoffset = String(1 - Number(fill)); }
      // The spear's fire swells while a throw is held (`aim`, 0 to 1: full at the volley's hold).
      const aim = String(Math.round(Math.max(0, Math.min(1, input.aim ?? 0)) * 20) / 20);
      if (spear && aim !== aimShown) { aimShown = aim; spear.style.setProperty('--aim', aim); spear.toggleAttribute('data-aim', aim !== '0'); }
      const bar = input.life === null || input.life === undefined ? 'none' : String(Math.round(Math.max(0, Math.min(1, input.life)) * 1000) / 1000);
      if (life && bar !== lifeShown) {
        lifeShown = bar;
        life.hidden = bar === 'none';
        if (bar !== 'none') life.style.setProperty('--life', bar);
      }
    },
    /** A press of the Dawn while it is not full: a short dry answer, the ring shakes a little. */
    refuse() {
      root.classList.remove('refused');
      void root.offsetWidth;
      root.classList.add('refused');
    },
    /**
     * The four fires step out of their corner and back: 'intro' (2.4 s, lower middle: they light up one after another,
     * at the King's entrance: four fires, four lives), 'loss' (1.6 s, upper middle: the fire `index` is torn out and
     * breaks, the bar fills under the ones left). Reduced motion: no flight, the row shows in place.
     */
    present(kind, index = -1, inPlace = false) {
      root.classList.remove('show', 'intro', 'loss', 'inplace');
      void root.offsetWidth;
      root.dataset.torn = String(index);
      root.classList.add('show', kind);
      root.classList.toggle('inplace', inPlace);   // a film's last shot frames the King: the row breaks where it stands
      presentUntil = now() + (kind === 'intro' ? 2400 : 1600);
    },
    reset() { presentUntil = 0; root.classList.remove('show', 'intro', 'loss', 'inplace'); memory.lostAt = memory.wonAt = undefined; shown = ringShown = lifeShown = dawnShown = readyShown = aimShown = ''; root.classList.remove('lit', 'refused'); }
  };
}

/**
 * The big Dawn prompt in the middle of the picture: once in a whole prologue, the first time the Dawn is full with at
 * least `crowd` foes near; it goes after the first use or `ms`, and never comes again (the fourth fire is the sign).
 */
export function createDawnPrompt({ crowd = 5, ms = 6000 } = {}) {
  let done = false, until = 0;
  return {
    /** ready: the Dawn is full; near: foes within its reach; now: ms. True while the prompt shows. */
    want({ ready, near, now }) {
      if (done || !ready) return false;
      if (!until) {
        if (near < crowd) return false;
        until = now + ms;
      }
      if (now < until) return true;
      done = true;
      return false;
    },
    used() { done = true; },
    reset() { done = false; until = 0; },
    get done() { return done; }
  };
}
