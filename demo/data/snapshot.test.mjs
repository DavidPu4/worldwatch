import assert from 'node:assert/strict';
import test from 'node:test';
import { snapshot } from './snapshot.mjs';
import { conflictFeeds } from '../../server/providers/conflictReports.js';
import { worldNewsFeeds } from '../../server/providers/predictiveWorldNews.js';

const now = Date.UTC(2026, 11, 16, 12);
const bbc = worldNewsFeeds.find((f) => f.name === 'BBC World');
const xml = (...items) =>
  '<rss><channel>' + items.join('') + '</channel></rss>';
function item(title, url, time = now) {
  return `<item><title>${title}</title><link>${url}</link>
    <pubDate>${new Date(time).toUTCString()}</pubDate>
    <description><![CDATA[<a href="https://t.me/public_news/123">Source</a>]]></description>
    </item>`;
}

test('uses the fixed RSS list once, even for a feed with two parsers', async () => {
  const requests = [];
  const feed = xml(
    item(
      'Climate summit in Nairobi',
      'https://www.bbc.com/news/kenya',
      now - 3000,
    ),
    item(
      'Attack in Kyiv damages homes',
      'https://www.bbc.com/news/kyiv?utm_source=test',
    ),
    item('US inflation slows', 'https://www.bbc.com/news/economy', now - 1000),
    item(
      'US inflation slows',
      'https://www.bbc.com/news/duplicate',
      now - 2000,
    ),
  );
  const { updatedAt, events } = await snapshot({
    now,
    fetchImpl: async (url, options) => {
      requests.push({ url, options });
      if (url === bbc.url) return new Response(feed);
      throw new Error('Another publisher is offline');
    },
  });
  assert.equal(updatedAt, now);
  const expected = new Set(
    [...conflictFeeds, ...worldNewsFeeds].map((f) => f.url),
  );
  assert.equal(requests.length, expected.size);
  assert.deepEqual(new Set(requests.map((r) => r.url)), expected);
  for (const { url, options } of requests) {
    assert.equal(new URL(url).protocol, 'https:');
    assert.equal(options.redirect, 'error');
    assert.equal(options.credentials, 'omit');
    assert.ok(options.signal instanceof AbortSignal);
  }
  assert.deepEqual(
    events.map((e) => [e.kind, e.precision, e.time]),
    [
      ['conflict', 'city', now],
      ['news', 'country', now - 1000],
      ['news', 'city', now - 3000],
    ],
  );
  assert.equal(events[0].url, 'https://www.bbc.com/news/kyiv');
  assert.equal(events[1].url, 'https://www.bbc.com/news/economy');
  assert.equal(events[2].place, 'Nairobi, Kenya');
  for (const event of events) {
    assert.deepEqual(Object.keys(event).sort(), [
      'id',
      'kind',
      'lat',
      'lon',
      'place',
      'precision',
      'publisher',
      'time',
      'title',
      'url',
    ]);
    assert.equal(event.publisher, 'BBC World');
  }
});

test('fails before writing if all feeds fail or all stories are ineligible', async () => {
  const feed = xml(
    item('US inflation slows', 'http://www.bbc.com/news/bad'),
    item('US inflation slows', 'https://example.org/news/other-host'),
    item('US inflation slows', 'https://www.bbc.com/news/future', now + 60000),
    item(
      'US inflation slows',
      'https://www.bbc.com/news/stale',
      now - 8 * 86400000,
    ),
    item('US inflation slows &#x202E; again', 'https://www.bbc.com/news/bidi'),
    item(
      'US inflation slows ' + 'again '.repeat(28),
      'https://www.bbc.com/news/long',
    ),
  );
  for (const fetchImpl of [
    async () => new Response('Unavailable', { status: 503 }),
    async () => new Response(feed),
    async () =>
      new Response(
        xml(item('US inflation slows', 'https://www.bbc.com/news/valid')),
        { headers: { 'Content-Length': '5000000' } },
      ),
  ])
    await assert.rejects(snapshot({ now, fetchImpl }), /No eligible reports/);
});

test('keeps the most recent 200 reports per kind', async () => {
  const source = conflictFeeds.find((f) => f.name === 'Ukrinform');
  const feed = xml(
    ...Array.from({ length: 208 }, (_, i) =>
      item(
        `Attack in Kyiv damages ${i + 1} homes`,
        new URL('/news/' + i, source.url),
        now - i * 1000,
      ),
    ),
  );
  const { events } = await snapshot({
    now,
    fetchImpl: async (url) => new Response(url === source.url ? feed : xml()),
  });
  assert.equal(events.length, 200);
  assert.equal(events.at(-1).time, now - 199000);
});
