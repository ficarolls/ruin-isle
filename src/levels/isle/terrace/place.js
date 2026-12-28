// The terrace of the memories: where it stands in the sky, and the way to the isle from it. Its own file, so that the
// terrace's part (index.js) and the scenes of its memories (winters.js, ...) import these without a cycle.
export const TERRACE = { x: 330, z: 330, y: 240, r: 9 };
/** The way to the isle from the terrace: Halden faces it, Orrin stands before him, the island lies beyond Orrin. */
export const TOWARD = (() => { const x = -330, z = -480, d = Math.hypot(x, z); return { x: x / d, z: z / d }; })();
