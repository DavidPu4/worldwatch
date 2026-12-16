// Build-time RSS snapshot. Only the JSON file belongs on the public site.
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

// The existing parsers already check publisher hosts, publication times,
// topic, and location. Keep only brief, public headlines and coarse labels.
const exclude =
  /[<>\p{Cc}\p{Cf}°]|https?:|www\.|\b(?:military|drones?|missiles?|weapons?|troops?|munitions?|armed|soldiers?|artillery|front[ -]?lines?|deploy\w*|airfields?|coordinates?|checkpoints?|supply lines?|barracks|battalions?|submarines?|brigades?|radars?|rockets?|detonat\w*|ammunition|explosives?|bombs?|rifles?|tanks?|jets?|gun\w*|firing positions?|air defenses?|intercept\w*)\b/iu;

function publicEvent(report, kind) {
  const { id, title, url, publisher, place, lat, lon, time, precision } =
    report;
  if (
    (!['city', 'region'].includes(precision) &&
      !(kind === 'news' && precision === 'country')) ||
    title.length > 180 ||
    title.split(/\s+/).length > 24 ||
    exclude.test(title) ||
    !url.startsWith('https://') ||
    !Number.isFinite(lat) ||
    !Number.isFinite(lon) ||
    Math.abs(lat) > 90 ||
    Math.abs(lon) > 180
  )
    return null;
  // Never spread a full report here. Summaries, citations and metadata
  // belong to the local client, not a redistributed data file.
  return {
    id,
    title,
    url,
    publisher,
    place,
    lat: Number(lat.toFixed(2)),
    lon: Number(lon.toFixed(2)),
    time,
    kind,
    precision,
  };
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
