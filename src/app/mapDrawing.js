// The map as Tavi drew it (task 3.2): one hand-drawn island in two layers of the same drawing, pencil and watercolour
// (public/journal/map-pencil.webp, map-colour.webp). What he has seen is a mask painted with soft blobs whose edge
// runs through the paper's grain like wet paint: first the pencil comes, then the colour. Each part gives three points
// of its ground and where they lie on the drawing; a part without them (the yard of the lab) shows the plain diagram.
import { LEVELS, isIsle } from '../levels/index.js';
import { CELL, REACH, SIDE, seenAt, shownMarks } from './map.js';
import { drawDiagram, gold } from './journal.js';

/**
 * Where each part lies on the drawing: three points of its ground `world: [[x, z] x3]` and the same three on the
 * drawing `draw: [[u, v] x3]` (0..1 across and down), `label` where its name goes, `bowl` where its fire bowl is.
 * A place lane gives its part's points when its ground is built; small differences are fine: it is a boy's map.
 */
export const DRAWING = {
  meadow: { label: [.47, .9], bowl: [.81, .74] },
  hearth: { world: [[-24, -180], [24, -180], [0, -156]], draw: [[.43, .52], [.55, .52], [.49, .6]], label: [.6, .46], bowl: [.49, .51] },
  forest: { label: [.17, .5] },
  cave: { label: [.86, .52] },
  shore: { label: [.47, .27] },
  summit: { label: [.64, .16] }
};
const NAMES = { meadow: 'Meadow', hearth: 'Hearth', forest: 'Forest', cave: 'Cave', shore: 'Shore', summit: 'Temple' };

/** The affine map of a part from its ground to the drawing, or null without points. */
export function placeOf(part, level = LEVELS.isle) {
  const spec = { ...DRAWING[part], ...level.mapPoints?.(part) };
  if (!spec?.world || !spec.draw) return null;
  const [[x1, z1], [x2, z2], [x3, z3]] = spec.world, [[u1, v1], [u2, v2], [u3, v3]] = spec.draw;
  const det = (x2 - x1) * (z3 - z1) - (x3 - x1) * (z2 - z1);
  if (!det) return null;
  // u = a x + b z + c, v = d x + e z + f, through the three points.
  const solve = (w1, w2, w3) => {
    const a = ((w2 - w1) * (z3 - z1) - (w3 - w1) * (z2 - z1)) / det;
    const b = ((x2 - x1) * (w3 - w1) - (x3 - x1) * (w2 - w1)) / det;
    return [a, b, w1 - a * x1 - b * z1];
  };
  const [a, b, c] = solve(u1, u2, u3), [d, e, f] = solve(v1, v2, v3);
  return { to: (x, z) => [a * x + b * z + c, d * x + e * z + f], scale: Math.hypot(a, d), spec };
}

const images = {};
let drawing = 0;
function image(name) {
  return images[name] ??= new Promise((resolve, reject) => {
    const img = new Image();
    img.decoding = 'async';
    img.onload = () => resolve(img);
    img.onerror = reject;
    img.src = `./journal/${name}.webp`;
  });
}

/** Fine grain, the same every time: what makes the edge of the wash run like wet paint. */
let grain = null;
function grainOf(w, h) {
  if (grain?.w === w && grain.h === h) return grain.data;
  const data = new Float32Array(w * h);
  for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) {
    const n = Math.sin(i * 12.9898 + j * 78.233) * 43758.5453, fine = n - Math.floor(n);
    const m = Math.sin(Math.floor(i / 6) * 3.1 + Math.floor(j / 6) * 7.7) * 951.13, coarse = m - Math.floor(m);
    data[j * w + i] = fine * .55 + coarse * .45;
  }
  grain = { w, h, data };
  return data;
}

const smooth = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };

