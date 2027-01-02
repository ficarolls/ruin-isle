import { inPrologue } from './flow.js';
import { arsenalOn, dawnReady, has, taviOn } from '../arsenal.js';
import { movesFor, sprite } from './moves.js';
import { isIsle, levelOf } from '../levels/index.js';
import { BOWL } from '../levels/isle/meadow/land.js';

/** Tavi by the meadow's cold bowl, his fight won: the power button lights the first fire (also on touch). */
export const atColdBowl = run => run?.part === 'meadow' && run.story?.bowl === 'cold' && run.stepName === 'free' && !run.lit?.includes('meadow') &&
  Math.hypot(run.hero.x - BOWL.x, run.hero.z - BOWL.z) < BOWL.r + 1.6 && Math.abs(run.hero.y - BOWL.y) < 1;

const keys = (...names) => names.map(name => `<kbd>${name}</kbd>`).join('');

// Shared by the controls list and the lessons.
const HELP = {
  keys: { move: `${keys('W', 'A', 'S', 'D')} move`, look: `${keys('Mouse')} look`, jump: `${keys('Space')} jump`,
    dash: `${keys('Shift')} run, ${keys('K')} or ${keys('Right click')} roll`, strike: `${keys('J')} or ${keys('Click')} strike`, pause: `${keys('Esc')} pause`, skip: `Hold ${keys('Enter')} skip intro` },
  pad: { move: `${keys('L')} move`, look: `${keys('R')} look`, jump: `${keys('A')} jump`,
    dash: `${keys('L3')} run, ${keys('B')} roll`, strike: `${keys('X')} strike`, pause: `${keys('Start')} pause`, skip: `Hold ${keys('Y')} skip intro` },
  touch: { move: 'Left thumb moves', look: 'Drag to look', jump: 'Jump', run: 'Push the stick past the ring to run', dash: 'Roll out of danger', strike: 'Strike with the sword' }
};

/** The pad buttons that take `to` into the hand from `from`: LB goes to the next of sword, spear, hammer, LT back. */
export function padTo(from, to) {
  const order = ['sword', 'spear', 'hammer'], steps = (order.indexOf(to) - order.indexOf(from) + 3) % 3;
  return steps === 1 ? keys('LB') : steps === 2 ? keys('LT') : '';
}

// Lessons that teach one move at the moment it is needed; the others use the line of HELP.
const LESSON = {
  keys: { run: `Hold ${keys('Shift')} to run`, roll: `${keys('K')} or ${keys('Right click')} roll out of the red`,
    spear: `${keys('2')} Spear: hold ${keys('J')} to throw through the line`, hammer: `${keys('3')} Hammer for the armoured soldier` },
  pad: { run: `Press ${keys('L3')} to run`, roll: `${keys('B')} roll out of the red`,
    // The pad's presses from the weapon in hand: LB the next, LT the one before (keeper-weapons).
    spear: from => `${padTo(from, 'spear')} Spear: hold ${keys('X')} to throw through the line`, hammer: from => `${padTo(from, 'hammer')} Hammer for the armoured soldier` },
  touch: { run: 'Push the stick past the ring to run', roll: 'Roll out of the red',
    spear: 'Take the spear: hold strike to throw through the line', hammer: 'Take the hammer for the armoured soldier' }
};
// On the isle no blow is drawn on the ground. Before Orrin's lesson (memory 1) every flash means: roll; after it a
// white glint can be met with a strike (the counter lesson), a violet one only rolled from.
const ISLE_LESSON = {
  keys: { hive: 'Carry it gently', roll: `When it flashes: ${keys('K')} roll`, counter: `White glint: ${keys('J')} strike as it lands`,
    glide: `Jump, then hold ${keys('Space')} to glide`, plunge: `In the air, ${keys('J')} strikes down`, finish: `${keys('J')} by a kneeling guardian ends it`,
    spear: `Third strike: the spear`, hammer: 'Strike cracked stone: the hammer', dawn: `${keys('F')} the Dawn`, flame: 'Fire lights your blade', help: `Hold ${keys('F')}: Flick burns brighter`, helpAlone: `Hold ${keys('F')} 1s for help`, bowl: `${keys('F')} light the fire`, skip: `Hold ${keys('F')} skip` },
  pad: { hive: 'Carry it gently', roll: `When it flashes: ${keys('B')} roll`, counter: `White glint: ${keys('X')} strike as it lands`,
    glide: `Jump, then hold ${keys('A')} to glide`, plunge: `In the air, ${keys('X')} strikes down`, finish: `${keys('X')} by a kneeling guardian ends it`,
    spear: `Third strike: the spear`, hammer: 'Strike cracked stone: the hammer', dawn: `${keys('RB')} the Dawn`, flame: 'Fire lights your blade', help: `Hold ${keys('RB')}: Flick burns brighter`, helpAlone: `Hold ${keys('RB')} 1s for help`, bowl: `${keys('RB')} light the fire`, skip: `Hold ${keys('RB')} skip` },
  touch: { hive: 'Carry it gently', roll: 'When it flashes: roll', counter: 'White glint: tap Strike as it lands',
    glide: 'Jump, then hold Jump to glide', plunge: 'In the air, Strike strikes down', finish: 'Strike by a kneeling guardian ends it',
    spear: 'Third strike: the spear', hammer: 'Strike cracked stone: the hammer', dawn: 'Tap Dawn: the sun button', flame: 'Fire lights your blade', help: 'Hold Dawn: Flick burns brighter', helpAlone: 'Hold Dawn 1s for help', bowl: 'Tap Dawn: light the fire', skip: 'Hold Dawn: skip' }
};
// Under the controls: what the lessons taught, to read again.
const TIPS = ['Red on the ground: a blow is coming', 'A roll is safe for its first third of a second'];
const ISLE_TIPS = ['A white glint can be met: strike as it lands', 'A violet glint cannot: roll, safe for the first third of a second'];

