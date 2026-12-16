import assert from 'node:assert/strict';
import test from 'node:test';
import { combine, directReports } from './direct.js';

test('Use only allowed links, tolerate a failed publisher and keep no private fields', async () => {
  const now = Date.UTC(2026, 11, 15);
  const xml = (url) =>
    '<item><title>Inflation falls in Japan</title><pubDate>' +
    new Date(now - 1000).toUTCString() +
    '</pubDate><link>' +
    url +
    '</link></item>';
  const report = await directReports(async (url, opts) => {
    assert.equal(opts.credentials, 'omit');
    assert.equal(opts.referrerPolicy, 'no-referrer');
    if (!url.startsWith('https://abcnews.com/'))
      return new Response(null, { status: 503 });
    return new Response(
      '<rss><channel>' +
        xml('https://abcnews.com/International/story') +
        xml('https://example.org/injected') +
        '</channel></rss>',
    );
  }, now);
  assert.equal(report.count, 1);
  assert.equal(report.events.length, 1);
  assert.equal(report.events[0].url, 'https://abcnews.com/International/story');
  assert.equal(report.events[0].place, 'Japan');
  assert.equal(report.events[0].precision, 'country');
});
test('Combined stories expire even if Pages has an older snapshot', () => {
  const day = 86400000,
    now = 20 * day;
  const news = { url: 'article', time: now - day, kind: 'news' };
  const conflict = { url: 'region', time: now - 6 * day, kind: 'conflict' };
  assert.deepEqual(
    combine([news, news, conflict, { ...news, time: 0, url: 'obsolete' }], now),
    [news, conflict],
  );
  assert.deepEqual(combine([news, conflict], now + 4 * day), []);
});
