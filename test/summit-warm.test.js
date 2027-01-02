import assert from 'node:assert/strict';
import test from 'node:test';
import { Group, Mesh } from 'three';
import { warmVillage } from '../src/view/stages/summit/warm-village.js';

function village() {
  const group = new Group(), rigs = [], stands = [new Mesh(), new Mesh(), new Mesh()];
  new Group().add(group);
  group.add(new Mesh(), ...stands);
  function arrive() {
    const stand = stands[rigs.length], model = new Group().add(new Mesh());
    group.add(model);
    stand.visible = false;
    rigs.push({ model, stand });
    return { model, stand };
  }
  return { own: { group, people: { rigs } }, arrive };
}

function game(step = 'epilogue') {
  return { level: 'isle', part: 'hearth', tale: { phase: 'temple' }, parts: { summit: { step } } };
}

function fixture({ khr = true, work = async () => true } = {}) {
  const current = { picture: village(), owner: { live: true } }, calls = [];
  const plain = new Mesh(), supper = new Group();
  plain.visible = false;
  const queue = warmVillage({
    owner: () => current.owner, parallel: () => khr,
    warmUp(meshes, frame, ticket) {
      calls.push({ meshes, ticket });
      return work(ticket);
    }
  }, () => current.picture, plain, supper, async () => {});
  return { ...queue, current, calls, plain, supper, ...current.picture, group: current.picture.own.group };
}

test('cold titles can draw immediately, then each late villager replaces just its own stone', async () => {
  const q = fixture(), run = game('credits');
  const work = q.update(run, true);
  assert.ok(q.plain.visible && !q.group.visible);
  await work;
  assert.ok(q.plain.visible, 'only a picture reveals the finished village');
  q.update(run, true);
  assert.ok(!q.plain.visible && q.group.visible);
  for (let n = 0; n < 3; n++) {
    const { model, stand } = q.arrive();
    const work = q.update(run, true);
    assert.ok(!model.visible && stand.visible && q.group.visible);
    await work;
    q.update(run, true);
    assert.ok(model.visible && !stand.visible);
  }
  assert.deepEqual(q.calls.map(c => c.meshes.length), [4, 1, 1, 1]);
  assert.ok(q.calls.every(c => c.ticket.omit === q.supper && c.ticket.batch === 3));
  q.stop();
  await q.update(game(), false);
  assert.equal(q.calls.length, 4, 'same picture already warm');
  assert.ok(q.group.visible && q.own.people.rigs.every(r => r.model.visible && !r.stand.visible));
});

for (const exit of ['free', 'reset', 'replace', 'hide', 'dispose', 'new owner']) {
  test('cancel title warm-up on ' + exit, async () => {
    const began = Promise.withResolvers(), resume = Promise.withResolvers();
    const q = fixture({ work: async ticket => { began.resolve(ticket); await resume.promise; return true; } });
    const run = game(), { stand, model } = q.arrive();
    const pending = q.update(run, false), ticket = await began.promise;
    run.parts.summit.step = 'credits';
    q.update(run, true);
    assert.ok(ticket.live && !model.visible && stand.visible);
    if (exit === 'free') {
      run.part = 'meadow';
      run.stepName = 'free';
      q.update(run, true);
      assert.ok(q.group.visible && !q.plain.visible && model.visible && !stand.visible);
    } else if (exit === 'reset') {
      q.stop();
      assert.ok(q.group.visible && model.visible && !stand.visible);
      q.update(game('credits'), true);
    } else if (exit === 'replace') {
      q.group.removeFromParent();
      q.current.picture = village();
      q.update(run, true);
    } else if (exit === 'hide') {
      q.current.picture.hidden = true;
      q.update(run, true);
      assert.ok(q.plain.visible && !q.group.visible && model.visible && !stand.visible);
      q.current.picture.hidden = false;
      q.update(run, true);
    } else if (exit === 'dispose') {
      q.current.owner.live = false;
      q.stop();
    } else {
      q.current.owner = { live: true };
      q.update(run, true);
    }
    assert.ok(!ticket.live);
    resume.resolve();
    await pending;
    assert.equal(q.calls.length, { free: 1, dispose: 1, reset: 3, replace: 2, hide: 3, 'new owner': 3 }[exit]);
    assert.ok(!ticket.live);
    q.stop();
  });
}

for (const khr of [false, true]) {
  test('keep the village already on screen, independently of title readiness, KHR ' + khr, async () => {
    const q = fixture({ khr }), { model, stand } = q.arrive();
    q.update({ ...game(), tale: { phase: 'free' } }, true);
    assert.equal(q.calls.length, 0);
    const work = q.update(game('credits'), true);
    assert.ok(q.group.visible && !q.plain.visible && model.visible && !stand.visible);
    await work;
    assert.equal(q.calls.length, khr ? 2 : 0);
  });
}

test('cold titles without parallel compilation keep the simple picture only until exit', async () => {
  const q = fixture({ khr: false }), { model, stand } = q.arrive(), run = game('credits');
  await q.update(run, true);
  assert.ok(!q.group.visible && q.plain.visible && !model.visible && stand.visible);
  run.tale.phase = 'free';
  q.update(run, true);
  assert.ok(q.group.visible && !q.plain.visible && model.visible && !stand.visible);
  assert.equal(q.calls.length, 0);
});

test('failed villager stays stone without hiding the houses or blocking the next arrival', async () => {
  let calls = 0;
  const q = fixture({ work: async () => {
    if (++calls === 2) throw Error('interrupted link');
    return true;
  } });
  const run = game(), first = q.arrive(), second = q.arrive();
  await q.update(run, false);
  run.parts.summit.step = 'credits';
  await q.update(run, true);
  assert.ok(q.group.visible && !q.plain.visible);
  assert.ok(first.stand.visible && !first.model.visible);
  assert.ok(second.model.visible && !second.stand.visible);
  q.stop();
  assert.ok(first.model.visible && !first.stand.visible);
  await q.update(game('credits'), true);
  assert.equal(calls, 4, 'only the interrupted villager needs another warm-up');
});
