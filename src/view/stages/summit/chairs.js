// The caller passes the same seats used by summit/index.js and the camp.
// The inside stool and its neighbour are on one side of the low table.
// A bowl is ahead of its owner, clear of the feet pointing towards the table.
const middle = [
  ['keeper', -.615, 3.18, -.49, 4.57],
  ['hero',    .59,  3.15,  .43, 4.57]
];
const inside = [1.73, 3.55, 1.66, 4.88];
const outside = [2.78, 4.24, 2.62, 5.38];

export function chairs(seats, friends) {
  const guests = seats.map(s => s.name).filter(id => friends[id] === 'helped');
  const pair = guests.includes('pip') && guests.includes('mirel');
  const places = middle.map(row => [...row]);
  function place(id, side, [x, z, bx, bz]) {
    places.push([id, x * side, z, bx * side, bz]);
  }
  if (pair) {
    place('pip', 1, inside);
    place('mirel', 1, outside);
    guests.filter(id => id !== 'pip' && id !== 'mirel')
      .forEach((id, i) => place(id, -1, i ? outside : inside));
  } else {
    // Keep the questioner next to Tavi even when Mirel is absent.
    if (guests.includes('pip')) guests.unshift(...guests.splice(guests.indexOf('pip'), 1));
    guests.forEach((id, i) => place(id, i === 1 ? -1 : 1, i === 2 ? outside : inside));
  }
  return places;
}

// The closer bowls need more horizontal room than the actors behind them.
// Fit both edges rather than assuming a symmetric arrangement or a fixed guest count.
export function dinnerCamera(places, aspect) {
  const portrait = aspect < 1, lens = portrait ? 61 : 34;
  const tan = Math.tan(lens * Math.PI / 360), h = tan * aspect;
  let left = -1.25, right = 1.25;
  for (const [, x] of places) {
    left = Math.min(left, x - .55);
    right = Math.max(right, x + .55);
  }
  const x = (left + right) * .5;
  let z = 4.96 + Math.max(1.23 / tan, (1.28 + Math.abs(x)) / (.9 * h));
  for (const [, px, pz, bx, bz] of places) {
    z = Math.max(z, pz + .42 + (Math.abs(px - x) + .59) / (.91 * h),
      bz + (Math.abs(bx - x) + .24) / (.89 * h));
  }
  return { x, y: 1.12 + .205 * (z - 4), z, lens };
}
