// Every spoken line of the story, in one place. A script sends only a line's name ({ type: 'say', line }).
// Shape (other runs build on it, ask before changing it): a speaker of SPEAKERS, the text (eight words at most),
// `important` when it may cut in over a line on screen, `next` for the line that answers it, said when it ends.

export const SPEAKERS = {
  keeper: { name: 'The Keeper' },
  tavi: { name: 'Tavi' },
  king: { name: 'The Hollow King' }
};

export const LINES = {
  // The bridge: who we are, whom he guards, who comes.
  awake: { who: 'tavi', text: 'Master! The Hollow King is awake!', next: 'hold' },
  hold: { who: 'keeper', text: 'Then we hold the bridge. Stay behind me.' },
  fires: { who: 'tavi', text: 'He wants the four fires!', next: 'night' },
  night: { who: 'keeper', text: 'Without them, the night never ends.' },
  // The square.
  more: { who: 'keeper', text: 'Is that all he sends?' },
  dawn: { who: 'tavi', text: 'Now, Master! Bring the dawn!' },
  // The guardian.
  moving: { who: 'tavi', text: 'The guardian... it’s moving!' },
  rest: { who: 'keeper', text: 'Rest, old friend.' },
  // The King takes the fires one by one.
  king: { who: 'king', text: 'Four little fires. And one tired man.', important: true },
  mine: { who: 'king', text: 'Mine.', important: true },
  out: { who: 'tavi', text: 'The fires! They’re going out!', important: true },
  once: { who: 'king', text: 'I was a keeper too, once.', important: true },
  run: { who: 'keeper', text: 'Tavi. Run.', important: true },
  // The sacrifice and the morning.
  take: { who: 'keeper', text: 'Take it. Light them again.', important: true },
  no: { who: 'tavi', text: 'Master! No!', important: true },
  back: { who: 'tavi', text: 'I’ll bring you back.', important: true }
};

export const words = text => text.trim().split(/\s+/).length;
