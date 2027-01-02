// The Book of Falls (world.md, "Ways to Fall"): every way the hero can die on the isle has a page with a name, Flick's
// line and a picture. A death names its page by its first cause (harm.js keeps it through a shove and a fall) and by what
// happened around it: the cloak not opened, the same spot twice, a return not three seconds old. No page here is a rule:
// the book only watches the game's events.

/**
 * The pages in the order of the book. `ways`: the first causes `{ way, by }` that open it (`by` is the source of the
 * harm: a foe's type, a thing's kind, a guardian's name). `when`: a page that needs more than its cause.
 */
export const PAGES = [
  { id: 'gravity', name: 'Gravity', line: 'The ground was closer than it looked.' },
  { id: 'gravityAgain', name: 'Gravity, Again', line: 'Same rock. Same ground. Same face.' },
  { id: 'goat', name: 'The Goat', line: 'Beaten. By a goat.', by: ['goat'] },
  { id: 'timber', name: 'Timber', line: 'Timber! ...I should have said that before.', by: ['tree'] },
  { id: 'structural', name: 'Structural Damage', line: 'That column was older than both of us.', by: ['column', 'load'] },
  { id: 'warm', name: 'Warm Personality', line: 'I didn\'t do that. You did that.', by: ['fire'] },
  { id: 'gourd', name: 'Gourd Luck', line: 'Again. But prettier.', by: ['gourd'] },
  { id: 'chain', name: 'Chain Reaction', line: 'One gourd. Then all the gourds.' },
  { id: 'bees', name: 'Beekeeping', line: 'They had a vote. You lost.', by: ['bees'] },
  { id: 'cannonball', name: 'Human Cannonball', line: 'Great flight. Terrible landing.', by: ['cannon'] },
  { id: 'tide', name: 'Tide and Time', line: 'The sea came back. We did not leave.', by: ['tide'] },
  { id: 'ring', name: 'Ring for Service', line: 'You woke the whole cave. Well done.', by: ['ringer'] },
  { id: 'mushroom', name: 'Friendly Mushroom', line: 'It meant well. It meant very high.', by: ['mushroom'] },
  { id: 'butterKnife', name: 'Butter Knife', line: 'Bigger than us. Much bigger.', guardian: true },
  { id: 'shallow', name: 'Shallow Water', line: 'Glub.' },
  { id: 'glide', name: 'Forgot to Glide', line: 'The cloak was right there. Right there.' },
  { id: 'tree', name: 'It Was a Tree', line: 'Trees don\'t usually punch.', by: ['pretender'] },
  { id: 'lantern', name: 'Nice Lantern', line: 'Not as nice as mine.', by: ['drowned'] },
  { id: 'cart', name: 'Mine Cart', line: 'No brakes. Never any brakes.', by: ['cart'] },
  { id: 'roll', name: 'Roll With It', line: 'You were supposed to roll. Not it.', by: ['barrel', 'boulder'] },
  { id: 'hand', name: 'The Hand', line: 'I stood in its shadow.', by: ['hand'] },
  { id: 'teacher', name: 'Teacher\'s Pet', line: 'He taught you that. He remembers.', by: ['halden'] },
  { id: 'king', name: 'Long Live the King', line: 'Not yet. Not like this.', by: ['king'] },
  { id: 'again', name: 'Again, But Prettier', line: 'Again. But prettier.' }
];

/** A death the book has no page for (a common foe): its card still shows, with this name and the foe's own picture. */
export const LOOSE = { id: 'outnumbered', name: 'Outnumbered', line: 'There were more of them. There always are.' };

const BY = new Map(PAGES.flatMap(page => (page.by ?? []).map(by => [by, page.id])));
/** A death soon after the return: within 3 s of play. */
export const AGAIN_TICKS = 180;
/** The same spot: within this many metres of the last fall from a height. */
export const SAME_SPOT = 12;
/** Five gourds burst within this many ticks make a chain. */
const CHAIN = { gourds: 5, ticks: 300 };
/** A fall the cloak could have saved: higher than what hurts, with the cloak already his (the first fire lit). */
const GLIDE_FALL = 18;

export const pageById = id => PAGES.find(page => page.id === id) ?? (id === LOOSE.id ? LOOSE : null);

