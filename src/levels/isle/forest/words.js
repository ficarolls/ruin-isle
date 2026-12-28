// The forest's lines (story.md, isle-forest plan section 7): English, as the game is. A story line is always said; a
// banter line may be dropped when it comes late. Joined into the game's lines by src/app/words.js.
const line = (important, who, text, next) => ({ who, text, important, ...(next ? { next } : {}) });
const story = (who, text, next) => line(true, who, text, next);
// Every line of the game is a story line (test/talk.test.js): banter lives in OCCASIONS; these are said once each.
const banter = (who, text, next) => line(true, who, text, next);

export const FOREST_LINES = {
  // Story: the burning tree that will not burn down; the flame does not answer Flick.
  // The scene says "...Rude." itself after a held silence (script.js FLAME.rude): no chain.
  emberHello: story('flick', 'Hello! Big fan. Huge.'),
  emberRude: story('flick', '...Rude.'),
  flameTaken: story('flick', 'We\'re- I\'m still the brightest.'),
  antlerHealed: story('flick', 'He knows you.', 'antlerSorry'),
  antlerSorry: story('tavi', 'Sorry about your back.'),
  pipFound3: story('pip', 'Fine. I\'ll come to the fire.'),
  // Banter.
  forestEnter: banter('flick', 'Trees this big should pay rent.'),
  forestBreath: banter('flick', 'Did that trunk just breathe?', 'forestBreathT'),
  forestBreathT: banter('tavi', 'Trees don\'t breathe.', 'forestBreathF'),
  forestBreathF: banter('flick', 'Tell him that.'),
  gladeTurned: banter('flick', 'Wasn\'t that torch on the left?'),
  mossOut: banter('flick', 'Wet moss. Fire hates wet moss.'),
  antlerWake: banter('flick', 'We\'ve been walking on him!'),
  antlerThrow: banter('flick', 'Down we go!'),
  antlerBurn: banter('flick', 'He\'s on fire. Not me. Him.'),
  amberBorrowed: banter('flick', 'Borrowed fire. Not hot enough.'),
  antlerBack: banter('flick', 'Not his legs. The thorns on his back!'),
  antlerUp: banter('flick', 'The glowing mushroom! Under him! Jump!'),
  antlerShy: banter('flick', 'He shies from that grass. Light it!'),
  forestKindle: banter('flick', 'A burning blade! Now find something dry.'),
  pipFound1: banter('pip', 'Okay, that one was easy.'),
  pipFound2: banter('pip', 'You peeked. Again!')
};

/** Flick's face for each of his lines here. */
export const FOREST_MOODS = {
  emberHello: 'proud', emberRude: 'sad', flameTaken: 'proud', antlerHealed: 'idle', forestEnter: 'laugh', forestBreath: 'scared',
  forestBreathF: 'laugh', gladeTurned: 'scared', mossOut: 'idle', antlerWake: 'shout', antlerThrow: 'scared', antlerBurn: 'scared',
  amberBorrowed: 'idle', antlerBack: 'shout', antlerUp: 'shout', antlerShy: 'shout', forestKindle: 'laugh'
};
