// Build-time RSS snapshot. Only the JSON file belongs on the public site.
import { publicEvent } from './publicEvent.js';
import { mkdir } from 'node:fs/promises';
import { join } from 'node:path';
import { conflictFeeds } from '../../server/providers/conflictReports.js';
import { worldNewsFeeds } from '../../server/providers/predictiveWorldNews.js';
import {
  discardBody,
  readResponseTextCapped,
  writeJsonAtomic,
} from '../../server/providers/common/http.js';

const limit = 200;
const sources = new Map();
for (const [kind, feeds] of [
  ['conflict', conflictFeeds],
  ['news', worldNewsFeeds],
]) {
  for (const feed of feeds) {
    // Both lists use BBC World. Download its RSS once and use both parsers.
    if (!sources.has(feed.url)) sources.set(feed.url, []);
    sources.get(feed.url).push({ kind, parse: feed.parse });
  }
}

async function collect(url, parsers, fetchImpl, now) {
  const signal = AbortSignal.timeout(10_000);
  const response = await fetchImpl(url, {
    signal,
    redirect: 'error',
    credentials: 'omit',
    headers: {
      Accept: 'application/rss+xml, application/xml, text/xml',
      'User-Agent': 'Worldwatch/1.0 (public RSS reader)',
    },
  });
  if (!response.ok) {
    await discardBody(response);
    throw new Error('Feed unavailable');
  }
  const xml = await readResponseTextCapped(response, 4 * 1024 * 1024, signal);
  return parsers.flatMap(({ kind, parse }) =>
    parse(xml, now)
      .map((report) => publicEvent(report, kind))
      .filter(Boolean),
  );
}

export async function snapshot({ fetchImpl = fetch, now = Date.now() } = {}) {
  const candidates = [];
  const queue = [...sources];
  // An unavailable publisher must not prevent successful feeds from updating.
  while (queue.length) {
    const batch = await Promise.allSettled(
      queue
        .splice(0, 8)
        .map(([url, parsers]) => collect(url, parsers, fetchImpl, now)),
    );
    for (const result of batch)
      if (result.status === 'fulfilled') candidates.push(...result.value);
  }
  const counts = { news: 0, conflict: 0 };
  const seen = new Set();
  const events = [];
  for (const item of candidates.sort((a, b) => b.time - a.time)) {
    const title = item.title.toLowerCase().replace(/[^\p{L}\p{N}]/gu, '');
    if (counts[item.kind] >= limit || seen.has(item.url) || seen.has(title))
      continue;
    seen.add(item.url);
    seen.add(title);
    counts[item.kind]++;
    events.push(item);
  }
  if (!events.length)
    throw new Error('No eligible reports. Keep the last dated snapshot.');
  return { updatedAt: now, events };
}

if (import.meta.main) {
  const dir = process.argv[2];
  if (!dir || process.argv.length !== 3)
    throw new Error('Usage: node demo/data/snapshot.mjs <output-folder>');
  const result = await snapshot();
  await mkdir(dir, { recursive: true });
  await writeJsonAtomic(join(dir, 'reports.json'), result);
  const news = result.events.filter((e) => e.kind === 'news').length;
  console.log(
    new Date(result.updatedAt).toISOString(),
    news,
    'news,',
    result.events.length - news,
    'conflict reports',
  );
}