/** Opens the map: the drawing where it has the part, else the plain diagram. Gives a promise when it is drawn. */
export async function openMap(ui, map, run, marks = []) {
  const level = run && isIsle(run.level) ? LEVELS[run.level] : LEVELS.isle, ticket = ++drawing;
  if (run && isIsle(run.level) && !placeOf(run.part, level)) return drawDiagram(ui, map, run, marks);
  let colour, pencil;
  try { [colour, pencil] = await Promise.all([image('map-colour'), image('map-pencil')]); } catch { return ticket === drawing && !ui.map.hidden ? drawDiagram(ui, map, run, marks) : undefined; }
  // Closed while the pictures came, or opened again since: this drawing is not wanted any more.
  if (ticket !== drawing || ui.map.hidden) return;
  const canvas = ui['map-art'], box = canvas.parentElement, dpr = Math.min(2, devicePixelRatio || 1);
  const style = getComputedStyle(box), sheet = { width: box.clientWidth - parseFloat(style.paddingLeft) - parseFloat(style.paddingRight),
    height: box.clientHeight - parseFloat(style.paddingTop) - parseFloat(style.paddingBottom) };
  if (sheet.width < 10 || sheet.height < 10) return;
  const ratio = colour.width / colour.height;
  // An upright phone: the map fills the height and is moved with a thumb, opening on Tavi's mark.
  const upright = sheet.height > sheet.width;
  let w = sheet.width, h = w / ratio;
  if (upright || h > sheet.height) { h = sheet.height; w = h * ratio; }
  box.classList.toggle('pan', upright);
  canvas.style.width = `${w}px`;
  canvas.style.height = `${h}px`;
  const W = canvas.width = Math.round(w * dpr), H = canvas.height = Math.round(h * dpr);
  const ctx = canvas.getContext('2d');

  // The mask of what was seen, at a quarter of the picture: a soft blob for each cell seen, in the drawing's place.
  const mw = Math.ceil(W / 4), mh = Math.ceil(H / 4);
  const blobs = document.createElement('canvas');
  blobs.width = mw; blobs.height = mh;
  const b = blobs.getContext('2d');
  const shares = {};
  for (let j = 0; j < SIDE; j++) for (let i = 0; i < SIDE; i++) {
    const x = -REACH + (i + .5) * CELL, z = -REACH + (j + .5) * CELL;
    if (level.hole(x, z)) continue;
    const part = level.partAt(x, z), place = placeOf(part, level);
    if (!place) continue;
    const s = shares[part] ??= { seen: 0, all: 0 };
    s.all++;
    if (!seenAt(map, x, z)) continue;
    s.seen++;
    const [u, v] = place.to(x, z), r = Math.max(3, CELL * place.scale * mw * 1.8);
    const g = b.createRadialGradient(u * mw, v * mh, 0, u * mw, v * mh, r);
    g.addColorStop(0, '#fff'); g.addColorStop(.55, '#ffffffb0'); g.addColorStop(1, '#fff0');
    b.fillStyle = g;
    b.beginPath(); b.arc(u * mw, v * mh, r, 0, Math.PI * 2); b.fill();
  }
  // Through the grain: the pencil comes where the mask is faint, the colour only where it is strong.
  const m = b.getImageData(0, 0, mw, mh), noise = grainOf(mw, mh);
  const pm = b.createImageData(mw, mh), cm = b.createImageData(mw, mh);
  for (let k = 0; k < mw * mh; k++) {
    const a = m.data[k * 4 + 3] / 255, n = noise[k] - .5;
    pm.data[k * 4 + 3] = smooth(.02, .2, a + n * .22) * 255;
    cm.data[k * 4 + 3] = smooth(.5, .78, a + n * .3) * 255;
  }
  const layer = (img, mask) => {
    const c = document.createElement('canvas');
    c.width = W; c.height = H;
    const x = c.getContext('2d');
    const mc = document.createElement('canvas');
    mc.width = mw; mc.height = mh;
    mc.getContext('2d').putImageData(mask, 0, 0);
    x.drawImage(img, 0, 0, W, H);
    x.globalCompositeOperation = 'destination-in';
    x.imageSmoothingEnabled = true;
    x.drawImage(mc, 0, 0, W, H);
    return c;
  };
  // Both layers carry the journal's paper: the colour, with its own ink, covers the pencil where it has come.
  ctx.clearRect(0, 0, W, H);
  ctx.drawImage(layer(pencil, pm), 0, 0);
  ctx.drawImage(layer(colour, cm), 0, 0);

  // Each part's name once a third of it is drawn in, in Tavi's hand; gold leaf on a lit bowl.
  ctx.fillStyle = 'rgba(58, 40, 28, .92)';
  ctx.textAlign = 'center';
  ctx.font = `600 ${Math.round(Math.max(18, W / 48))}px Caveat, cursive`;
  for (const [part, s] of Object.entries(shares)) {
    const spec = DRAWING[part];
    if (!spec?.label || s.seen < s.all * .33) continue;
    ctx.save();
    ctx.translate(spec.label[0] * W, spec.label[1] * H);
    ctx.rotate((part.length % 3 - 1) * .04);
    ctx.fillText(NAMES[part], 0, 0);
    ctx.restore();
  }
  for (const part of run?.lit ?? []) {
    const spec = DRAWING[part];
    if (spec?.bowl) gold(ctx, spec.bowl[0] * W, spec.bowl[1] * H, W / 110);
  }
  // Marks, a secret only once found.
  for (const mark of shownMarks(map, marks, mk => !!mk.found)) {
    const place = placeOf(level.partAt(mark.x, mark.z), level);
    if (!place) continue;
    const [u, v] = place.to(mark.x, mark.z);
    ctx.fillStyle = 'rgba(58, 40, 28, .85)';
    ctx.beginPath(); ctx.arc(u * W, v * H, 3.5 * dpr, 0, Math.PI * 2); ctx.fill();
  }
  // Tavi: a small red cloak with a dot, the only red on the sheet.
  const here = run && isIsle(run.level) && placeOf(run.part, level);
  if (here) {
    const [u, v] = here.to(run.hero.x, run.hero.z), tx = u * W, ty = v * H;
    ctx.fillStyle = '#b3342b';
    ctx.beginPath(); ctx.moveTo(tx, ty - 8 * dpr); ctx.lineTo(tx + 6 * dpr, ty + 6 * dpr); ctx.lineTo(tx - 6 * dpr, ty + 6 * dpr); ctx.closePath(); ctx.fill();
    ctx.fillStyle = 'rgba(58, 40, 28, .95)';
    ctx.beginPath(); ctx.arc(tx, ty - 8 * dpr, 2.5 * dpr, 0, Math.PI * 2); ctx.fill();
  }
  if (upright && here) {
    const [u] = here.to(run.hero.x, run.hero.z);
    box.scrollLeft = Math.max(0, u * w - box.clientWidth / 2);
  } else box.scrollLeft = 0;
  const drawn = Object.entries(shares).filter(([, s]) => s.seen >= s.all * .33).map(([p]) => NAMES[p]);
  ui['map-words'].textContent = `Tavi's map of the island.${drawn.length ? ` Drawn so far: ${drawn.join(', ')}.` : ' Nothing drawn yet.'}`;
}
