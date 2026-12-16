import test from 'node:test';
import assert from 'node:assert/strict';
import { createConflictSource } from './source.js';

test('conflict snapshots use one same-origin route and preserve feed metadata', async () => {
  const snapshot = { checked: 123, events: [], sources: [{ state: 'live' }] };
  let calls = 0;
  const source = createConflictSource({
    fetchImpl: async (url, { signal, cache, redirect }) => {
      calls++;
      assert.equal(url, '/api/conflicts');
      assert.equal(signal.aborted, false);
      assert.equal(cache, 'no-store');
      assert.equal(redirect, 'error');
      return Response.json(snapshot);
    },
  });
  assert.equal(calls, 0);
  assert.deepEqual(await source.getSnapshot(), snapshot);
  assert.equal(calls, 1);
  await assert.rejects(source.getSnapshot({ signal: AbortSignal.abort() }), {
    name: 'AbortError',
  });
  assert.equal(calls, 1);
});

test('caller cancellation propagates to the active request', async () => {
  const controller = new AbortController();
  const source = createConflictSource({
    fetchImpl: (_, { signal }) =>
      new Promise((_, reject) =>
        signal.addEventListener('abort', () => reject(signal.reason), {
          once: true,
        }),
      ),
  });
  const pending = source.getSnapshot({ signal: controller.signal });
  controller.abort();
  await assert.rejects(pending, { name: 'AbortError' });
});

test('HTTP, oversized and malformed responses reject instead of clearing the map', async () => {
  const read = (response) =>
    createConflictSource({ fetchImpl: async () => response }).getSnapshot();
  await assert.rejects(read(new Response('', { status: 503 })), /HTTP 503/);
  await assert.rejects(read(new Response('not JSON')), SyntaxError);
  await assert.rejects(
    read(new Response('{}', { headers: { 'content-length': '99999999' } })),
    { code: 'RESPONSE_TOO_LARGE' },
  );
});