/**
 * Watches the events of the isle for the context of a death and names its page. One per game; what it keeps between
 * games lives in the book itself (`found`).
 */
export function createFallWatch() {
  let sinceBack = Infinity, cloakOpened = false, inSea = -1, gourds = [], drop = 0, launched = null;
  return {
    /** Each step's events, before the death is named. */
    event(e, run) {
      switch (e.type) {
        case 'retry': sinceBack = 0; cloakOpened = false; inSea = -1; launched = null; break;
        // Back from the sea: if this very return is the end, the sea was its cause; any later fall is its own.
        case 'back': cloakOpened = false; launched = null; inSea = run.tick; break;
        // Thrown up by a thing (a cannon, a mushroom, a seesaw): a fall from that flight is the thing's.
        case 'launch': if (e.id === undefined) launched = e.by; break;
        case 'cloak': if (e.open) cloakOpened = true; break;
        // A new jump is a new flight; a landing keeps what it was for the death it may bring in the same step.
        case 'jump': cloakOpened = false; launched = null; break;
        case 'land': drop = e.height ?? 0; break;
        case 'blast': if (e.source === 'gourd') gourds.push(run.tick); break;
      }
    },
    /** After each step. */
    tick(run) {
      if (run.status === 'play') sinceBack++;
      gourds = gourds.filter(t => run.tick - t <= CHAIN.ticks);
    },
    /** The page of a death `{ way, by }` (the `down` event): an id of PAGES, or LOOSE's. */
    name(down, run, book) {
      return nameFall({ way: down.way, by: down.by, run, book, sinceBack, cloakOpened, inSea: inSea === run.tick, chain: gourds.length >= CHAIN.gourds, drop, launched });
    }
  };
}

/** The page of a death from its cause and its context; pure, for the watch and the tests. */
export function nameFall({ way, by, run, book = null, sinceBack = Infinity, cloakOpened = false, inSea = false, chain = false, drop = 0, launched = null }) {
  // A death within three seconds of coming back wins over its cause: that is the joke.
  if (sinceBack <= AGAIN_TICKS) return 'again';
  if (chain && by === 'gourd') return 'chain';
  // Guardians share one engine: the King and the Teacher have their own pages, the four keepers of places one.
  if (by === 'guardian') {
    const guard = run?.enemies?.find(e => e.guardian && e.state !== 'awake')?.guard;
    return BY.get(guard) ?? 'butterKnife';
  }
  if (by && BY.has(by)) return BY.get(by);
  if (way === 'fall' && !by && launched && BY.has(launched)) return BY.get(launched);
  if (way === 'fall' && !by) {
    if (inSea) return 'shallow';
    if ((run?.lit?.length ?? 0) > 0 && !cloakOpened && drop > GLIDE_FALL) return 'glide';
    const last = book?.lastGravity;
    if (last && run && last.part === run.part && Math.hypot(last.x - run.hero.x, last.z - run.hero.z) <= SAME_SPOT) return 'gravityAgain';
    return 'gravity';
  }
  return LOOSE.id;
}

/** An empty book. `found`: page id -> times; `lastGravity`: where the last plain fall from a height was. */
export const newBook = () => ({ found: {}, lastGravity: null });

/** Writes a death into the book; gives whether its page is new. */
export function record(book, id, run) {
  const fresh = !book.found[id] && id !== LOOSE.id;
  if (id !== LOOSE.id) book.found[id] = (book.found[id] ?? 0) + 1;
  if (id === 'gravity' || id === 'gravityAgain') book.lastGravity = { part: run.part, x: Math.round(run.hero.x), z: Math.round(run.hero.z) };
  return fresh;
}

/** A book read from a save: whole and clean, or null when anything in it is unknown (then only the book is lost). */
export function readBook(value) {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return null;
  const { found, lastGravity } = value;
  if (!found || typeof found !== 'object' || Array.isArray(found)) return null;
  const book = newBook();
  for (const [id, n] of Object.entries(found)) {
    if (!PAGES.some(page => page.id === id) || !Number.isInteger(n) || n < 1) return null;
    book.found[id] = n;
  }
  if (lastGravity != null) {
    const { part, x, z } = lastGravity;
    if (typeof part !== 'string' || !Number.isFinite(x) || !Number.isFinite(z)) return null;
    book.lastGravity = { part, x, z };
  }
  return book;
}
