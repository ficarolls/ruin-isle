// Tavi's journal on screen: the Book of Falls and the map, drawn as things made by hand in this world (ink, watercolour,
// gold leaf for sacred fire, Tavi's own lettering), never as web panels. The look lives in style.css (.journal).
import { LEVELS, isIsle } from '../levels/index.js';
import { PARTS } from '../levels/isle/index.js';
import { LOOSE, PAGES, pageById } from './book.js';
import { CELL, REACH, seenAt, shownMarks } from './map.js';

// ---- The Book of Falls -------------------------------------------------------------------------------------------

let chosen = null, sheet = 0;
/** The grid turns by sheets of twelve, four across, so a name is never cut. */
export const PER_SHEET = 12;

/**
 * Opens the book: the chosen fall on the left (the last found, or the first not found), the pages on the right in
 * sheets of twelve. Every picture of the open sheet is asked for at once, so pages and ghosts show together.
 */
export function openBook(ui, book) {
  const found = id => !!book.found[id];
  const count = PAGES.filter(page => found(page.id)).length, sheets = Math.ceil(PAGES.length / PER_SHEET);
  ui['book-count'].textContent = `${count} of ${PAGES.length}`;
  const grid = ui['book-grid'];
  const art = page => `./falls/${page.id}${found(page.id) ? '' : '-ink'}.webp`;
  const draw = () => {
    grid.innerHTML = PAGES.slice(sheet * PER_SHEET, (sheet + 1) * PER_SHEET).map(page => {
      const has = found(page.id);
      return `<button type="button" class="leaf${has ? '' : ' unfound'}" data-id="${page.id}"
        aria-label="${has ? page.name : 'A page not found yet'}"${page.id === chosen ? ' data-chosen' : ''}><span class="art"><img src="${art(page)}" alt="" decoding="async"></span><span class="name">${has ? page.name : '?'}</span></button>`;
    }).join('');
    ui['book-sheet'].textContent = `${sheet + 1} / ${sheets}`;
  };
  // Both sheets' pictures load when the book opens, not as they scroll into view.
  for (const page of PAGES) { const img = new Image(); img.src = art(page); }
  const pick = id => {
    chosen = id;
    const page = pageById(id), has = page && found(id);
    ui['book-page'].classList.toggle('unfound', !has);
    ui['book-art'].src = page ? art(page) : '';
    ui['book-art'].hidden = !page;
    ui['book-name'].textContent = has ? page.name : page ? '?' : 'Nothing yet';
    ui['book-line'].textContent = has ? page.line : page ? 'Not yet. Keep living dangerously.' : 'Not a single fall. Suspicious.';
    for (const leaf of grid.children) leaf.toggleAttribute('data-chosen', leaf.dataset.id === id);
    ui.book.dataset.view = 'page';
  };
  grid.onclick = e => {
    const leaf = e.target.closest('[data-id]');
    if (leaf) pick(leaf.dataset.id);
  };
  const turn = by => { sheet = (sheet + by + sheets) % sheets; draw(); };
  ui['sheet-prev'].onclick = () => turn(-1);
  ui['sheet-next'].onclick = () => turn(1);
  // Upright phones show one page at a time: these turn between the chosen fall and the pages.
  ui['book-prev'].onclick = () => { ui.book.dataset.view = 'page'; };
  ui['book-next'].onclick = () => { ui.book.dataset.view = 'grid'; };
  if (!chosen || !pageById(chosen)) chosen = PAGES.find(page => found(page.id))?.id ?? PAGES[0].id;
  sheet = Math.floor(PAGES.findIndex(page => page.id === chosen) / PER_SHEET);
  draw();
  pick(chosen);
  if (!count) ui.book.dataset.view = 'grid';
}

export { LOOSE };

// ---- The map -----------------------------------------------------------------------------------------------------

/** The colour of each part's wash, from the island's palette (world.md): meadow green, hearth terracotta, ... */
const WASH = {
  meadow: [126, 168, 84], hearth: [206, 134, 90], forest: [196, 150, 62], cave: [180, 120, 160],
  shore: [86, 170, 170], summit: [210, 200, 180], yard: [150, 165, 120]
};
const NAMES = { meadow: 'Meadow', hearth: 'Hearth', forest: 'Forest', cave: 'Cave', shore: 'Shore', summit: 'Temple', yard: 'Yard' };
const INK = 'rgba(58, 40, 28, ';

const framed = new Map();
/** Where a level of parts has land, once per level: the frame of the map. */
function landBounds(level) {
  if (framed.has(level)) return framed.get(level);
  let x0 = Infinity, x1 = -Infinity, z0 = Infinity, z1 = -Infinity;
  for (let z = -REACH; z <= REACH; z += 8) for (let x = -REACH; x <= REACH; x += 8) {
    if (level.hole(x, z)) continue;
    x0 = Math.min(x0, x); x1 = Math.max(x1, x); z0 = Math.min(z0, z); z1 = Math.max(z1, z);
  }
  const m = 36;
  const bounds = { x0: x0 - m, x1: x1 + m, z0: z0 - m, z1: z1 + m };
  framed.set(level, bounds);
  return bounds;
}

