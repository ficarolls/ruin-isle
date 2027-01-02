// The caller passes the same seats used by summit/index.js and the camp.
// The inside stool and its neighbour are on one side of the low table.
// A bowl is ahead of its owner, clear of the feet pointing towards the table.
const middle = [
  ['keeper', -.64, 3.47, -.93, 4.68],
  ['hero',    .59, 3.21,  .78, 4.46]
];
const inside = [1.63, 3.9, 1.23, 5.29];
const outside = [2.42, 4.93, 2.23, 5.94];

export function chairs(seats, friends) {
  const guests = seats.map(s => s.name).filter(id => friends[id] === 'helped');
  const pair = guests.includes('pip') && guests.includes('mirel');
  const places = middle.map(row => [...row]);
  function place(id, side, seat) {
    const [x, z, bx, bz] = seat;
    const forward = side < 0 ? .31 : 0;
    // Keep this flame clear of Halden's through the portrait camera sway.
    const bowlX = bx * side - (side < 0 && seat === inside ? .10 : 0);
    places.push([id, x * side, z + forward, bowlX, bz + forward]);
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
  const slope = portrait ? .50 : .22, cos = 1 / Math.hypot(1, slope);
  const aim = portrait ? 1.12 : .70, centre = 4.22;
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

// Look down the gap between the two near lamps. Hold the axis of the
// group shot. The wider three-shot has Pip in the right foreground.
export function replyCamera(pip, aspect) {
  const narrow = aspect < 1;
  const width = pip ? 3.13 : 2.25, centre = 3.6;
  const x = pip ? .50 : -.025;
  const lens = narrow ? 67 : 31;
  const distance = Math.max(2.45, width / (2 * Math.tan(lens * Math.PI / 360) * aspect),
    (narrow ? 1.55 : 1.69) / (2 * Math.tan(lens * Math.PI / 360)));
  const aim = narrow ? 1.015 : .89;
  return { x, y: aim + distance * .205, z: centre + distance, lens, aim, centre };
}