// The Moves page draws each sign of a press in the device's own look: a key cap, a pad button or the thumb's icon.
const icon = (name, label) => `<i class="sign" role="img" aria-label="${label}"><svg aria-hidden="true"><use href="#i-${name}"/></svg></i>`;
const cap = (name, label) => `<kbd aria-label="${label}">${name}</kbd>`;
const SIGNS = {
  keys: { strike: cap('J', 'strike'), roll: cap('K', 'roll'), jump: cap('Space', 'jump'), run: cap('Shift', 'run'), power: cap('F', 'power') },
  pad: { strike: cap('X', 'strike'), roll: cap('B', 'roll'), jump: cap('A', 'jump'), run: cap('L3', 'run'), power: cap('RB', 'power') },
  touch: { strike: icon('blade', 'strike'), roll: icon('dash', 'roll'), jump: icon('jump', 'jump'), run: icon('stick', 'run'), power: icon('dawn', 'Dawn') }
};
const MARKS = { tap: 'tap', hold: 'hold', long: 'long hold' };
/** One row's press as signs: a strike cap once before each run of taps and holds, a dot for a tap, a bar for a hold. */
export function pressSigns(press, device) {
  const signs = SIGNS[device] ?? SIGNS.keys;
  let out = '', striking = false;
  for (const sign of press) {
    if (MARKS[sign]) {
      if (!striking) out += signs.strike;
      striking = true;
      out += `<b class="${sign}" role="img" aria-label="${MARKS[sign]}"></b>`;
      continue;
    }
    striking = false;
    out += sign === 'near' ? icon('near', 'foe close') : signs[sign];
  }
  return out;
}
// The hero whose moves the page shows: the Keeper in a place of his arsenal; elsewhere none yet.
// The Moves table is the Keeper's: Tavi on the isle has one button and no table (his lessons teach his blows).
const heroOf = run => run && arsenalOn(run) && !taviOn(run) ? 'keeper' : null;

/** The throw's hint shows while the place's script asks for it (`story.throwHint`) and the Keeper still has the spear. */
export const throwHintOn = run => Boolean(run) && arsenalOn(run) && Boolean(run.story?.throwHint) && has(run, 'spear');

const hidden = (el, value) => { if (el.hidden !== value) el.hidden = value; };
const inert = (el, value) => { if (el.inert !== value) el.inert = value; };
const text = (el, value) => { if (el.textContent !== value) el.textContent = value; };
const html = (el, value) => { if (el.innerHTML !== value) el.innerHTML = value; };
const attr = (el, key, value) => { if (el.getAttribute(key) !== value) el.setAttribute(key, value); };
const toggle = (el, name, on) => { if (el.classList.contains(name) !== on) el.classList.toggle(name, on); };
const items = 'button:not([disabled]), input:not([disabled]), a[href]';

