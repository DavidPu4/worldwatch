import { parseWorldNews } from '../../server/providers/predictiveWorldNews.js';
import { conflictFeeds } from '../../server/providers/conflictReports.js';
import { readResponseTextCapped } from '../../src/sources/httpBody.js';
import { publicEvent } from './publicEvent.js';

// Only request feeds whose publishers allow direct cross-origin reading.
// The build-time snapshot covers additional sources when a browser cannot.
const abc = {
  name: 'ABC News',
  hosts: ['abcnews.com', 'abcnews.go.com'],
  url: 'https://abcnews.com/abcnews/internationalheadlines',
};
const webFeeds = [
  { ...abc, kind: 'news', parse: (xml, now) => parseWorldNews(abc, xml, now) },
  ...conflictFeeds
    .filter((f) =>
      ['Kyiv Post', 'Rubryka', 'Yemen Monitor', 'Informator Dnipro'].includes(
        f.name,
      ),
    )
    .map((f) => ({ ...f, kind: 'conflict' })),
];
let pending,
  expires = 0;
export async function directReports(fetchImpl = fetch, now = Date.now()) {
  const results = await Promise.allSettled(
    webFeeds.map(async (feed) => {
      const signal = AbortSignal.timeout(9000);
      const res = await fetchImpl(feed.url, {
        signal,
        credentials: 'omit',
        referrerPolicy: 'no-referrer',
        redirect: 'error',
      });
      if (!res.ok) {
        void res.body?.cancel().catch(() => {});
        throw Error('Unavailable');
      }
      const xml = await readResponseTextCapped(res, 4 * 1024 * 1024, signal);
      return feed
        .parse(xml, now)
        .map((item) => publicEvent(item, feed.kind))
        .filter(Boolean);
    }),
  );
  return {
    count: results.filter((r) => r.status === 'fulfilled').length,
    events: results.flatMap((r) => r.value ?? []),
  };
}
export function pollHeadlines() {
  if (!pending || Date.now() >= expires) {
    expires = Date.now() + 180000;
    pending = directReports();
  }
  return pending;
}
export function combine(items, now) {
  const seen = new Set();
  return items.filter((e) => {
    if (
      !e ||
      seen.has(e.url) ||
      e.time <= now - (e.kind === 'news' ? 3 : 7) * 86400000
    )
      return false;
    seen.add(e.url);
    return true;
  });
}
