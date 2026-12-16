import assert from 'node:assert/strict';
import test from 'node:test';
import { conflictProxy } from './conflicts.js';

test('conflict feed coalesces polls, keeps recent reports through RSS rotation and expires stale providers', async () => {
  const start = Date.parse('2026-12-14T19:00Z');
  let now = start,
    n = 0;
  const event = (id, time = now) => ({
    id,
    url: 'https://example.org/news/' + id,
    time,
    lat: 10,
    lon: 20,
    title: 'Report ' + id,
    priority: 1,
  });
  const wire = {
    name: 'Regional source',
    url: 'https://example.org/feed',
    minIntervalMs: 120_000,
    parse: JSON.parse,
  };
  const proxy = conflictProxy({
    feeds: [wire],
    now: () => now,
    fetchImpl: async () => {
      n++;
      if (n > 2) throw Error('Offline');
      const data =
        n === 1
          ? [
              event(1, start - 48 * 3600_000),
              event(2, start - 7 * 86400_000),
              event(3, start + 2000),
            ]
          : [event(4)];
      return Response.json(data);
    },
  });
  let handle;
  proxy.configureServer({
    middlewares: {
      use(route, fn) {
        assert.equal(route, '/api/conflicts');
        handle = fn;
      },
    },
  });
  async function read() {
    const req = {
      headers: { host: 'localhost:4173', origin: 'http://localhost:4173' },
      socket: { remoteAddress: '127.0.0.1' },
      method: 'GET',
      url: '/',
    };
    const res = {
      setHeader() {},
      end(value) {
        this.json = JSON.parse(value);
      },
    };
    await handle(req, res);
    assert.equal(res.statusCode, 200);
    return res.json;
  }
  const [first] = await Promise.all([read(), read()]);
  assert.equal(n, 1);
  assert.deepEqual(
    first.events.map((e) => e.id),
    [1],
  );
  now += 121000;
  const second = await read();
  assert.equal(n, 2);
  assert.deepEqual(
    second.events.map((e) => e.id),
    [4, 1],
  );
  now += 121000;
  assert.equal((await read()).sources[0].state, 'cached');
  now += 3600_000;
  const down = await read();
  assert.equal(down.sources[0].state, 'offline');
  assert.deepEqual(down.events, []);
});
