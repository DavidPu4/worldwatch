import assert from 'node:assert/strict';
import test from 'node:test';
import { predictiveMonitorProxy } from './predictiveMonitor.js';

const start = Date.parse('2026-12-01T15:00:00Z');
const minute = 60_000;
const day = 1440 * minute;
const feed = (name, options) => ({
  name,
  url: 'https://example.test/' + name,
  parse: JSON.parse,
  ...options,
});
const wire = feed('wire');
const event = (id, fields) => ({
  id,
  url: 'https://example.test/story/' + id,
  title: 'Story ' + id,
  time: start,
  priority: 1,
  lat: 1,
  lon: 2,
  ...fields,
});

function harness(feeds, fetchImpl) {
  let clock = start;
  const calls = [];
  const plugin = predictiveMonitorProxy({
    feeds,
    fetchImpl: (url, options) => {
      calls.push({ url, options });
      return fetchImpl(url, options);
    },
    now: () => clock,
  });
  let handle;
  const middlewares = {
    use(path, middleware) {
      assert.equal(path, '/api/predictive/monitor');
      handle = middleware;
    },
  };
  plugin.configureServer({ middlewares });
  async function get({ method = 'GET', url = '/', headers } = {}) {
    const req = {
      url,
      method,
      headers: {
        host: 'localhost:4173',
        origin: 'http://localhost:4173',
        ...headers,
      },
      socket: { remoteAddress: '127.0.0.1' },
    };
    const res = {
      headers: {},
      setHeader(key, value) {
        this.headers[key.toLowerCase()] = value;
      },
      end(body) {
        this.body = JSON.parse(body);
      },
    };
    await handle(req, res);
    return res;
  }
  return {
    calls,
    get,
    setTime(offset) {
      clock = start + offset;
    },
    usePreview() {
      plugin.configurePreviewServer({ middlewares });
    },
  };
}

test('monitor rejects foreign origins, non-GET methods and parameters before fetching', async () => {
  const { get, calls, usePreview } = harness([wire], () => Response.json([]));
  for (const options of [
    { headers: { origin: 'https://foreign.example' } },
    { headers: { 'sec-fetch-site': 'cross-site', origin: undefined } },
    { headers: { 'x-forwarded-host': 'localhost' } },
  ])
    assert.equal((await get(options)).statusCode, 403);
  assert.equal((await get({ method: 'POST' })).statusCode, 405);
  assert.equal((await get({ url: '/?feed=other' })).statusCode, 400);
  usePreview();
  assert.equal((await get({ url: '/other' })).statusCode, 400);
  assert.equal(calls.length, 0);
  const res = await get();
  assert.equal(res.statusCode, 200);
  assert.equal(res.headers['cache-control'], 'no-store');
  assert.match(res.headers['content-type'], /^application\/json/);
});

test('parallel tabs share reads, honor each polling interval and revalidate conditionally', async () => {
  const slow = feed('slow', { minIntervalMs: 2 * minute });
  const modified = new Date(start - minute).toUTCString();
  const { get, calls, setTime } = harness([wire, slow], (url, { headers }) =>
    headers['If-None-Match']
      ? new Response(null, { status: 304 })
      : Response.json([event(url === wire.url ? 1 : 2)], {
          headers: { etag: '"v1"', 'last-modified': modified },
        }),
  );
  const [a, b] = await Promise.all([get(), get()]);
  assert.deepEqual(a.body, b.body);
  assert.equal(a.body.events.length, 2);
  assert.deepEqual(
    calls.map((x) => x.url),
    [wire.url, slow.url],
  );
  assert.ok(
    calls.every(
      ({ options }) => options.redirect === 'error' && options.signal,
    ),
  );
  setTime(54_999);
  assert.equal((await get()).body.checked, start);
  assert.equal(calls.length, 2);
  setTime(55_000);
  const refreshed = await get();
  assert.equal(calls.length, 3);
  assert.equal(calls[2].url, wire.url);
  assert.equal(calls[2].options.headers['If-None-Match'], '"v1"');
  assert.equal(calls[2].options.headers['If-Modified-Since'], modified);
  assert.deepEqual(refreshed.body.events, a.body.events);
  assert.equal(refreshed.body.checked, start + 55_000);
  assert.deepEqual(refreshed.body.sources, [
    { name: 'wire', state: 'live', at: start + 55_000 },
    { name: 'slow', state: 'live', at: start },
  ]);
  setTime(2 * minute);
  await get();
  assert.equal(calls.filter(({ url }) => url === slow.url).length, 2);
});

