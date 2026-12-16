import {
  coalesceProxyRequest,
  discardBody,
  readResponseTextCapped,
} from './http.js';
import { clientKey, makeRateLimiter } from './rate-limit.js';
import { sameSiteGated } from './same-site.js';

// Reports published by different services use the same cache and expiry
// rules. Each endpoint has its own cache, rate limit and source list.
const minute = 60_000;
export function reportProxy({
  name,
  route,
  feeds,
  maxAgeMs,
  retain = false,
  sizeLimit = 2 * 1024 * 1024,
  userAgent,
  fetchImpl = globalThis.fetch,
  now = Date.now,
}) {
  const cache = new Map();
  const pending = new Map();
  const allow = makeRateLimiter({ windowMs: minute, max: 30, globalMax: 90 });
  async function read(feed) {
    const last = cache.get(feed.url);
    const ttl =
      last?.state === 'live' ? (feed.minIntervalMs ?? 55_000) : 55_000;
    if (
      last &&
      now() - last.checked < ttl &&
      (last.state !== 'cached' || now() - last.at < 60 * minute)
    )
      return last;
    return coalesceProxyRequest(pending, feed.url, async () => {
      const signal = AbortSignal.timeout(8000);
      const headers = {
        Accept:
          'application/rss+xml, application/geo+json, application/json, application/xml, text/xml, */*',
      };
      if (userAgent) headers['User-Agent'] = userAgent;
      if (last?.etag) headers['If-None-Match'] = last.etag;
      if (last?.modified) headers['If-Modified-Since'] = last.modified;
      let entry;
      try {
        if (feed.read) {
          // Stateful sources (e.g. an authorized bot inbox) manage edits and
          // retention internally. Never use their credentials as cache keys.
          const events = await feed.read({ fetchImpl, signal, now: now() });
          if (!Array.isArray(events)) throw new Error('Invalid feed');
          entry = { events, at: now(), state: 'live' };
        } else {
          const response = await fetchImpl(feed.url, {
            headers,
            redirect: 'error',
            signal,
          });
          if (response.status === 304 && last?.at) {
            entry = { ...last, at: now(), state: 'live' };
          } else {
            if (!response.ok) {
              await discardBody(response);
              throw new Error('Upstream error');
            }
            const body = await readResponseTextCapped(
              response,
              sizeLimit,
              signal,
            );
            let events = feed.parse(body, now());
            if (!Array.isArray(events)) throw new Error('Invalid feed');
            // Short RSS feeds rotate rapidly. Preserve earlier reports from
            // this session, replacing a story in place if the feed revises it.
            if (retain) {
              const stories = new Map(
                (last?.events ?? []).map((e) => [e.url, e]),
              );
              for (const event of events) stories.set(event.url, event);
              const at = now();
              events = [...stories.values()]
                .filter((e) => e.time <= at && e.time > at - maxAgeMs)
                .sort((a, b) => b.time - a.time)
                .slice(0, 120);
            }
            entry = {
              events,
              at: now(),
              state: 'live',
              etag: response.headers.get('etag'),
              modified: response.headers.get('last-modified'),
            };
          }
        }
      } catch {
        entry =
          last?.at && now() - last.at < 60 * minute
            ? { ...last, state: 'cached' }
            : { state: 'offline', events: [], at: null };
      }
      entry.checked = now();
      cache.set(feed.url, entry);
      return entry;
    }).promise;
  }
  const handle = sameSiteGated(async (req, res) => {
    function send(status, body) {
      if (res.destroyed) return;
      res.statusCode = status;
      res.setHeader('Cache-Control', 'no-store');
      res.setHeader('Content-Type', 'application/json; charset=utf-8');
      res.end(JSON.stringify(body));
    }
    if (req.method !== 'GET') return send(405, { error: 'GET only' });
    if (req.url && req.url !== '/')
      return send(400, { error: 'Unexpected parameters' });
    if (!allow(clientKey(req))) return send(429, { error: 'Retry later' });
    try {
      const reports = await Promise.all(feeds.map(read));
      const at = now();
      const sources = reports.map(({ state, at }, i) => ({
        name: feeds[i].name,
        state,
        at,
      }));
      const events = [];
      const keys = new Set();
      const candidates = reports
        .flatMap((x) => x.events)
        .filter(
          (e) =>
            e &&
            Number.isFinite(e.time) &&
            e.time > at - maxAgeMs &&
            e.time <= at &&
            Number.isFinite(e.lat) &&
            Number.isFinite(e.lon) &&
            Math.abs(e.lat) <= 90 &&
            Math.abs(e.lon) <= 180,
        )
        .sort((a, b) => b.time - a.time || b.priority - a.priority);
      // When a publisher also links to the original post, one card carries
      // both sources. A direct copy must not win just because it came later.
      const citations = new Set(
        candidates
          .filter((e) => e.telegramUrl && e.telegramUrl !== e.url)
          .map((e) => e.telegramUrl.toLowerCase()),
      );
      for (const event of candidates) {
        if (
          event.telegramUrl &&
          event.telegramUrl === event.url &&
          citations.has(event.telegramUrl.toLowerCase())
        )
          continue;
        const title = String(event.title)
          .toLowerCase()
          .replace(/[^\p{L}\p{N}]/gu, '');
        const ids = ['id-' + event.id, 'url-' + event.url];
        if (event.telegramUrl)
          ids.push('tg-' + event.telegramUrl.toLowerCase());
        if (event.headlineKey) ids.push('local-' + event.headlineKey);
        else if (
          event.precision !== 'point' &&
          event.precision !== 'area' &&
          title
        )
          ids.push('title-' + title);
        const seen = ids.some((x) => keys.has(x));
        ids.forEach((x) => keys.add(x));
        if (seen) continue;
        events.push(event);
        if (events.length >= 120) break;
      }
      send(200, {
        events,
        sources,
        checked: Math.max(...reports.map((x) => x.checked)),
      });
    } catch {
      send(502, { error: 'News temporarily unavailable' });
    }
  });
  const mount = ({ middlewares }) => {
    middlewares.use(route, handle);
  };
  return {
    name,
    configureServer: mount,
    configurePreviewServer: mount,
  };
}
