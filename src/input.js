// Keyboard, mouse, gamepad and touch give a direction, fresh presses, a camera turn and menu steps.
import { clock } from './clock.js';

const menuKeys = {
  KeyW: 'up', ArrowUp: 'up', KeyS: 'down', ArrowDown: 'down', KeyA: 'left', ArrowLeft: 'left', KeyD: 'right', ArrowRight: 'right',
  Space: 'confirm', Enter: 'confirm', Escape: 'pause', KeyP: 'pause', Digit1: 'one', Digit2: 'two', Digit3: 'three', KeyM: 'moves'
};
const strikeKeys = new Set(['KeyJ']), powerKeys = new Set(['KeyF']), runKeys = new Set(['ShiftLeft', 'ShiftRight']), turnKeys = new Set(['KeyQ', 'KeyE']);
const MOUSE = .0023, DRAG = .0052;

export function createInput({ surface, stick, strikeButton, dashButton, jumpButton, skipButton,
  powerButton = globalThis.document?.getElementById?.('power') }) {
  const held = new Set(), knob = stick.firstElementChild;
  let device = matchMedia('(pointer: coarse)').matches ? 'touch' : 'keys';
  let menu = () => {}, lost = () => {};
  let holdEnabled = false, holdSource = null, holdStarted = 0, holdDone = false, enterHold = false, onHold = () => {};
  let strike = false, dash = false, jump = false, power = false, turnX = 0, turnY = 0, armed = false, film = false;
  // A weapon taken into the hand (keeper-weapons): 'sword', 'spear', 'hammer', 'next' or 'prev'; the sim decides.
  let weaponPress = null, wheelAt = -Infinity, picking = false;
  const DIGIT_WEAPON = { Digit1: 'sword', Digit2: 'spear', Digit3: 'hammer' };
  const pickWeapon = name => { if (armed) weaponPress = name; };
  // The strike button still down (the Keeper's holds): the mouse button, the pad's X, the strike thumb; keys are in `held`.
  let mouseStrike = false, padStrike = false, thumbStrike = false;       // armed: presses count for the game
  let previousDash = false, padRun = false, padMoved = false, touchRun = false, padJump = false, padPower = false;
  // The fingers on the jump and power thumbs: one lifted finger does not let go of a thumb another still holds.
  const thumbs = { jump: new Set(), power: new Set() };
  let moveId = null, baseX = 0, baseY = 0, tx = 0, tz = 0;
  let lookId = null, lookX = 0, lookY = 0, dragged = 0, press = null;
  let pad = { x: 0, z: 0, cx: 0, cy: 0 }, padIndex = null, padWas = null, padAxes = [], padDirection = '', padRepeat = 0;
  const locked = () => document.pointerLockElement === surface;
  const fresh = name => {
    if (!armed) return;
    if (name === 'strike') strike = true;
    else if (name === 'dash') dash = true;
    else if (name === 'power') power = true;
    else jump = true;
  };
  const clearPadRun = () => { padRun = padMoved = false; };
  const useDevice = next => {
    if (next !== 'pad') clearPadRun();
    if (device === 'touch' && next !== 'touch') dropMove();
    device = next;
  };

  function startHold(source) {
    if (!holdEnabled || holdSource !== null) return false;
    holdSource = source;
    holdStarted = clock.now();
    holdDone = false;
    onHold('start');
    return true;
  }

  function finishHold() {
    if (holdSource === null || holdDone) return;
    // Keep the source until release so the same press cannot finish again.
    holdDone = true;
    onHold('done');
  }

  function endHold(source = holdSource) {
    if (holdSource === null || holdSource !== source) return;
    holdSource = null;
    if (!holdDone) onHold('cancel');
  }

  function checkHold() {
    if (holdSource !== null && clock.now() - holdStarted >= 1000) finishHold();
  }

  window.addEventListener('keydown', e => {
    if (e.altKey || e.ctrlKey || e.metaKey) return;
    if (e.target.matches?.('#pause, #skip') && ['Space', 'Enter', 'NumpadEnter'].includes(e.code)) return;
    const known = menuKeys[e.code] || strikeKeys.has(e.code) || powerKeys.has(e.code) || runKeys.has(e.code) || e.code === 'KeyK' || turnKeys.has(e.code);
    if (!known) return;
    e.preventDefault();
    useDevice('keys');
    if (e.repeat || held.has(e.code)) return;
    held.add(e.code);
    if (e.code === 'Enter') {
      // A key that cannot start a hold (another one runs) is not swallowed.
      enterHold = holdEnabled && startHold('enter');
      if (enterHold) return;
    }
    if (strikeKeys.has(e.code)) fresh('strike');
    if (e.code === 'KeyK') fresh('dash');
    if (powerKeys.has(e.code)) fresh('power');
    if (e.code === 'Space') fresh('jump');
    // 1 2 3 pick a card while cards are offered (the menu) and a weapon in play (armed): never both at once.
    if (DIGIT_WEAPON[e.code]) pickWeapon(DIGIT_WEAPON[e.code]);
    if (menuKeys[e.code]) menu(menuKeys[e.code], e);
  });
  window.addEventListener('keyup', e => {
    held.delete(e.code);
    if (e.code === 'Enter' && enterHold) {
      e.preventDefault();
      enterHold = false;
      endHold('enter');
    }
  });
  window.addEventListener('pointerdown', e => { useDevice(e.pointerType === 'mouse' ? 'keys' : 'touch'); }, true);

  // The wheel goes round the weapons he owns, one step a notch (a fast spin is not three switches at once).
  // Only where the player picks the weapon (`weapons(true)`), and never with Ctrl held: that wheel is the page's zoom.
  surface.addEventListener('wheel', e => {
    if (!armed || !picking || e.ctrlKey || !e.deltaY) return;
    e.preventDefault();
    const now = clock.now();
    if (now - wheelAt < 140) return;
    wheelAt = now;
    useDevice('keys');
    pickWeapon(e.deltaY > 0 ? 'next' : 'prev');
  }, { passive: false });

  // ---- mouse: locked it turns freely and a press strikes at once; unlocked a drag turns and only a still click strikes
  surface.addEventListener('pointerdown', e => {
    if (e.pointerType === 'mouse' && e.button === 0 && !locked()) surface.setPointerCapture(e.pointerId);
  });
  surface.addEventListener('mousedown', e => {
    if (e.button === 0) {
      useDevice('keys');
      if (locked()) { fresh('strike'); mouseStrike = true; }
      else press = { x: e.clientX, y: e.clientY, far: false, at: clock.now(), struck: false };
    } else if (e.button === 2) { useDevice('keys'); fresh('dash'); }
  });
  surface.addEventListener('pointermove', e => {
    if (e.pointerType !== 'mouse') return;
    if (locked()) { turnX += e.movementX * MOUSE; turnY += e.movementY * MOUSE; return; }
    if (!press || !(e.buttons & 1)) return;
    const dx = e.clientX - press.x, dy = e.clientY - press.y;
    if (!press.far && Math.hypot(dx, dy) < 6) return;
    press.far = true;
    turnX += dx * DRAG; turnY += dy * DRAG;
    press.x = e.clientX; press.y = e.clientY;
  });
  surface.addEventListener('mouseup', e => {
    if (e.button !== 0 || !press) return;
    if (!press.far && !press.struck) fresh('strike');
    press = null;
  });
  window.addEventListener('mouseup', e => { if (e.button === 0) { press = null; mouseStrike = false; } });
  surface.addEventListener('pointercancel', () => { press = null; mouseStrike = false; });
  surface.addEventListener('contextmenu', e => e.preventDefault());

  // ---- touch: a stick where the left thumb lands, the rest of the picture turns the camera
  const radius = 46, runOn = 62, runOff = 53, follow = 74;
  function setTouchRun(on) {
    touchRun = on;
    if (on) stick.dataset.run = '';
    else delete stick.dataset.run;
  }
  function moveStick(x, y) {
    let dx = x - baseX, dy = y - baseY;
    const length = Math.hypot(dx, dy);
    setTouchRun(length >= (touchRun ? runOff : runOn));
    if (length > follow) {
      baseX = x - dx * follow / length; baseY = y - dy * follow / length;
    }
    if (length > radius) { dx *= radius / length; dy *= radius / length; }
    tx = dx / radius; tz = dy / radius;
    stick.style.transform = `translate(${baseX}px, ${baseY}px)`;
    knob.style.transform = `translate(${dx}px, ${dy}px)`;
  }
  surface.addEventListener('pointerdown', e => {
    if (e.pointerType === 'mouse') return;
    e.preventDefault();                      // A finger must not also send compatibility mouse presses.
    if (!armed) return;
    // In a taking's film the thumbs are hidden and nothing is steered: a fresh tap on the picture is one press (the
    // film's skip, from the second taking on).
    if (film) { fresh('strike'); return; }
    if (moveId === null && e.clientX < innerWidth * .45) {
      moveId = e.pointerId;
      baseX = e.clientX; baseY = e.clientY;
      moveStick(baseX, baseY);
      stick.hidden = false;
    } else if (lookId === null) { lookId = e.pointerId; lookX = e.clientX; lookY = e.clientY; } else return;
    surface.setPointerCapture(e.pointerId);
  });
  surface.addEventListener('pointermove', e => {
    if (e.pointerId === moveId) moveStick(e.clientX, e.clientY);
    else if (e.pointerId === lookId) {
      turnX += (e.clientX - lookX) * DRAG * 1.15; turnY += (e.clientY - lookY) * DRAG * .9;
      lookX = e.clientX; lookY = e.clientY;
    }
  });
  const dropMove = () => { moveId = null; tx = tz = 0; stick.hidden = true; setTouchRun(false); };
  for (const name of ['pointerup', 'pointercancel', 'lostpointercapture']) surface.addEventListener(name, e => {
    if (e.pointerId === moveId) dropMove();
    if (e.pointerId === lookId) lookId = null;
  });
  for (const [button, name] of [[strikeButton, 'strike'], [dashButton, 'dash'], [jumpButton, 'jump'], [powerButton, 'power']]) {
    if (!button) continue;
    button.addEventListener('pointerdown', e => {
      e.preventDefault();
      if (e.button !== 0) return;
      fresh(name);
      button.dataset.down = '';
      thumbs[name]?.add(e.pointerId);
      if (name === 'strike') thumbStrike = true;
    });
    for (const end of ['pointerup', 'pointercancel', 'pointerleave', 'lostpointercapture']) button.addEventListener(end, e => {
      thumbs[name]?.delete(e.pointerId);
      if (!thumbs[name]?.size) delete button.dataset.down;
      if (name === 'strike') thumbStrike = false;
    });
    button.addEventListener('click', e => { if (e.detail === 0) fresh(name); });     // keyboard and switch control
  }

  skipButton?.addEventListener('pointerdown', e => {
    if (!holdEnabled || e.button !== 0) return;
    e.preventDefault();
    startHold(e.pointerId);
  });
  for (const end of ['pointerup', 'pointercancel', 'pointerleave']) skipButton?.addEventListener(end, e => endHold(e.pointerId));
  skipButton?.addEventListener('click', e => {
    if (e.detail === 0 && startHold('click')) { finishHold(); endHold('click'); }
  });

  function clear(keepRun = false) {
    for (const key of held) if (keepRun !== true || !runKeys.has(key)) held.delete(key);
    spend();
    clearPadRun();
    turnX = turnY = 0;
    press = null;
    mouseStrike = padStrike = thumbStrike = false;
    lookId = null;
    dropMove();
    pad = { x: 0, z: 0, cx: 0, cy: 0 };
    padJump = padPower = false;
    thumbs.jump.clear();
    thumbs.power.clear();
    for (const button of [jumpButton, powerButton]) if (button) delete button.dataset.down;
    endHold();
  }
  const padLost = e => { if (e.gamepad.index === padIndex) { padIndex = padWas = null; clear(); lost(); } };
  window.addEventListener('gamepaddisconnected', padLost);
  window.addEventListener('blur', () => clear());

  function spend() { strike = dash = jump = power = false; weaponPress = null; }
  const strikeDown = () => [...strikeKeys].some(code => held.has(code)) || mouseStrike || padStrike || thumbStrike;

  function poll(dt) {
    // Unlocked, a still mouse button kept down past a short moment is a press held, not a drag: it strikes and holds.
    if (press && !press.far && !press.struck && clock.now() - press.at >= 130) { press.struck = true; mouseStrike = true; fresh('strike'); }
    if (held.has('KeyQ')) turnX -= dt * 2.3;
    if (held.has('KeyE')) turnX += dt * 2.3;
    // A held key or finger finishes even without focus; the pad is read first below, so its release counts.
    if (document.hidden || !document.hasFocus()) { checkHold(); return; }
    const pads = [...navigator.getGamepads?.() ?? []].filter(p => p?.connected);
    const busy = p => p.buttons.some(b => b.pressed) || p.axes.slice(0, 4).some(a => Math.abs(a) > .3);
    const now = pads.find(busy) ?? pads.find(p => p.index === padIndex) ?? pads[0];
    if (!now) { padStrike = false; endHold('pad'); clearPadRun(); padJump = padPower = false; padIndex = padWas = null; padAxes = []; pad = { x: 0, z: 0, cx: 0, cy: 0 }; checkHold(); return; }
    // A pad that appears counts the press that revealed it; a switch between pads only takes the new one's state.
    let settle = false;
    if (now.index !== padIndex) { endHold('pad'); clearPadRun(); padWas = padIndex === null ? {} : null; settle = padIndex !== null; padIndex = now.index; padAxes = []; padDirection = ''; padRepeat = 0; }
    const axis = (a, b) => {
      const x = now.axes[a] || 0, y = now.axes[b] || 0, l = Math.hypot(x, y), gain = l > .18 ? Math.min(1, (l - .18) / .78) / l : 0;
      return [x * gain, y * gain];
    };
    const is = i => !!now.buttons[i]?.pressed, b = { a: is(0), b: is(1), x: is(2), y: is(3), lb: is(4), rb: is(5), lt: is(6), start: is(9), l3: is(10), up: is(12), down: is(13), left: is(14), right: is(15) };
    const was = padWas ?? b, hit = k => b[k] && !was[k];
    [pad.x, pad.z] = axis(0, 1);
    [pad.cx, pad.cy] = axis(2, 3);
    // A stick that rests off its centre must not take the game away from the keyboard: only a change counts.
    const axes = now.axes.slice(0, 4);
    if (now.buttons.some(b => b.pressed) || busy(now) && axes.some((a, i) => Math.abs(a - (padAxes[i] ?? a)) > .02)) useDevice('pad');
    padAxes = axes;
    if (b.y && !padWas?.y) startHold('pad');
    if (!b.y) endHold('pad');
    padJump = b.a; padPower = b.rb;
    padStrike = b.x;
    if (device !== 'pad') { padWas = b; checkHold(); return; }
    // Squared turn: small corrections stay small.
    turnX += pad.cx * Math.abs(pad.cx) * dt * 3.3;
    turnY += pad.cy * Math.abs(pad.cy) * dt * 2.1;
    if (hit('x')) fresh('strike');
    if (hit('a')) fresh('jump');
    if (hit('b')) fresh('dash');
    if (hit('rb')) fresh('power');
    // The weapons round by the left shoulder: LB the next, LT the one before (keeper-weapons).
    if (hit('lb')) pickWeapon('next');
    if (hit('lt')) pickWeapon('prev');
    if (armed && hit('l3')) { padRun = true; padMoved = false; }
    if (padRun) {
      if (pad.x || pad.z) padMoved = true;
      else if (padMoved) clearPadRun();
    }
    if (hit('start')) menu('pause');
    else if (hit('a')) menu('confirm');
    else if (hit('y')) menu('moves');
    const nx = b.right - b.left || pad.x, nz = b.down - b.up || pad.z;
    const direction = Math.abs(nx) > Math.abs(nz) ? (nx > .5 ? 'right' : nx < -.5 ? 'left' : '') : nz > .5 ? 'down' : nz < -.5 ? 'up' : '';
    const time = clock.now();
    if (direction && padWas && !settle && (direction !== padDirection || time > padRepeat)) {
      padRepeat = time + (direction !== padDirection ? 340 : 150);
      menu(direction);
    }
    padDirection = direction;
    padWas = b;
    checkHold();
  }

  return {
    get device() { return device; },
    get locked() { return locked(); },
    poll, clear, spend,
    onMenu(callback) { menu = callback; },
    onLost(callback) { lost = callback; },
    holdable(on) { holdEnabled = on; if (!on) endHold(); },
    /** A taking's film is on screen (main.js): a tap on the picture is a press, not a stick or a turn. */
    set film(on) { film = on; },
    hold() {
      if (holdSource === null) return { on: false, part: 0 };
      return { on: true, part: holdDone ? 1 : Math.min(1, (clock.now() - holdStarted) / 1000) };
    },
    onHold(callback) { onHold = callback; },
    /** Off in menus. Turning it on forgets old presses, but held movement and run keys still count. */
    /** Whether the place lets the player pick the weapon (the wheel turns them only then). */
    weapons(on) { picking = Boolean(on); },
    arm(on) { armed = on; press = null; spend(); if (!on) clearPadRun(); turnX = turnY = 0; if (!on) dropMove(); },
    lock() {
      if (device !== 'keys' || locked() || !surface.requestPointerLock) return;
      try { surface.requestPointerLock()?.catch?.(() => {}); } catch { /* drag and Q, E still turn */ }
    },
    unlock() { if (locked()) document.exitPointerLock(); },
    /** Direction on the screen: x right, z down. */
    move() {
      if (device === 'touch') return { x: tx, z: tz };
      if (device === 'pad') return { x: pad.x, z: pad.z };
      const on = (...codes) => codes.some(c => held.has(c)) ? 1 : 0;
      return { x: on('KeyD', 'ArrowRight') - on('KeyA', 'ArrowLeft'), z: on('KeyS', 'ArrowDown') - on('KeyW', 'ArrowUp') };
    },
    run() {
      return armed && (device === 'keys' ? [...runKeys].some(code => held.has(code))
        : device === 'pad' ? padRun : moveId !== null && touchRun);
    },
    /** Jump and power kept down, as the glide and a charged power need them; off in menus. */
    holds() {
      if (!armed) return { jumpHeld: false, powerHeld: false };
      if (device === 'pad') return { jumpHeld: padJump, powerHeld: padPower };
      if (device === 'touch') return { jumpHeld: thumbs.jump.size > 0, powerHeld: thumbs.power.size > 0 };
      return { jumpHeld: held.has('Space'), powerHeld: [...powerKeys].some(code => held.has(code)) };
    },
    presses(simDash = previousDash) {
      // Give the sim a release step between successive roll presses.
      const p = { strike, dash: dash && !simDash, jump, power, ...weaponPress ? { weapon: weaponPress } : {} };
      strike = jump = power = false;
      weaponPress = null;
      if (p.dash) dash = false;
      previousDash = p.dash;
      return p;
    },
    /** The strike button is still down: a held press is the Keeper's hold. Off in menus. */
    holding() { return armed && strikeDown(); },
    /** A press waits for the next step: a pad's X or B counts as the first input too. */
    get pending() { return strike || dash || jump || power || Boolean(weaponPress); },
    /** A weapon icon touched on the screen (src/app/weapons.js). */
    weapon(name) { pickWeapon(name); },
    turn() { const t = { x: turnX, y: turnY }; turnX = turnY = 0; return t; }
  };
}
