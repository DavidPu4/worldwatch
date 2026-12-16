import {
  countries,
  evidencePath,
  indicators,
} from '../../src/predictive/evidence.js';
import {
  coalesceProxyRequest,
  discardBody,
  readResponseTextCapped,
} from './common/http.js';
import { clientKey, makeRateLimiter } from './common/rate-limit.js';
import { sameSiteGated } from './common/same-site.js';
import { unescapeHtml } from './news/upstream.js';

const DAY = 86_400_000;
const labels = { growth: 'GDP growth', trade: 'Trade', inflation: 'Inflation' };

// The compact country index outlives the response. One read of each WDI
// series supplies every country for a day, even when switching rapidly.
function annualIndex(text, id, now) {
  const [meta, rows] = JSON.parse(text);
  if (meta?.pages !== 1 || !Array.isArray(rows))
    throw new Error('Incomplete WDI response');
  const last = new Date(now).getUTCFullYear() - 1;
  const byCountry = new Map();
  for (const row of rows) {
    const code = row?.country?.id;
    const year = Number(row?.date);
    if (
      row?.indicator?.id !== id ||
      !Object.hasOwn(countries, code) ||
      !Number.isInteger(year) ||
      year < 1960 ||
      year > last ||
      !Number.isFinite(row.value)
    )
      continue;
    if (!byCountry.has(code)) byCountry.set(code, []);
    byCountry.get(code).push({ year, value: row.value });
  }
  if (!byCountry.size) throw new Error('Empty WDI response');
  for (const points of byCountry.values())
    points.sort((a, b) => a.year - b.year);
  return byCountry;
}

// Personal RSS reader. Return short title metadata and a link only. Do not
// evaluate XML entities, fetch article URLs, or pass feed content to a model.
function recentHeadlines(text, now) {
  if (!text.includes('<rss ')) throw new Error('Feed unavailable');
  const items = [];
  const seen = new Set();
  for (const chunk of text.split('<item>').slice(1, 101)) {
    const item = chunk.split('</item>', 1)[0];
    const published = Date.parse(/<pubDate>([^<]+)<\/pubDate>/.exec(item)?.[1]);
    if (!(published <= now && published >= now - 14 * DAY)) continue;
    const url = unescapeHtml(/<link>([^<]+)<\/link>/.exec(item)?.[1]);
    if (
      !/^https:\/\/news\.google\.com\/rss\/articles\/[\w-]{1,2048}(?:\?oc=\d+)?$/.test(
        url,
      )
    )
      continue;
    const publisher = unescapeHtml(
      /<source\b[^>]*>([^<]+)<\/source>/.exec(item)?.[1],
    );
    let title = unescapeHtml(/<title>([^<]+)<\/title>/.exec(item)?.[1]);
    const suffix = ' - ' + publisher;
    if (title.endsWith(suffix)) title = title.slice(0, -suffix.length);
    if (
      !title ||
      !publisher ||
      /[<>]/.test(title + publisher) ||
      seen.has(title)
    )
      continue;
    seen.add(title);
    items.push({
      title: title.slice(0, 300),
      publisher: publisher.slice(0, 90),
      url,
      date: new Date(published).toISOString(),
    });
  }
  return items.sort((a, b) => b.date.localeCompare(a.date)).slice(0, 5);
}

export function predictiveEvidenceProxy({
  fetchImpl = globalThis.fetch,
  now = Date.now,
} = {}) {
  const cache = new Map();
  const pending = new Map();
  const allow = makeRateLimiter({ windowMs: 60_000, max: 40, globalMax: 100 });

  function cached(key, ttl, url, cap, parse) {
    const previous = cache.get(key);
    if (previous?.until > now()) return previous;
    return coalesceProxyRequest(pending, key, async () => {
      let entry;
      try {
        const signal = AbortSignal.timeout(10_000);
        const response = await fetchImpl(url, { redirect: 'error', signal });
        if (!response.ok) {
          await discardBody(response);
          throw new Error('Upstream unavailable');
        }
        const value = parse(
          await readResponseTextCapped(response, cap, signal),
        );
        entry = { value, at: now(), until: now() + ttl };
      } catch {
        entry = { at: now(), until: now() + 30_000 };
      }
      cache.set(key, entry);
      return entry;
    }).promise;
  }

  async function report(code) {
    const country = countries[code];
    const q = encodeURIComponent(`"${country}" (economy OR trade) when:14d`);
    const feed = `https://news.google.com/rss/search?q=${q}&hl=en-US&gl=US&ceid=US:en`;
    const fields = Object.entries(indicators);
    const [news, ...indices] = await Promise.all([
      cached(code, 15 * 60_000, feed, 1024 * 1024, (s) =>
        recentHeadlines(s, now()),
      ),
      ...fields.map(([name, id]) =>
        cached(
          name,
          DAY,
          `https://api.worldbank.org/v2/country/all/indicator/${id}?format=json&per_page=20000`,
          6 * 1024 * 1024,
          (s) => annualIndex(s, id, now()),
        ),
      ),
    ]);
    const errors = [];
    const result = {
      country,
      code,
      headlines: news.value ?? [],
      fetchedAt: new Date(news.at).toISOString(),
      errors,
    };
    if (!result.headlines.length)
      errors.push(
        news.value
          ? 'No matching headlines in the past 14 days.'
          : 'Google News RSS unavailable.',
      );
    fields.forEach(([name], i) => {
      const index = indices[i].value;
      result[name] = index?.get(code) ?? [];
      if (!result[name].length)
        errors.push(
          index
            ? `${labels[name]} missing for ${country} in World Bank data.`
            : `${labels[name]} unavailable from the World Bank.`,
        );
    });
    return result;
  }

  const handle = sameSiteGated(async (req, res) => {
    const json = (status, body) => {
      if (res.destroyed) return;
      res.statusCode = status;
      res.setHeader('Content-Type', 'application/json');
      res.setHeader('Cache-Control', 'no-store');
      res.end(JSON.stringify(body));
    };
    if (req.method !== 'GET') return json(405, { error: 'GET only' });
    const code = /^\/?\?code=([A-Z]{2})$/.exec(req.url)?.[1];
    if (!Object.hasOwn(countries, code))
      return json(400, { error: 'Unsupported country' });
    if (!allow(clientKey(req)))
      return json(429, { error: 'Retry in a minute' });
    try {
      return json(200, await report(code));
    } catch {
      return json(502, { error: 'Evidence unavailable' });
    }
  });
  const mount = ({ middlewares }) => {
    middlewares.use(evidencePath, handle);
  };
  return {
    name: 'predictive-evidence',
    configureServer: mount,
    configurePreviewServer: mount,
  };
}
