// Which part has its full picture: one at a time, over the plain pictures of every part, which are always there.
// Only the picture: the rules never ask. Plain data and promises, no three.js, so node can test it.
//
//   want(part)    the part the hero is in now, or null
//   update(now)   once a picture: starts, keeps, drops and retries loads; `now` in ms
//   full          the part whose full picture is shown, or null; `loading` the one on its way
//
// load(part) -> Promise<picture>, drop(picture), show(part | null, picture | null): given by the stage.
// A part asked for less than `settle` ms is not loaded: turning round on the border does not start a load each time.
// A load that fails waits `retry` ms and tries again while its part is still wanted; one no longer wanted is dropped
// the moment it arrives. The old full picture goes when the new one is ready, so the peak is one full and one loading.
// A failed build is told once per part (`fail(part, error)`, by default the console), so a broken picture is not silent;
// meanwhile the plain picture stands and play goes on.

export function createStream({ load, drop, show, settle = 600, retry = 4000, keep = 1500, fail = (part, error) => console.error(`The full picture of ${part} could not be built:`, error) }) {
  let wanted = null, since = 0, loading = null, full = null, picture = null, leftAt = null;
  // Each part's last failure, timed from the first update after it, not from when its load began.
  const failedAt = new Map(), fresh = new Set(), told = new Set();
  let ticket = 0;
  const stream = {
    get full() { return full; },
    get loading() { return loading?.part ?? null; },
    get wanted() { return wanted; },
    want(part, now) {
      if (part === wanted) return;
      wanted = part;
      since = now;
    },
    update(now) {
      for (const part of fresh) failedAt.set(part, now);
      fresh.clear();
      // The full picture of a part the hero left stays a moment, so a step back over the border keeps it.
      if (full && wanted !== full) {
        leftAt ??= now;
        if (now - leftAt >= keep && (!loading || loading.part !== full)) release();
      } else leftAt = null;
      // One load at a time: one wanted after it waits for it, and the late one is dropped as it comes.
      if (!wanted || wanted === full || loading) return;
      if (now - since < settle) return;
      if (now - (failedAt.get(wanted) ?? -Infinity) < retry) return;
      start(wanted);
    },
    /** Takes a picture built before the stream ran (the first part's, while the place loads) as the full one. */
    adopt(part, next) {
      if (picture) drop(picture);
      picture = next;
      full = wanted = part;
      leftAt = null;
      show(part, next);
    },
    /** Lets everything go, as the stage is disposed. */
    dispose() {
      ticket++;
      loading = null;
      release();
    }
  };

  function release() {
    if (picture) drop(picture);
    picture = full = null;
    leftAt = null;
    show(null, null);
  }

  function start(part) {
    const mine = ++ticket;
    loading = { part };
    let promise;
    try { promise = Promise.resolve(load(part)); } catch (error) { promise = Promise.reject(error); }
    promise.then(next => {
      if (mine !== ticket) { drop(next); return; }
      loading = null;
      // Too late: the hero is elsewhere. It never shows.
      if (wanted !== part) { drop(next); return; }
      if (picture) drop(picture);
      picture = next;
      full = part;
      failedAt.delete(part);
      leftAt = null;
      show(part, next);
    }, error => {
      if (mine !== ticket) return;
      loading = null;
      fresh.add(part);
      if (!told.has(part)) { told.add(part); fail(part, error); }
    });
  }

  return stream;
}
