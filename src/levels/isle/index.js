// The isle: one open place made of parts. Each part keeps its own record; the rules of every part are always there.

/** The parts in the order of the story; the yard is a grey playground for tests and the lab, never met by players. */
export const PARTS = ['meadow', 'hearth', 'forest', 'cave', 'shore', 'summit', 'yard'];

/** Ids of things in each part, so a kept id never moves from one part to another. */
export const IDS = {
  meadow: [1, 999], hearth: [1000, 1999], forest: [2000, 2999], cave: [3000, 3999],
  shore: [4000, 4999], summit: [5000, 5999], yard: [9000, 9999]
};

export const partOfId = id => PARTS.find(part => id >= IDS[part][0] && id <= IDS[part][1]) ?? null;

/**
 * What one part remembers while the hero is elsewhere: `run.parts[part]`.
 * step and stepTick: where its story stands; story: its own notes (`run.story` is the current part's);
 * gates: its gates; anchor: its last safe place `{ x, z, y, support }`; done: its fire is lit.
 */
export const newPart = () => ({ step: null, stepTick: 0, story: {}, gates: {}, anchor: null, done: false });
