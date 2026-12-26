import assert from 'node:assert/strict';
import test from 'node:test';

test('the pad goes round the weapons by the left shoulder: LB the next, LT the one before; keys 1 2 3 pick', async t => {
  const original = Object.getOwnPropertyDescriptors(globalThis);
  const target = () => {
    const el = new EventTarget();
    Object.assign(el, { style: {}, dataset: {}, setPointerCapture() {} });
    return el;
  };
  const surface = target(), stick = target(), win = target();
  stick.firstElementChild = target();
  const pad = { index: 0, connected: true, axes: [0, 0, 0, 0], buttons: Array.from({ length: 16 }, () => ({ pressed: false })) };
  for (const [key, value] of Object.entries({ window: win, document: { hidden: false, hasFocus: () => true },
    navigator: { getGamepads: () => [pad] }, innerWidth: 400, matchMedia: () => ({ matches: false }) })) {
    Object.defineProperty(globalThis, key, { configurable: true, value });
    t.after(() => original[key] ? Object.defineProperty(globalThis, key, original[key]) : delete globalThis[key]);
  }
  const { createInput } = await import('../src/input.js');
  const input = createInput({ surface, stick, strikeButton: target(), dashButton: target(), jumpButton: target(), powerButton: target() });
  input.arm(true);
  const press = i => { pad.buttons[i].pressed = true; input.poll(0); pad.buttons[i].pressed = false; input.poll(0); };
  press(4);
  assert.equal(input.device, 'pad');
  assert.equal(input.presses().weapon, 'next');
  press(6);
  assert.equal(input.presses().weapon, 'prev');
  assert.equal(input.presses().weapon, undefined, 'a press is spent once');
  win.dispatchEvent(Object.assign(new Event('keydown'), { code: 'Digit3' }));
  assert.equal(input.presses().weapon, 'hammer');
  // The wheel turns the weapons only where the player picks them, and never with Ctrl (the page's zoom).
  const wheel = (ctrlKey = false) => { const e = Object.assign(new Event('wheel', { cancelable: true }), { deltaY: 100, ctrlKey }); surface.dispatchEvent(e); return e.defaultPrevented; };
  assert.equal(wheel(), false, 'no place picks the weapon yet: the wheel is the page\'s');
  assert.equal(input.presses().weapon, undefined);
  input.weapons(true);
  assert.equal(wheel(true), false, 'Ctrl and the wheel zoom the page');
  assert.equal(input.presses().weapon, undefined);
  assert.equal(wheel(), true);
  assert.equal(input.presses().weapon, 'next');
  input.arm(false);
  press(4);
  assert.equal(input.presses().weapon, undefined, 'no weapon press in a menu');
});