export function createScreens(ui, { send, pick, guard, onHover, changeSettings, now }) {
  const panels = ['menu', 'confirm', 'credits', 'settings', 'choosing', 'paused', 'result', 'moves', 'book', 'map'];
  const form = ui['settings-form'];
  let top = null, pendingFocus = null, marked = null, device = '', lesson = null, veil = false, leavingAt = null;
  let settings, holdPart = -1, captionName = '', movesDrawn = '', hasMoves = false, movesRun = null;
  const openers = new Map();                     // the button each panel was opened from, to give focus back to

  function controls() {
    // Only what is really there: a control hidden by the layout (the phone's page turners on a desk) is skipped.
    return [...top?.querySelectorAll(items) ?? []].filter(el => !el.hidden && !el.closest('[hidden], [inert]') && el.getClientRects().length);
  }
  function mark(el) {
    if (marked === el) return;
    if (marked) delete marked.dataset.on;
    marked = el;
    if (marked?.matches('button')) marked.dataset.on = 'true';
  }
  function select(el, sound = false, scroll = false) {
    if (!el) return;
    if (sound && document.activeElement !== el) onHover();
    if (document.activeElement !== el) {
      el.focus({ preventScroll: true });
      // A short screen scrolls its panel: keep a control chosen by keys or pad in view (never on hover).
      if (scroll && top?.scrollHeight > top?.clientHeight) el.scrollIntoView({ block: 'nearest' });
    }
    mark(el);
  }
  function focus(state) { pendingFocus = state; }
  // The Moves: its entry shows where the hero has a table; its rows are drawn when it opens, and again when the device or
  // the powers change. The picture loads only then.
  function moves(run, open) {
    const hero = heroOf(run);
    movesRun = run;
    hasMoves = Boolean(hero) && movesFor(hero).length > 0;
    hidden(ui['to-moves'], !hasMoves);
    if (!open || !hasMoves) return;
    const rows = movesFor(hero, run.story?.powers), key = `${hero} ${device} ${rows.map(r => r.taken ? 0 : 1).join('')}`;
    if (key === movesDrawn) return;
    movesDrawn = key;
    const { src, cells } = sprite(hero);
    ui['moves-list'].style.setProperty('--sprite', `url("${src}")`);
    ui['moves-list'].style.setProperty('--cells', String(cells));
    // keeper-weapons: a column for each weapon (its sign and name over its rows), the Dawn under them.
    const item = row => `<li data-move="${row.id}"${row.taken ? ' class="taken"' : ''}>` +
      `<i class="pose" style="--cell: ${row.cell}" aria-hidden="true"></i><span class="name">${row.name}</span>` +
      `<span class="press">${pressSigns(row.press, device)}</span>${row.taken ? '<span class="away">taken</span>' : ''}</li>`;
    const groups = [...new Set(rows.map(row => row.weapon ?? null))];
    html(ui['moves-list'], groups.map(weapon => weapon
      ? `<li class="weapon-moves" data-weapon="${weapon}"><h3><svg aria-hidden="true"><use href="#i-w-${weapon}"/></svg>${weapon[0].toUpperCase() + weapon.slice(1)}</h3>` +
        `<ul>${rows.filter(row => row.weapon === weapon).map(item).join('')}</ul></li>`
      : rows.filter(row => !row.weapon).map(item).join('')).join(''));
  }
  function show(flow, { hasCheckpoint = flow.checkpoint, ending = false, run = null } = {}) {
    const { state } = flow, playing = state === 'playing' || state === 'prologue';
    moves(run, state === 'moves');
    if (document.body.dataset.state !== state) document.body.dataset.state = state;
    inert(ui['loading-screen'], state !== 'loading');
    for (const name of panels) {
      hidden(ui[name], name !== state);
      inert(ui[name], name !== state);
    }
    const failed = flow.water.failed;
    hidden(ui['water-failed'], state !== 'water' || !failed);
    attr(ui.water, 'aria-hidden', String(state !== 'water' || !failed));
    inert(ui.water, state !== 'water' || !failed);
    if (state === 'loading') {
      toggle(ui.loading, 'progress', !failed);
      text(ui.loading, failed ? 'The island could not be loaded.' : 'The night is coming…');
    }
    hidden(ui['loading-retry'], state !== 'loading' || !failed);
    hidden(ui['skip-intro'], !inPrologue(flow));
    hidden(ui['to-menu'], flow.level !== 'meadow');
    const isle = isIsle(flow.level);
    for (const id of ['to-map', 'to-book', 'to-new']) hidden(ui[id], !isle);
    hidden(ui['flick-field'], !isle);
    hidden(ui['confirm-text'], isle);
    hidden(ui['confirm-isle'], !isle);
    toggle(document.body, 'isle', isle);
    hidden(ui.hud, !playing && !flow.stack.some(s => ['playing', 'prologue', 'choosing'].includes(s)) && state !== 'choosing');
    inert(ui.hud, !playing || ending);
    inert(ui.world, !playing && state !== 'shore');
    if (!playing) hidden(ui.label, true);
    const skip = state === 'prologue' || state === 'shore' || state === 'water' && flow.after === 'shore' || ending && state === 'playing';
    hidden(ui.skip, !skip);
    inert(ui.skip, !skip);
    text(ui['skip-text'], state === 'prologue' ? 'Skip intro' : 'Skip');
    if (state === 'prologue') attr(ui.skip, 'aria-describedby', 'skip-how');
    else if (ui.skip.hasAttribute('aria-describedby')) ui.skip.removeAttribute('aria-describedby');
    text(ui['menu-hint'], hasCheckpoint ? 'Continue from your last checkpoint.' : '');
    const next = panels.includes(state) ? ui[state] : failed && state === 'water' ? ui.water : failed && state === 'loading' ? ui['loading-screen'] : null;
    let back = null;
    if (top !== next) {
      const was = top, active = document.activeElement;
      back = was && openers.get(was);
      if (next && was?.contains(active)) openers.set(next, active);
      if (was && (!next || back && next.contains(back))) openers.delete(was);     // closed or gone back; a nested panel keeps it
      mark(null);
      top = next;
      if (top) pendingFocus = state;
    }
    if (pendingFocus === state) {
      pendingFocus = null;
      select(back && top?.contains(back) && controls().includes(back) ? back : controls()[0]);
    }
  }

  function water(on, immediate = false) {
    if (immediate) { hidden(ui.water, true); leavingAt = null; }
    if (veil === on) return;
    veil = on;
    toggle(ui.water, 'leaving', !on);
    if (on) { leavingAt = null; hidden(ui.water, false); }
    else if (!immediate) leavingAt = now();
  }
  function advance() {
    if (leavingAt !== null && now() - leavingAt >= 1400) {
      hidden(ui.water, true);
      leavingAt = null;
    }
  }
  function shoreFade(opacity) {
    const value = opacity === 1 ? '' : String(opacity.toFixed(3));
    if (ui.world.style.opacity !== value) ui.world.style.opacity = value;
  }
  function hold(part) {
    if (part === holdPart) return;
    holdPart = part;
    ui.skip.style.setProperty('--hold', part);
  }
  let onIsle = false;
  function showDevice(value, isle = onIsle) {
    if (device === value && onIsle === isle) return;
    device = value;
    onIsle = isle;
    document.body.dataset.device = value;
    const tips = isle ? ISLE_TIPS : TIPS;
    html(ui.controls, [...Object.values(HELP[value]).map(t => `<li>${t}</li>`), ...tips.map(t => `<li class="tip">${t}</li>`)].join(''));
    lesson = null;
    moves(movesRun, !ui.moves.hidden);
  }
  function hint(want, weapon = 'sword') {
    // The isle has its own words: there is no red on its ground ("roll out of the red" never shows there).
    const said = (onIsle ? ISLE_LESSON[device]?.[want] : LESSON[device]?.[want]) ?? HELP[device]?.[want] ?? '', message = typeof said === 'function' ? said(weapon) : said;
    if (message === lesson) return;
    lesson = message;
    // Flick's offer of help names its key in the same moment as his line, over a boss bar and a caption too.
    if (want === 'help' || want === 'helpAlone') ui.hint.dataset.want = 'help'; else delete ui.hint.dataset.want;
    hidden(ui.hint, !message);
    if (message) html(ui.hint, message);
  }
  function soundHint(on) { hidden(ui['sound-hint'], !on); }
  // The spoken line: the speaker's name in their colour over what they say. It comes in quietly and fades out;
  // the words stay while it fades, so nothing jumps. A screen reader hears each new line once.
  function caption(line, compact = false) {
    // A line is new when who says what changes, or his face: an exchange's lines share one name.
    const name = line ? `${line.who}|${line.speaker}|${line.text}|${line.mood ?? ''}` : '';
    // The bridge can fill with enemies while Flick is still talking. Make
    // room without opening the line again or resetting its entrance.
    if (line) toggle(ui.caption, 'face', !!line.mood && !compact);
    if (name === captionName) return;
    captionName = name;
    toggle(ui.caption, 'on', !!line);
    attr(ui.caption, 'data-line', name);
    if (!line) return;
    attr(ui.caption, 'data-cue', line.name ?? '');
    attr(ui.caption, 'data-who', line.who);
    // Flick's face beside his words, in the mood of the line (the isle): he lives in a lantern nobody sees into.
    if (line.mood) ui['caption-mood'].src = `./flick/${line.mood}.webp`;
    text(ui['caption-who'], line.speaker);
    text(ui['caption-said'], line.text);
    // The entrance plays again for every new line, also one by the same speaker.
    ui.caption.classList.remove('said', 'cut');
    void ui.caption.offsetWidth;
    ui.caption.classList.add('said');
  }
  function powerLabel(word) {
    const label = ui.power.querySelector?.('span');
    if (label && label.textContent !== word) { label.textContent = word; ui.power.setAttribute?.('aria-label', word); }
  }

  // The power thumb or key cap, called each frame. On the isle (isle-meadow): it shows while the Dawn is full, while
  // Flick offers help (the same key takes it), at the cold bowl, for nearby actions, and on touch for skipping a film. In the
  // vigil (the prologue): on touch the Dawn's sign is always there while he owns it, dim until full, its ring filling;
  // with keys or a pad the sign is the fourth fire (src/app/fires.js), and this big prompt shows only when `prompt` says.
  function power(run, prompt = false, action = null) {
    if (run && isIsle(run.level)) {
      const skippable = device === 'touch' && (!!run.film || run.part === 'terrace');
      // A nearby action (the Hearth's doors and lectern) shows its key cap on every device: a player with keys tried E
      // and Enter at a shut door and never learnt it was F.
      const final = run.tale?.phase === 'temple' && !['wave1', 'wave2', 'king', 'halden', 'ascent'].includes(run.stepName);
      const ready = final || dawnReady(run) || !!run.tale?.offer || atColdBowl(run) || skippable || !!levelOf(run).acts?.(run);
      hidden(ui.power, !ready);
      inert(ui.power, !ready);
      // Its word: the nearby action's (Open, Read, Talk) unless the Dawn, help or the bowl take the key.
      const word = final ? action ?? 'Skip' :
        ready && (['Cross', 'Wait'].includes(levelOf(run).actWord?.(run)) || !dawnReady(run)) && !run.tale?.offer && !atColdBowl(run) ? levelOf(run).actWord?.(run) ?? 'Dawn' : 'Dawn';
      powerLabel(word);
      // The vigil's Dawn sign (taken, empty, its ring) is not Tavi's: none of it stays after the prologue.
      for (const name of ['taken', 'empty', 'prompt']) ui.power.classList.remove(name);
      if (ui.power.style.getPropertyValue('--dawn-left')) ui.power.style.removeProperty('--dawn-left');
      return;
    }
    powerLabel('Dawn');
    const touch = document.body.dataset.device === 'touch', keeper = Boolean(run) && arsenalOn(run), owned = keeper && has(run, 'dawn');
    const ready = owned && dawnReady(run), shown = touch ? keeper : ready && prompt;
    hidden(ui.power, !shown);
    inert(ui.power, !(touch ? owned : shown));
    if (touch && keeper) {
      // A Dawn the King took stays as a dark, cracked sign; the once-prompt makes the full thumb pulse.
      ui.power.classList.toggle('taken', !owned);
      ui.power.classList.toggle('empty', !ready);
      ui.power.classList.toggle('prompt', ready && prompt);
      const left = String(1 - Math.round(Math.min(1, run.story.charge ?? 0) * 100) / 100);
      if (ui.power.style.getPropertyValue('--dawn-left') !== left) ui.power.style.setProperty('--dawn-left', left);
    }
    if (ui['throw-hint']) hidden(ui['throw-hint'], !throwHintOn(run));
  }

  function fill(value) {
    settings = value;
    for (const name of ['music', 'effects', 'camera', 'shake']) {
      const input = form.elements.namedItem(name), output = input.parentElement.querySelector('output');
      const raw = String(value[name]);
      if (input.value !== raw) input.value = raw;
      text(output, name === 'camera' ? `${value[name].toFixed(1)}×` : `${Math.round(value[name] * 100)}%`);
    }
    for (const name of ['picture', 'stats', 'flick']) {
      const choice = form.elements.namedItem(name);
      if (choice.value !== value[name]) choice.value = value[name];
    }
  }
  function updateSettings() {
    const value = Object.fromEntries(new FormData(form));
    value.picture ??= settings.picture;                 // disabled radios (a ?quality link) send nothing: keep the choice
    for (const name of ['music', 'effects', 'camera', 'shake']) value[name] = Number(value[name]);
    if (Object.keys(settings).some(key => settings[key] !== value[key])) fill(changeSettings(value));
  }
  form.addEventListener('input', updateSettings);          // radios send input as well
  form.addEventListener('submit', e => e.preventDefault());

  function move(dir) {
    const focused = document.activeElement;
    if ((dir === 'left' || dir === 'right') && top?.contains(focused) && focused.type === 'range') {
      if (dir === 'left') focused.stepDown(); else focused.stepUp();
      updateSettings();
      return;
    }
    if ((dir === 'left' || dir === 'right') && top?.contains(focused) && focused.type === 'radio') {
      const radios = [...form.elements.namedItem(focused.name)];
      const index = radios.indexOf(focused), offset = dir === 'left' ? -1 : 1;
      const radio = radios[(index + offset + radios.length) % radios.length];
      select(radio, true);
      radio.click();
      return;
    }
    const all = controls();
    if (!all.length) return;
    const current = all.indexOf(document.activeElement), step = dir === 'up' || dir === 'left' ? -1 : 1;
    select(all[current < 0 ? 0 : (current + step + all.length) % all.length], true, true);
  }
  function confirm() {
    const el = controls().find(el => el === document.activeElement) ?? controls()[0];
    if (el?.matches('input[type="range"]')) { move('down'); return; }
    el?.click();
  }
  function trap(e) {
    if (e.code !== 'Tab' || !top?.matches('[role="dialog"], [role="alertdialog"]')) return;
    const all = controls().filter(el => el.type !== 'radio' || el.checked);
    if (!all.length) return;
    const i = all.indexOf(document.activeElement);
    if (i < 0 || e.shiftKey && i === 0 || !e.shiftKey && i === all.length - 1) {
      e.preventDefault();
      select(all[e.shiftKey ? all.length - 1 : 0]);
    }
  }
  document.addEventListener('focusin', e => { if (top?.contains(e.target)) mark(e.target); });
  for (const panel of panels.map(name => ui[name])) panel.addEventListener('pointerover', e => {
    const el = e.target.closest('button');
    if (e.pointerType === 'mouse' && panel === top && el && el !== document.activeElement && !el.closest('[hidden]')) select(el, true);
  });
  const click = (el, event) => el.addEventListener('click', () => { if (guard()) send(event); });
  for (const el of ui.menu.querySelectorAll('[data-choice]')) click(el, { type: 'menu', choice: el.dataset.choice });
  for (const [id, type] of [['confirm-yes', 'confirm-yes'], ['confirm-no', 'confirm-no'], ['again', 'again'],
    ['water-retry', 'retry'], ['loading-retry', 'retry']]) click(ui[id], { type });
  for (const el of [ui.credits, ui.settings, ui.book, ui.map, ui.moves]) click(el.querySelector('.back'), { type: 'back' });
  for (const [id, choice] of [['resume', 'resume'], ['to-moves', 'moves'], ['to-settings', 'settings'], ['skip-intro', 'skip'], ['to-menu', 'main'],
    ['to-map', 'map'], ['to-book', 'book'], ['to-new', 'new']]) {
    click(ui[id], { type: 'pause-menu', choice });
  }
  click(ui['result-menu'], { type: 'menu', choice: 'main' });
  ui.choices.addEventListener('click', e => {
    const card = e.target.closest('[data-index]');
    if (card) pick(Number(card.dataset.index));
  });
  return { show, focus, move, confirm, trap, water, advance, shoreFade, hold, showDevice, hint, soundHint, caption, power, fill,
    get hasMoves() { return hasMoves; },
    get focusIndex() { return Number(ui.choices.querySelector('[data-on]')?.dataset.index ?? 0); } };
}
