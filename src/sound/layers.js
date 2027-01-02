// Only these four recordings share a start and a sample grid. The usual
// eight-second loops keep their own decoder, clock and prefetch policy.
export const layers = Object.freeze(['percussion', 'bass', 'strings', 'woodwinds']);
export const frames = Object.freeze([...Array(11).fill(94560), 94080, 94080]);
const rate = 48000, attack = .120, release = .080, maxSlots = 16;
const level = (name, target) => name === 'percussion' ? target * .892102062702179 : target;

function fits(buffer, index) {
  return buffer?.sampleRate === rate && buffer.numberOfChannels === 2 &&
    buffer.length === frames[index] && buffer.duration === frames[index] / rate;
}

// Keep only compressed bytes from successful requests. A new run never
// inherits an aborted promise. A late failure has nothing to evict.
export function fetchLayers(request, makeDecoder = () => new OfflineAudioContext(2, 1, rate)) {
  const cache = new Map();
  let decoder;
  return async (name, index, signal) => {
    if (!layers.includes(name) || !Number.isInteger(index) || !frames[index]) throw Error('Unknown music layer');
    signal.throwIfAborted();
    const file = `./music/giving/${name}/${index}.ogg`;
    let bytes = cache.get(file);
    if (!bytes) {
      const response = await (request ?? fetch)(file, { signal });
      signal.throwIfAborted();
      if (!response.ok) throw Error(`Music ${file} is unavailable`);
      bytes = await response.arrayBuffer();
      signal.throwIfAborted();
    }
    // Decode all pieces at their original rate, including on a 44.1 kHz device.
    // decodeAudioData takes ownership of its argument.
    decoder ??= makeDecoder();
    if (decoder.sampleRate !== rate) throw Error('Unexpected music decoder rate');
    const buffer = await decoder.decodeAudioData(bytes.slice(0));
    signal.throwIfAborted();
    if (fits(buffer, index)) cache.set(file, bytes);
    return buffer;
  };
}

// Wall time bounds the wait even when the device clock is stopped.
function requestClock() {
  const now = () => performance.now() / 1000;
  return {
    get now() { return now(); },
    at(deadline, done) {
      let timer;
      function wake() {
        const ms = (deadline - now()) * 1000;
        if (ms > 0) timer = setTimeout(wake, Math.ceil(ms));
        else done();
      }
      wake();
      return () => clearTimeout(timer);
    }
  };
}

function valueAt(line, t) {
  if (!line) return 0;
  if (t <= line.at) return line.from;
  if (t >= line.end) return line.value;
  return line.from + (line.value - line.from) * (t - line.at) / (line.end - line.at);
}

// Keep the slope up to the cut, even without cancelAndHoldAtTime. The
// AudioParam's current value cannot tell us its value at a future join.
function write(channel, at, value, end) {
  const param = channel.track.gain, old = channel.level, from = valueAt(old, at);
  const crossing = old && at > old.at && at <= old.end;
  if (end <= at) {
    param.cancelScheduledValues(at);
    param.setValueAtTime(value, at);
  } else {
    if (crossing && param.cancelAndHoldAtTime) param.cancelAndHoldAtTime(at);
    else {
      param.cancelScheduledValues(at);
      if (crossing) param.linearRampToValueAtTime(from, at);
      else param.setValueAtTime(from, at);
    }
    param.linearRampToValueAtTime(value, end);
  }
  return { from, at, value, end };
}

function setLevel(channel, at, value) {
  const { tail } = channel;
  if (tail && at >= tail.at) return;
  channel.level = write(channel, at, value, at + attack);
  // Changing the reminder level must not erase a scheduled fade.
  if (tail) channel.tail = write(channel, tail.at, 0, tail.end);
}