test('a failing source stays cached for under one hour and recovers independently', async () => {
  let round = 0;
  const { get, setTime } = harness([wire, feed('local')], (url) => {
    if (url !== wire.url) return Response.json([event('local' + round)]);
    if (round === 1) return new Response('', { status: 503 });
    if (round === 2) throw new Error('network failure');
    if (round === 3) return new Response('malformed');
    return Response.json([event('wire' + round)]);
  });
  await get();
  for (const [minutes, state, at, ids] of [
    [1, 'cached', start, ['wire0', 'local1']],
    [59.5, 'cached', start, ['wire0', 'local2']],
    // Expiry cuts short the retry interval only for the stale source.
    [60, 'offline', null, ['local2']],
    [61, 'live', start + 61 * minute, ['wire4', 'local4']],
  ]) {
    round++;
    setTime(minutes * minute);
    const { statusCode, body } = await get();
    assert.equal(statusCode, 200);
    assert.deepEqual(body.sources[0], { name: 'wire', state, at });
    assert.equal(body.sources[1].state, 'live');
    assert.deepEqual(
      body.events.map((e) => e.id),
      ids,
    );
  }
});

test('distinguishes failed feeds from empty live feeds', async () => {
  const { get } = harness(
    [wire, feed('oversize'), feed('bad'), feed('empty')],
    (url) => {
      if (url === wire.url) return new Response(null, { status: 304 });
      if (url.endsWith('/oversize'))
        return new Response('[]', { headers: { 'content-length': '3000000' } });
      if (url.endsWith('/bad')) return Response.json({ events: [] });
      return Response.json([]);
    },
  );
  const { body } = await get();
  assert.deepEqual(
    body.sources.map((e) => e.state),
    ['offline', 'offline', 'offline', 'live'],
  );
  assert.deepEqual(body.events, []);
});

test('merges by descending time then priority and deduplicates by id, url or normalized title', async () => {
  const first = event('first', { title: 'Montréal — Transit!', priority: 2 });
  const { get } = harness([wire, feed('other')], (url) =>
    Response.json(
      url === wire.url
        ? [
            event('old', { time: start - 1, priority: 8 }),
            event('second'),
            event('title', { title: 'MONTRÉAL transit' }),
            event('link', { url: first.url }),
            event('first', {
              title: 'Alternate headline',
              url: 'https://example.test/alias',
            }),
          ]
        : [first],
    ),
  );
  const { body } = await get();
  assert.deepEqual(
    body.events.map((e) => e.id),
    ['first', 'second', 'old'],
  );
  assert.equal(body.events[0].title, first.title);
});

test('distinct hazard events can have identical titles', async () => {
  const { get } = harness([feed('hazards')], () =>
    Response.json([
      event('one', { title: 'Earthquake', precision: 'point' }),
      event('two', { title: 'Earthquake', precision: 'point', lat: 4 }),
      event('three', { title: 'Flood', precision: 'area' }),
      event('four', { title: 'Flood', precision: 'area', lon: 8 }),
    ]),
  );
  assert.equal((await get()).body.events.length, 4);
});

test('enforces valid coordinates and a rolling 24-hour window even on cached reads', async () => {
  const { get, calls, setTime } = harness([wire], () =>
    Response.json([
      event('recent', { lat: -90, lon: 180 }),
      null,
      event('expiring', { time: start - day + 1 }),
      event('expired', { time: start - day }),
      event('future', { time: start + minute }),
      event('bad-time', { time: String(start) }),
      event('bad-lat', { lat: -90.1 }),
      event('bad-lon', { lon: 180.1 }),
      event('missing', { lon: null }),
      event('text', { lat: '0' }),
    ]),
  );
  assert.deepEqual(
    (await get()).body.events.map((e) => e.id),
    ['recent', 'expiring'],
  );
  setTime(1);
  assert.deepEqual(
    (await get()).body.events.map((e) => e.id),
    ['recent'],
  );
  assert.equal(calls.length, 1);
});

test('caps returned events after sorting and throttles excessive polling', async () => {
  const { get, calls } = harness([wire], () =>
    Response.json(
      Array.from({ length: 130 }, (_, id) =>
        event(id, { time: start - 130 + id }),
      ),
    ),
  );
  const { body } = await get();
  assert.equal(body.events.length, 120);
  assert.equal(body.events[0].id, 129);
  assert.equal(body.events.at(-1).id, 10);
  for (let i = 1; i < 30; i++) assert.equal((await get()).statusCode, 200);
  assert.equal((await get()).statusCode, 429);
  assert.equal(calls.length, 1);
});
