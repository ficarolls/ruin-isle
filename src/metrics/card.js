// How long the graphics card needs for a picture. No browser says it, but a fence tells when the card has passed it.
// The time is from handing the picture over to its end, so it is an upper bound, read in steps of a few ms.

/** Calls `done(times)` with the time each fence was passed at. After `limit` ms it stops: the list is then shorter. */
export function whenPassed(gl, fences, since, done, limit = 100) {
  const times = [];
  const look = () => {
    const now = performance.now();
    while (times.length < fences.length && gl.clientWaitSync(fences[times.length], 0, 0) !== gl.TIMEOUT_EXPIRED) times.push(now);
    if (times.length < fences.length && now - since < limit) return setTimeout(look, 1);
    for (const fence of fences) gl.deleteSync(fence);
    done(times, now);
  };
  look();
}

/** Watches one picture in `each`, one at a time, so that a player's device does not feel it. */
export function createCardProbe(sample, each = 30) {
  const channel = new MessageChannel();
  let count = 0, job = null, turn = 0;
  // The message comes when the browser has done its own work on the frame.
  channel.port1.onmessage = () => {
    const mine = job, { gl, fence, submitted, ended, slot, cpu } = job;
    const render = performance.now() - ended;
    whenPassed(gl, [fence], submitted, (times, now) => {
      job = null;
      if (mine.turn === turn && !gl.isContextLost()) sample(slot, cpu, render, now - submitted);
    });
  };
  return {
    drawn(gl, slot, cpu) {
      if (++count < each || job) return;
      count = 0;
      const fence = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
      if (!fence) return;
      gl.flush();
      const now = performance.now();
      job = { gl, fence, slot, cpu, submitted: now, ended: now, turn };
      channel.port2.postMessage(0);
    },
    /** A picture still on its way belongs to the place before: it counts nowhere. */
    forget() { turn++; }
  };
}
