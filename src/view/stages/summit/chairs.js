// The caller passes the same seats used by summit/index.js and the camp.
// The inside stool and its neighbour are on one side of the low table.
// A bowl is ahead of its owner, clear of the feet pointing towards the table.
const middle = [
  ['keeper', -.64, 3.47, -.56, 4.66],
  ['hero',    .59, 3.21,  .49, 4.54]
];
const inside = [1.62, 3.98, 1.48, 4.99];
const outside = [2.23, 5.08, 2.04, 5.79];

export function chairs(seats, friends) {
  const guests = seats.map(s => s.name).filter(id => friends[id] === 'helped');
  const pair = guests.includes('pip') && guests.includes('mirel');
  const places = middle.map(row => [...row]);
  function place(id, side, [x, z, bx, bz]) {
    const forward = side < 0 ? .24 : 0;
    places.push([id, x * side, z + forward, bx * side, bz + forward]);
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

// Lean over the near arc in portrait. Fit through the depth of each
// shoulder and lamp, rather than shrinking the back row to fit the front.
export function dinnerCamera(places, aspect) {
  const portrait = aspect < 1, lens = portrait ? 68 : 36;
  const tan = Math.tan(lens * Math.PI / 360), h = tan * aspect;
  const x = (Math.min(-1.15, ...places.map(p => p[1])) + Math.max(1.15, ...places.map(p => p[1]))) / 2;
  const slope = portrait ? .46 : .17, cos = 1 / Math.hypot(1, slope);
  const aim = portrait ? .73 : .68, centre = 4.22;
  let back = 1.26 / tan;
  function fit(px, py, pz, half) {
    const depth = (pz - centre + slope * (py - aim)) * cos;
    const across = (Math.abs(px - x) + half + .09) / (.95 * h);
    const up = (py - aim - slope * (pz - centre)) * cos;
    back = Math.max(back, depth + across, depth + Math.abs(up) / ((up > 0 ? .81 : .63) * tan));
  }
  for (const [, px, pz, bx, bz] of places) {
    fit(px, 1.48, pz, .49);
    fit(bx, .32, bz, .16);
    fit(bx, .65, bz, .16);
  }
  return { x, y: aim + slope * back * cos, z: centre + back * cos, lens, aim, centre };
}
