import assert from 'node:assert/strict';
import test from 'node:test';

// In a taking's film the thumbs are hidden: a fresh tap on the picture is one press (the film's skip from the second
// taking on), not a stick or a turn. Out of a film the same tap starts the stick as ever.
test('a tap on the picture during a taking\'s film is one press; out of a film it starts the stick', async t => {
  const original = Object.getOwnPropertyDescriptors(globalThis);
  const target = () => {
    const el = new EventTarget();
    Object.assign(el, { style: {}, dataset: {}, hidden: true, setPointerCapture() {} });
    return el;
  };
  const surface = target(), stick = target(), win = target();
  stick.firstElementChild = target();
  for (const [key, value] of Object.entries({ window: win, document: { hidden: false, hasFocus: () => true },
    navigator: { getGamepads: () => [] }, innerWidth: 400, matchMedia: () => ({ matches: false }) })) {
    Object.defineProperty(globalThis, key, { configurable: true, value });
    t.after(() => original[key] ? Object.defineProperty(globalThis, key, original[key]) : delete globalThis[key]);
  }
  const { createInput } = await import('../src/input.js?film-tap');
  const input = createInput({ surface, stick, strikeButton: target(), dashButton: target(), jumpButton: target(), powerButton: target() });
  input.arm(true);
  const tap = (id, x) => {
    const down = Object.assign(new Event('pointerdown'), { pointerType: 'touch', pointerId: id, clientX: x, clientY: 300, button: 0, preventDefault() {} });
    surface.dispatchEvent(down);
    surface.dispatchEvent(Object.assign(new Event('pointerup'), { pointerType: 'touch', pointerId: id }));
  };
  input.film = true;
  tap(1, 100);
  assert.equal(input.presses().strike, true, 'a tap in the film is a press');
  assert.equal(stick.hidden, true, 'no stick in the film');
  tap(2, 300);
  assert.equal(input.presses().strike, true, 'a tap on the right half too');
  input.film = false;
  const down = Object.assign(new Event('pointerdown'), { pointerType: 'touch', pointerId: 3, clientX: 100, clientY: 300, button: 0, preventDefault() {} });
  surface.dispatchEvent(down);
  assert.equal(input.presses().strike, false, 'out of a film a tap on the left is the stick');
  assert.equal(stick.hidden, false, 'the stick shows');
});
