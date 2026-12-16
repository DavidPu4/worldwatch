import { test } from 'node:test';
import assert from 'node:assert/strict';
import { predictiveEvidenceProxy } from './predictiveEvidence.js';
import {
  countries,
  evidencePath,
  loadEvidence,
} from '../../src/predictive/evidence.js';

const when = Date.parse('2026-03-12T14:00:00Z');
const feedItem = (
  title,
  url = 'https://news.google.com/rss/articles/id?oc=5',
  date = when,
) =>
  `<item><title>${title} - Wire</title><link>${url}</link><source url="https://example.com">Wire</source><pubDate>${new Date(date).toUTCString()}</pubDate></item>`;
const feed = `<rss version="2.0"><channel>
  ${feedItem('Trade &amp; industry')}
  ${feedItem('Trade &amp; industry')}
  ${feedItem('Foreign', 'https://example.com/article')}
  ${feedItem('Active', 'javascript:alert(1)')}
  ${feedItem('&lt;script&gt;')}
  ${feedItem('Old', undefined, when - 15 * 86_400_000)}
  ${feedItem('Future', undefined, when + 86_400_000)}
</channel></rss>`;

function fixture(url) {
  const { hostname, pathname } = new URL(url);
  if (hostname === 'news.google.com') return new Response(feed);
  const indicator = { id: pathname.split('/').at(-1) };
  const row = (date, value, id = 'US') => ({
    country: { id },
    date,
    value,
    indicator,
  });
  return Response.json([
    { pages: 1 },
    [
      row('2024', 0),
      row('2023', null),
      row('2021', -2),
      row('2026', 1),
      row('2022', 9, 'CN'),
    ],
  ]);
}

function harness(fetchImpl = fixture, now = () => when) {
  let handler;
  const calls = [];
  const plugin = predictiveEvidenceProxy({
    now,
    fetchImpl: (url, options) => {
      calls.push({ url, options });
      return fetchImpl(url);
    },
  });
  plugin.configureServer({
    middlewares: {
      use(path, fn) {
        assert.equal(path, evidencePath);
        handler = fn;
      },
    },
  });
  async function request(url = '/?code=US', method = 'GET', extras = {}) {
    const req = { url, method, headers: { host: '127.0.0.1:4173', ...extras } };
    const res = {
      setHeader() {},
      end(text) {
        this.body = JSON.parse(text);
      },
    };
    await handler(req, res);
    return res;
  }
  return { request, calls };
}

test('filters RSS, validates and sorts observed annual data, shares WDI across countries', async () => {
  let t = when;
  const { request, calls } = harness(fixture, () => t);
  const [us, cn] = await Promise.all([
    request(),
    request('/?code=CN'),
    request(),
  ]);
  assert.equal(us.statusCode, 200);
  assert.deepEqual(us.body.errors, []);
  for (const key of ['growth', 'trade', 'inflation'])
    assert.deepEqual(us.body[key], [
      { year: 2021, value: -2 },
      { year: 2024, value: 0 },
    ]);
  assert.deepEqual(cn.body.trade, [{ year: 2022, value: 9 }]);
  assert.equal(us.body.headlines.length, 1);
  assert.equal(us.body.headlines[0].title, 'Trade & industry');
  assert.equal(us.body.headlines[0].publisher, 'Wire');
  assert.equal(calls.length, 5);
  assert.ok(calls.every(({ options }) => options.redirect === 'error'));
  await request();
  assert.equal(calls.length, 5);
  t += 16 * 60_000;
  await request();
  assert.equal(calls.length, 6);
  t += 86_400_000;
  await request();
  assert.equal(calls.length, 10);
});

test('discloses outages independently, preserves partial results, limits response sizes', async () => {
  const { request } = harness((url) => {
    if (url.includes('news.google.com'))
      return new Response(feed, { headers: { 'Content-Length': '99999999' } });
    if (url.includes('FP.CPI')) return new Response('', { status: 429 });
    return fixture(url);
  });
  const { body } = await request();
  assert.equal(body.growth.length, 2);
  assert.deepEqual(body.inflation, []);
  assert.deepEqual(body.headlines, []);
  assert.equal(body.errors.length, 2);
  const tw = await request('/?code=TW');
  assert.equal(tw.body.errors.length, 4);
  assert.match(tw.body.errors.join(' '), /missing for Taiwan/);
});

test('rejects invalid, ambiguous and cross-site requests before any fetch', async () => {
  const { request, calls } = harness();
  for (const url of [
    '/?code=ZZ',
    '/?code=US&code=CN',
    '/?code=__proto__',
    '/proxy?code=CN',
    '/?code=us',
  ])
    assert.equal((await request(url)).statusCode, 400);
  assert.equal((await request(undefined, 'POST')).statusCode, 405);
  assert.equal(
    (await request(undefined, 'GET', { 'sec-fetch-site': 'cross-site' }))
      .statusCode,
    403,
  );
  assert.equal(calls.length, 0);
});

test('client rejects bad codes, signals offline state and honours cancellation', async (t) => {
  assert.equal(Object.keys(countries).length, 249);
  const mock = t.mock.method(globalThis, 'fetch', async () => {
    throw new TypeError('offline');
  });
  await assert.rejects(loadEvidence('ZZ'), RangeError);
  assert.equal(mock.mock.callCount(), 0);
  const data = await loadEvidence('CN');
  assert.equal(data.fetchedAt, null);
  assert.equal(data.errors.length, 1);
  assert.deepEqual(data.trade, []);
  await assert.rejects(loadEvidence('CN', { signal: AbortSignal.abort() }), {
    name: 'AbortError',
  });
});