/** A small seeded noise, so the paper and the washes look the same every time the map opens. */
const hash = (x, y) => { const s = Math.sin(x * 127.1 + y * 311.7) * 43758.5453; return s - Math.floor(s); };

/**
 * The plain diagram of the map, for a part that has no place on the drawing (the yard of the lab): drawn from the
 * rules, blank paper where Tavi has not been, ink and wash where he has.
 */
export function drawDiagram(ui, map, run, marks = []) {
  const level = run && isIsle(run.level) ? LEVELS[run.level] : LEVELS.isle, canvas = ui['map-art'], b = landBounds(level);
  const sheet = canvas.parentElement.getBoundingClientRect();
  const ratio = (b.x1 - b.x0) / (b.z1 - b.z0), dpr = Math.min(2, devicePixelRatio || 1);
  // North is up: -z at the top of the sheet.
  let w = sheet.width, h = w / ratio;
  if (h > sheet.height) { h = sheet.height; w = h * ratio; }
  canvas.style.width = `${w}px`;
  canvas.style.height = `${h}px`;
  canvas.width = Math.round(w * dpr);
  canvas.height = Math.round(h * dpr);
  const ctx = canvas.getContext('2d'), W = canvas.width, H = canvas.height;
  const toPx = (x, z) => [(x - b.x0) / (b.x1 - b.x0) * W, (z - b.z0) / (b.z1 - b.z0) * H];
  ctx.clearRect(0, 0, W, H);

  // What was seen, as a soft mask: a cell seen is drawn, its edge fades like a wash that ran out.
  const step = Math.max(1, Math.round(W / 220)), cols = Math.ceil(W / step), rows = Math.ceil(H / step);
  const data = ctx.createImageData(cols, rows), px = data.data;
  const seenSoft = (x, z) => {
    let s = 0;
    for (const [dx, dz] of [[0, 0], [CELL * .5, 0], [-CELL * .5, 0], [0, CELL * .5], [0, -CELL * .5]]) s += seenAt(map, x + dx, z + dz) ? 1 : 0;
    return s / 5;
  };
  const partOf = level.partAt;
  for (let j = 0; j < rows; j++) for (let i = 0; i < cols; i++) {
    const x = b.x0 + (i + .5) / cols * (b.x1 - b.x0), z = b.z0 + (j + .5) / rows * (b.z1 - b.z0);
    const seen = seenSoft(x, z), k = (j * cols + i) * 4, grain = hash(i, j);
    if (!seen) continue;
    const ground = !level.hole(x, z);
    let rgb, alpha;
    if (ground) {
      const height = level.height(x, z), wash = WASH[partOf(x, z)] ?? WASH.yard;
      // Higher ground a little darker, like a second layer of wash; the grain breaks it up.
      const shade = 1 - Math.min(.28, Math.max(0, height) / 120) - grain * .06;
      rgb = wash.map(c => c * shade);
      alpha = .78 * seen;
    } else {
      // The sea near the shore only: a turquoise wash that fades out into the paper.
      const near = [[6, 0], [-6, 0], [0, 6], [0, -6], [14, 0], [-14, 0], [0, 14], [0, -14]].filter(([dx, dz]) => !level.hole(x + dx, z + dz)).length;
      if (!near) continue;
      rgb = [96, 178, 182];
      alpha = Math.min(.55, near * .1) * seen * (.8 + grain * .2);
    }
    px[k] = rgb[0]; px[k + 1] = rgb[1]; px[k + 2] = rgb[2]; px[k + 3] = alpha * 255;
  }
  const wash = document.createElement('canvas');
  wash.width = cols; wash.height = rows;
  wash.getContext('2d').putImageData(data, 0, 0);
  ctx.save();
  ctx.imageSmoothingEnabled = true;
  // A wash runs: the edge of what was seen is soft over most of a cell.
  ctx.filter = `blur(${Math.max(2, CELL / (b.x1 - b.x0) * W * .55)}px)`;
  ctx.drawImage(wash, 0, 0, W, H);
  ctx.restore();

  // The coast in ink where seen, a dotted pencil guess where not: the land's edge, cell by cell.
  const grid = 4;
  ctx.lineCap = 'round';
  for (let z = b.z0; z < b.z1; z += grid) for (let x = b.x0; x < b.x1; x += grid) {
    const here = !level.hole(x, z);
    for (const [dx, dz] of [[grid, 0], [0, grid]]) {
      if (here === !level.hole(x + dx, z + dz)) continue;
      const seen = seenAt(map, x, z);
      const [ax, ay] = toPx(x + dx / 2 + (dz ? -grid / 2 : 0), z + dz / 2 + (dx ? -grid / 2 : 0));
      const [bx, by] = toPx(x + dx / 2 + (dz ? grid / 2 : 0), z + dz / 2 + (dx ? grid / 2 : 0));
      const wob = (hash(x, z) - .5) * dpr;
      ctx.strokeStyle = seen ? `${INK}.85)` : `${INK}.22)`;
      ctx.lineWidth = (seen ? 1.6 : .9) * dpr;
      ctx.setLineDash(seen ? [] : [1.5 * dpr, 3 * dpr]);
      ctx.beginPath(); ctx.moveTo(ax + wob, ay - wob); ctx.lineTo(bx - wob, by + wob); ctx.stroke();
    }
  }
  ctx.setLineDash([]);

  // Cliffs: hatching where the land drops steeply, seen only.
  ctx.strokeStyle = `${INK}.5)`;
  ctx.lineWidth = .8 * dpr;
  for (let z = b.z0; z < b.z1; z += 3) for (let x = b.x0; x < b.x1; x += 3) {
    if (level.hole(x, z) || !seenAt(map, x, z)) continue;
    const y = level.height(x, z), east = level.height(x + 3, z), south = level.height(x, z + 3);
    const drop = Math.max(Math.abs(y - east), Math.abs(y - south));
    if (drop < 2.5) continue;
    const [ax, ay] = toPx(x, z);
    ctx.beginPath(); ctx.moveTo(ax, ay); ctx.lineTo(ax + 2.5 * dpr, ay + 3.5 * dpr); ctx.stroke();
  }

  // Each part's name once its middle was seen, in Tavi's hand.
  const centre = {};
  for (let z = b.z0; z < b.z1; z += 8) for (let x = b.x0; x < b.x1; x += 8) {
    if (level.hole(x, z)) continue;
    const p = partOf(x, z), c = centre[p] ??= { x: 0, z: 0, n: 0, seen: 0 };
    c.x += x; c.z += z; c.n++;
    if (seenAt(map, x, z)) c.seen++;
  }
  ctx.fillStyle = `${INK}.92)`;
  ctx.textAlign = 'center';
  ctx.font = `600 ${Math.round(20 * dpr)}px Caveat, 'Alegreya Sans', cursive`;
  for (const [p, c] of Object.entries(centre)) {
    if (c.seen < c.n * .35 || !PARTS.includes(p)) continue;
    const [lx, ly] = toPx(c.x / c.n, c.z / c.n);
    ctx.save();
    ctx.translate(lx, ly);
    ctx.rotate((hash(c.n, 3) - .5) * .12);
    ctx.fillText(NAMES[p], 0, 0);
    ctx.restore();
  }

  // Marks of places, secrets only once found; a lit bowl in gold leaf.
  for (const mark of shownMarks(map, marks, m => !!m.found)) {
    const [mx, my] = toPx(mark.x, mark.z);
    ctx.fillStyle = mark.kind === 'fire' ? '#d9a63a' : `${INK}.85)`;
    ctx.beginPath(); ctx.arc(mx, my, 4 * dpr, 0, Math.PI * 2); ctx.fill();
  }
  for (const part of run?.lit ?? []) {
    const bowl = level.bowl?.(part);
    if (!bowl) continue;
    const [gx, gy] = toPx(bowl.x, bowl.z);
    gold(ctx, gx, gy, 7 * dpr);
  }

  // Tavi: a small red cloak with a dot, the only red on the sheet.
  if (run && isIsle(run.level)) {
    const [tx, ty] = toPx(run.hero.x, run.hero.z);
    ctx.fillStyle = '#b3342b';
    ctx.beginPath(); ctx.moveTo(tx, ty - 7 * dpr); ctx.lineTo(tx + 5 * dpr, ty + 5 * dpr); ctx.lineTo(tx - 5 * dpr, ty + 5 * dpr); ctx.closePath(); ctx.fill();
    ctx.fillStyle = `${INK}.95)`;
    ctx.beginPath(); ctx.arc(tx, ty - 7 * dpr, 2.2 * dpr, 0, Math.PI * 2); ctx.fill();
  }
  const all = Object.values(centre), share = all.reduce((n, c) => n + c.seen, 0) / Math.max(1, all.reduce((n, c) => n + c.n, 0));
  const named = Object.entries(centre).filter(([p, c]) => c.seen >= c.n * .35 && PARTS.includes(p)).map(([p]) => NAMES[p]);
  ui['map-words'].textContent = `Map of the island, ${Math.round(share * 100)} in a hundred drawn.${named.length ? ` Drawn: ${named.join(', ')}.` : ''}`;
}

/** A stamp of gold leaf: a small flame. */
export function gold(ctx, x, y, r) {
  const g = ctx.createLinearGradient(x - r, y - r, x + r, y + r);
  g.addColorStop(0, '#f3d27a'); g.addColorStop(.5, '#c8932e'); g.addColorStop(1, '#f6dc8e');
  ctx.fillStyle = g;
  ctx.beginPath();
  ctx.moveTo(x, y - r * 1.4);
  ctx.quadraticCurveTo(x + r, y - r * .2, x + r * .6, y + r * .7);
  ctx.quadraticCurveTo(x, y + r * 1.1, x - r * .6, y + r * .7);
  ctx.quadraticCurveTo(x - r, y - r * .2, x, y - r * 1.4);
  ctx.fill();
}
