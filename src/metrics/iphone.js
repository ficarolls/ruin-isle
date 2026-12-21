// An iPhone does not say which one it is. The width of its window, its system and what its graphics chip can do leave a few models.
// name, chip, memory in GB, width and height in points, pixels in a point. docs/metrics.md says where a new model goes.
const PHONES = [
  ['6s', 'A9', 2, 375, 667, 2], ['7', 'A10', 2, 375, 667, 2], ['8', 'A11', 2, 375, 667, 2],
  ['6s Plus', 'A9', 2, 414, 736, 3], ['7 Plus', 'A10', 3, 414, 736, 3], ['8 Plus', 'A11', 3, 414, 736, 3],
  ['X', 'A11', 3, 375, 812, 3], ['XR', 'A12', 3, 414, 896, 2], ['XS', 'A12', 4, 375, 812, 3], ['XS Max', 'A12', 4, 414, 896, 3],
  ['11', 'A13', 4, 414, 896, 2], ['11 Pro', 'A13', 4, 375, 812, 3], ['11 Pro Max', 'A13', 4, 414, 896, 3], ['SE 2', 'A13', 3, 375, 667, 2],
  ['12 mini', 'A14', 4, 375, 812, 3], ['12', 'A14', 4, 390, 844, 3], ['12 Pro', 'A14', 6, 390, 844, 3], ['12 Pro Max', 'A14', 6, 428, 926, 3],
  ['13 mini', 'A15', 4, 375, 812, 3], ['13', 'A15', 4, 390, 844, 3], ['13 Pro', 'A15', 6, 390, 844, 3], ['13 Pro Max', 'A15', 6, 428, 926, 3],
  ['SE 3', 'A15', 4, 375, 667, 2], ['14', 'A15', 6, 390, 844, 3], ['14 Plus', 'A15', 6, 428, 926, 3],
  ['14 Pro', 'A16', 6, 393, 852, 3], ['14 Pro Max', 'A16', 6, 430, 932, 3], ['15', 'A16', 6, 393, 852, 3], ['15 Plus', 'A16', 6, 430, 932, 3],
  ['15 Pro', 'A17 Pro', 8, 393, 852, 3], ['15 Pro Max', 'A17 Pro', 8, 430, 932, 3],
  ['16', 'A18', 8, 393, 852, 3], ['16 Plus', 'A18', 8, 430, 932, 3], ['16e', 'A18', 8, 390, 844, 3],
  ['16 Pro', 'A18 Pro', 8, 402, 874, 3], ['16 Pro Max', 'A18 Pro', 8, 440, 956, 3],
  ['17', 'A19', 8, 402, 874, 3], ['17e', 'A19', 8, 390, 844, 3], ['Air', 'A19 Pro', 12, 420, 912, 3],
  ['17 Pro', 'A19 Pro', 12, 402, 874, 3], ['17 Pro Max', 'A19 Pro', 12, 440, 956, 3],
  ['18 Pro', 'A20 Pro', 12, 402, 874, 3], ['18 Pro Max', 'A20 Pro', 12, 440, 956, 3],
  ['Duo', 'A20 Pro', 12, 382, 594, 3], ['Duo', 'A20 Pro', 12, 669, 951, 3]          // folded and open
];
const MOST = 5;                                            // a longer list says nothing
// Safari may round the screen up to one of these, to hide the model: 414 x 896 is also what a 430 wide phone says.
const ROUNDED = [320, 375, 390, 414];

/** Display Zoom, "Larger Text": the phone takes the size of a smaller one. */
const zoomed = (w, h) => h < 700 ? [320, 568] : h === 736 ? [375, 667] : w >= 414 ? [375, 812] : [320, 693];
const generation = chip => Number(/\d+/.exec(chip)[0]);
/** The oldest chip the system still runs on. */
const oldest = ios => ios >= 26 ? 13 : ios >= 17 ? 12 : ios >= 16 ? 11 : 9;
function list(phones, i) {
  const values = [...new Set(phones.map(phone => phone[i]))];
  return values.length > MOST ? null : values.join(' / ');
}

/**
 * What an iPhone may be, for the numbers: `iPhone 14 Pro Max / 15 Plus`, its chip and memory. `width` is the window's in points, on either side;
 * `bc` says whether WebGL has the desktop's texture formats, which came to iPhones with the A17 Pro; undefined: not known.
 */
export function iphoneOf({ width, screenWidth, ratio, ios = 0, bc }) {
  const runs = PHONES.filter(([, chip, , , , pixels]) => pixels === ratio && generation(chip) >= oldest(ios) && (bc === undefined || bc === generation(chip) >= 17));
  const wide = points => runs.filter(([name, , , w, h]) => w === points || h === points || name !== 'Duo' && zoomed(w, h).includes(points));
  let found = wide(width);
  if (!found.length && !ROUNDED.includes(screenWidth)) found = wide(screenWidth);       // the page itself is zoomed
  if (!found.length) return { model: 'iPhone' };
  const names = list(found, 0), chip = list(found, 1), memory = list(found, 2);
  return { model: names ? `iPhone ${names}` : 'iPhone', ...(chip && { chip }), ...(memory && { memory_by_model: memory }) };
}
