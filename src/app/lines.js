// Every spoken line of the story, in one place. A script sends only a line's name ({ type: 'say', line }).
// Shape (other runs build on it, ask before changing it): a speaker of SPEAKERS, the text (twelve words at most),
// `important` when it may cut in over a line on screen, `next` for the line that answers it, said when it ends, and
// `voice`: its recorded voice is public/voice/NAME.ogg (src/sound/index.js say). `cry`: said in a fight, placed where the
// speaker stands; the others are narration or a still moment, from the middle. `echo`: from the temple's dark door.
// English only, by the author's choice of 23 December 2026.

export const SPEAKERS = {
  keeper: { name: 'The Keeper' },
  tavi: { name: 'Tavi' },
  king: { name: 'The Hollow King' }
};

export const LINES = {
  // The opening, before play: the pillars, the temple, the bridge.
  open1: { who: 'keeper', text: 'Four fires hold back the night.', voice: true, next: 'open2' },
  open2: { who: 'keeper', text: 'I have kept them for forty years.', voice: true, next: 'open3' },
  open3: { who: 'keeper', text: 'Tonight the Hollow King comes to put them out.', voice: true, next: 'afraid' },
  afraid: { who: 'tavi', text: 'Master... are you afraid?', voice: true, next: 'close' },
  close: { who: 'keeper', text: 'Stay close, Tavi. And watch.', voice: true },
  // The bridge.
  shades: { who: 'tavi', text: 'Shades! So many!', voice: true, cry: true, next: 'breath' },
  breath: { who: 'keeper', text: 'Only his breath. Not him.', voice: true, cry: true },
  // The square.
  more: { who: 'keeper', text: 'Is that all he sends?', voice: true, cry: true },
  dawn: { who: 'tavi', text: 'Now, Master! Bring the dawn!', voice: true, cry: true },
  // The guardian.
  moving: { who: 'tavi', text: 'The stone guardian! It\u2019s moving!', voice: true, next: 'stolen' },
  stolen: { who: 'keeper', text: 'He has stolen it from us.', voice: true },
  rest: { who: 'keeper', text: 'Rest, old friend.', voice: true },
  // The guardian's caught fist (its lane sends them by name).
  getup: { who: 'tavi', text: 'Get up, Master! Get up!', voice: true, cry: true, important: true, next: 'notyet' },
  notyet: { who: 'keeper', text: 'Not yet. Not today.', voice: true, important: true },
  // The way up: Tavi at the stair's foot, waving his lantern.
  climb: { who: 'tavi', text: 'Up there, Master! He\u2019s in the temple!', voice: true, cry: true },
  // The stair: a voice from the dark door.
  warming: { who: 'king', text: 'Still warming your hands at my fires, Keeper?', voice: true, echo: true, next: 'never' },
  never: { who: 'keeper', text: 'They were never yours.', voice: true },
  before: { who: 'king', text: 'I lit them. Before you were born.', voice: true, echo: true, important: true },
  // The duel: he names each fire he takes.
  // After the first fire he takes, when nothing else speaks: the one line that says the fires are his lives.
  hammer: { who: 'king', text: 'Your hammer.', voice: true, important: true, next: 'fall' },
  spear: { who: 'king', text: 'Your spear.', voice: true, cry: true, important: true },
  // Important: it is the one line that says the four fires are his lives.
  fall: { who: 'tavi', text: 'He takes a fire each time you fall!', voice: true, cry: true, important: true },
  halfway: { who: 'king', text: 'I was a Keeper too, once.', voice: true, important: true, next: 'cannot' },
  cannot: { who: 'keeper', text: 'Then you know I cannot stop.', voice: true },
  yourdawn: { who: 'king', text: 'Your dawn.', voice: true, cry: true, important: true },
  flame: { who: 'king', text: 'Your flame.', voice: true, important: true },
  // The sacrifice.
  over: { who: 'king', text: 'It is over, old man. The night is mine.', voice: true, important: true },
  look: { who: 'keeper', text: 'Look at me, Tavi. Not at him.', voice: true, important: true },
  blade: { who: 'keeper', text: 'The blade is broken. The fire in it is not.', voice: true, important: true },
  keeper: { who: 'keeper', text: 'You are the Keeper now.', voice: true, important: true },
  cant: { who: 'tavi', text: 'No! I can\u2019t!', voice: true, important: true },
  can: { who: 'keeper', text: 'You can. Light them again.', voice: true, important: true },
  live: { who: 'keeper', text: 'Forgive me, boy. Live.', voice: true, important: true },
  master: { who: 'tavi', text: 'Master!', voice: true, important: true },
  // The shore.
  shard: { who: 'tavi', text: 'Broken... but the fire in it is not.', voice: true, important: true },
  gave: { who: 'tavi', text: 'He gave me his fire.', voice: true, important: true },
  light: { who: 'tavi', text: 'Four fires. I will light them all.', voice: true, important: true, next: 'bring' },
  bring: { who: 'tavi', text: 'And I will bring you back.', voice: true, important: true }
};

/** The lines whose voices load first, before the first picture: the opening. The rest load while he plays. */
export const FIRST_VOICES = ['open1', 'open2', 'open3', 'afraid', 'close'];
/** The lines the shore scene speaks after the prologue: they stay loaded from the water until the last has ended. */
export const SHORE_VOICES = ['gave', 'shard', 'light', 'bring'];

export const words = text => text.trim().split(/\s+/).length;