export function meadowGroup(engine, { piece = fetchLayers(), deadlines = requestClock() } = {}) {
  let session;
  const slots = new Set(), waiting = new Set();

  // Two blocks of four, with room for an old run to drain. Charge even a
  // cancelled decode until it settles, and a stopped source until ended.
  function admit(job, submit) {
    function begin() {
      waiting.delete(begin);
      if (job.abort.signal.aborted) return;
      slots.add(job);
      job.release = () => {
        if (!slots.delete(job)) return;
        if (waiting.size) queueMicrotask(() => {
          while (waiting.size && slots.size < maxSlots) waiting.values().next().value();
        });
      };
      submit();
    }
    if (slots.size < maxSlots) begin();
    else {
      waiting.add(begin);
      job.abort.signal.addEventListener('abort', () => waiting.delete(begin), { once: true });
    }
  }

  function discard(batch, name) {
    const job = batch.jobs.get(name);
    if (!job) return;
    batch.jobs.delete(name);
    if (job.done) job.release();
    job.abort.abort();
  }

  function detach(group, block, name) {
    if (!block.sources.delete(name) || block.sources.size) return false;
    const index = group.queue.indexOf(block);
    if (index < 0) return false;
    group.queue.splice(index, 1);
    return true;
  }

  // If the next piece failed, let this one reach its natural end. The
  // player can still give it away or leave before the scheduled fade.
  function retire(group, name) {
    const channel = group.channels.get(name);
    if (!channel) return;
    const t = engine.now(), block = group.queue.find(b => b.sources.has(name) && b.end > t);
    if (!block || (block.start > t && block.start !== group.start)) return remove(group, name);
    group.channels.delete(name);
    discard(group.pending, name);
    channel.tail = write(channel, Math.max(t, block.end - release), 0, block.end);
    group.tails.set(name, channel);
  }

  function remove(group, name) {
    const channel = group.channels.get(name) ?? group.tails.get(name);
    if (!channel) return;
    group.channels.delete(name);
    group.tails.delete(name);
    if (group.pending) discard(group.pending, name);
    const t = engine.now();
    let end = t;
    // Cross a join only if the next piece is already scheduled. A release
    // before the first start cancels the entire attack.
    if (group.began && t > group.start) for (const block of group.queue) {
      if (block.sources.has(name) && block.start <= end) end = Math.max(end, Math.min(block.end, t + release));
    }
    if (channel.track && !(channel.tail && t >= channel.tail.at)) write(channel, t, 0, end);
    for (const block of [...group.queue]) {
      const source = block.sources.get(name);
      if (!source) continue;
      source.onended = null;
      if (block.end > t) {
        if (block.start >= end) source.stop(t);
        else if (end < block.end) source.stop(end);
      }
      detach(group, block, name);
    }
  }

  function leave() {
    const group = session;
    if (!group) return;
    session = null;
    group.owner = null;
    group.pending?.cancel?.();
    for (const name of [...group.channels.keys(), ...group.tails.keys()]) remove(group, name);
    group.pending = null;
    group.queue.length = 0;
  }

  function commit(group, batch) {
    if (group !== session || group.pending !== batch || group.warming) return;
    if ([...batch.jobs.values()].some(job => !job.done)) return;
    batch.cancel?.();
    group.pending = null;
    if (!group.channels.size) return;

    const time = engine.now();
    const start = group.end >= time + .02 ? group.end : time + .05;
    const block = { start, end: start + frames[batch.index] / rate, sources: new Map() };
    group.queue.push(block);
    group.end = block.end;
    group.index = (batch.index + 1) % frames.length;
    if (!group.began) group.start = start;
    for (const [name, job] of batch.jobs) {
      const channel = group.channels.get(name);
      channel.track ??= engine.track();
      const source = channel.track.play(job.buffer, start);
      job.buffer = null;
      source.addEventListener('ended', job.release, { once: true });
      block.sources.set(name, source);
      source.onended = () => {
        if (group !== session) return;
        if (group.tails.get(name) === channel) group.tails.delete(name);
        if (detach(group, block, name)) pump(group);
      };
      if (!group.began) setLevel(channel, start, level(name, group.target));
    }
    batch.jobs.clear();
    group.began = true;
    pump(group);
  }

  function expire(group, batch) {
    if (group !== session || group.pending !== batch) return;
    for (const [name, job] of batch.jobs) if (!job.done) retire(group, name);
    commit(group, batch);
  }

  function arm(group, batch) {
    if (group.warming || batch.cancel) return;
    batch.deadline = deadlines.now + .75;
    batch.cancel = deadlines.at(batch.deadline, () => expire(group, batch));
  }

  // One pending batch at a time. The first batch can warm during the fight
  // without starting a source or spending the player's 750 ms wait.
  function pump(group) {
    if (group !== session || !engine.open || !group.channels.size || group.pending || group.queue.length >= 2) return;
    const batch = group.pending = { index: group.index, jobs: new Map(), deadline: Infinity };
    for (const name of group.channels.keys()) batch.jobs.set(name, { abort: new AbortController() });
    arm(group, batch);

    function ready(name, job, buffer) {
      // A promise may run before an overdue timer on the same turn.
      if (batch === group.pending && deadlines.now >= batch.deadline) expire(group, batch);
      job.done = true;
      if (group !== session || batch !== group.pending || batch.jobs.get(name) !== job) {
        job.release();
        return;
      }
      if (fits(buffer, batch.index)) job.buffer = buffer;
      else retire(group, name);
      commit(group, batch);
    }
    for (const [name, job] of batch.jobs) admit(job, () => {
      if (deadlines.now >= batch.deadline) {
        expire(group, batch);
        job.release();
        return;
      }
      let value;
      try { value = piece(name, batch.index, job.abort.signal); }
      catch { value = null; }
      if (typeof value?.then === 'function') value.then(b => ready(name, job, b), () => ready(name, job, null));
      else ready(name, job, value);
    });
  }

  function open(owner, n, warming) {
    leave();
    session = { owner, tails: new Map(), channels: new Map(layers.slice(n).map(name => [name, {}])),
      warming, index: 0, queue: [], end: 0, began: false, target: 1 };
    return session;
  }

  function prime(owner) {
    if (!engine.open || session?.owner === owner) return;
    pump(open(owner, 0, true));
  }

  function set(owner, n, quiet) {
    if (!engine.open) return;
    const group = session?.owner === owner ? session : open(owner, n, false);
    group.warming = false;
    for (let i = 0; i < n; i++) remove(group, layers[i]);
    const target = quiet ? .45 : 1;
    if (group.target !== target) {
      group.target = target;
      if (group.began) for (const [name, channel] of [...group.channels, ...group.tails]) {
        setLevel(channel, Math.max(engine.now(), group.start), level(name, target));
      }
    }
    if (group.pending) {
      arm(group, group.pending);
      commit(group, group.pending);
    }
    pump(group);
  }
  return { prime, set, leave };
}
