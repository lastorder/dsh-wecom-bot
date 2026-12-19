import assert from 'node:assert/strict';
import { test } from 'node:test';
import { contextUsageOf } from '../dist/host/catalog.js';
import { createContextService } from '../dist/host/contexts.js';

const baseline = contextPressure => ({ kind: 'sequenced', asOfSeq: 3, values: { contextPressure } });

function service(projections, extra = {}) {
  const reads = [];
  let clock = 1000;
  const contexts = createContextService({
    sessionController: () => (projections ? { async projections(request) { reads.push(request.sessionId); return projections(request); } } : undefined),
    now: () => clock,
    ...extra,
  });
  return { contexts, reads, tick: ms => { clock += ms; } };
}

test('one contextPressure value: the projected size against the window, else the last sample', () => {
  assert.deepEqual(contextUsageOf({ projectedTokens: 13_500, pressureTokens: 12_000, contextWindow: 200_000 }), { used: 13_500, window: 200_000 });
  assert.deepEqual(contextUsageOf({ pressureTokens: 900 }), { used: 900 });
  assert.equal(contextUsageOf({ contextWindow: 1000 }), undefined, 'a window alone says nothing about occupancy');
  assert.equal(contextUsageOf(null), undefined);
  assert.equal(contextUsageOf('x'), undefined);
});

test('a Session whose list summary carries no occupancy is read from its own projection baseline', async () => {
  const { contexts, reads } = service(() => baseline({ projectedTokens: 12_300, contextWindow: 128_000 }));
  assert.deepEqual(await contexts.read('s1'), { used: 12_300, window: 128_000 });
  assert.deepEqual(reads, ['s1']);
});

test('a value the list already carried is used as is and nothing is requested', async () => {
  const { contexts, reads } = service(() => baseline({ projectedTokens: 1 }));
  assert.deepEqual(await contexts.read('s1', { used: 5, window: 10 }), { used: 5, window: 10 });
  assert.deepEqual(reads, []);
});

test('reads are cached briefly, shared while in flight, and forgotten on invalidate', async () => {
  const { contexts, reads, tick } = service(() => baseline({ projectedTokens: 7 }), { ttlMs: 5000 });
  await Promise.all([contexts.read('s1'), contexts.read('s1'), contexts.read('s1')]);
  assert.deepEqual(reads, ['s1'], 'concurrent callers share one request');
  await contexts.read('s1');
  assert.deepEqual(reads, ['s1'], 'a second read inside the ttl is cached');
  tick(5001);
  await contexts.read('s1');
  assert.deepEqual(reads, ['s1', 's1'], 'it is read again once the ttl passed');
  contexts.invalidate();
  await contexts.read('s1');
  assert.equal(reads.length, 3);
});

test('a failed, empty or unavailable read reports no value instead of breaking the view', async () => {
  const warnings = [];
  const failing = service(() => { throw new Error('boom'); }, { log: { warn: message => warnings.push(message) } });
  assert.equal(await failing.contexts.read('s1'), undefined);
  assert.equal(await failing.contexts.read('s2'), undefined);
  assert.equal(warnings.length, 1, 'the cause is logged once, not on every poll');
  assert.match(warnings[0], /boom/);
  assert.equal(await service(() => null).contexts.read('s1'), undefined, 'an absent Session');
  assert.equal(await service(() => ({ kind: 'migration-required', values: {} })).contexts.read('s1'), undefined);
  assert.equal(await service(undefined).contexts.read('s1'), undefined, 'no projections method on this host');
});

test('a member row (provisioner.describe) shows the occupancy DSH no longer lists', async () => {
  const { createSessionProvisioner } = await import('../dist/host/sessions.js');
  const { buildCatalog } = await import('../dist/host/catalog.js');
  // A 0.2.2-style list row: title, but no contextPressure.
  const catalog = buildCatalog([{ sessionId: 's1', updatedAt: 1, running: false, blank: false, cwd: '/w', projections: { values: { title: '会话' } } }], undefined);
  const { contexts } = service(() => baseline({ projectedTokens: 12_300, contextWindow: 128_000 }));
  const options = {
    sessionController: {}, models: {}, workspaces: {}, bindings: {}, bindingKey: () => '', catalogs: { async load() { return catalog; }, invalidate() {} },
  };
  const without = await createSessionProvisioner(options).describe('s1');
  assert.equal(without.context, undefined, 'the list alone has nothing to show');
  const described = await createSessionProvisioner({ ...options, contexts }).describe('s1');
  assert.deepEqual(described.context, { used: 12_300, window: 128_000 });
});

test('a read that comes back without occupancy leaves one line of evidence in the journal', async () => {
  const written = [];
  const { contexts } = service(() => ({ kind: 'sequenced', asOfSeq: 1, values: { title: 'x', modelSelection: {} } }), {
    journal: { write: record => written.push(record) },
  });
  assert.equal(await contexts.read('s1'), undefined);
  contexts.invalidate();
  assert.equal(await contexts.read('s1'), undefined);
  assert.equal(written.length, 1, 'once per Session, not on every poll');
  assert.equal(written[0].event, 'context.read.empty');
  assert.deepEqual(written[0].keys, ['title', 'modelSelection']);
  assert.equal(written[0].contextPressure, 'absent');
});
