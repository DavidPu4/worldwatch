import earth from '../../src/data/local_data/natural_earth/populated_places.json' with { type: 'json' };
import { COUNTRY_CENTRES } from '../../src/data/homeCountries.js';
import { foldName } from '../../src/data/cityIndex.js';
import { fnv1a } from '../../src/data/fnv1a.js';
import { countries } from '../../src/predictive/evidence.js';
import { areaAt } from './news/areas.js';
import { unescapeHtml, webLink } from './news/upstream.js';

// Resolve broad areas only. An article's city or country is context for the
// reader. The coordinates are always a map label, never a reported incident.
const normalize = (s) =>
  foldName(s)
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();
const nations = new Map(
  Object.entries(countries).map(([code, name]) => [normalize(name), code]),
);
for (const [key, code] of Object.entries({
  'dr congo': 'CD',
  'democratic republic of congo': 'CD',
  'democratic republic of the congo': 'CD',
  'republic of the congo': 'CG',
  'ivory coast': 'CI',
  britain: 'GB',
  turkey: 'TR',
  myanmar: 'MM',
  palestine: 'PS',
  'hong kong': 'HK',
  macau: 'MO',
  'czech republic': 'CZ',
}))
  nations.set(key, code);
for (const key of ['georgia', 'congo', 'jersey', 'chad', 'jordan'])
  nations.delete(key);

const cities = new Map();
for (const [name, lat, lon, rank, population] of earth.places) {
  if (rank > 3 || population < 10) continue;
  const key = normalize(name);
  if (
    nations.has(key) ||
    /^(jerusalem|victoria|jackson|georgetown|kingston|portland|salvador|new york|newcastle)$/.test(
      key,
    )
  )
    continue;
  cities.set(
    key,
    cities.has(key) ? null : { name: name.replace(/ +/g, ' '), lat, lon },
  );
}
// The New York label falls outside the simplified coastal outline.
const [, lat, lon] = earth.places.find(([name]) => name === 'New York');
cities.set('new york city', { name: 'New York City', lat, lon, code: 'US' });

function locate(title) {
  // A location qualifier can change the country entirely. Never silently
  // choose the more populous namesake when a different region is named.
  if (
    /\b(?:Paris,? Texas|London,? Ontario|Athens,? Georgia|Portland,? Maine|Rome,? Georgia)\b/i.test(
      title,
    )
  )
    return null;
  const clean = title
    .replace(
      /\b(?:Air India|Bank of America|New York Times|South China Sea|Paris Agreement|Washington Post)\b/gi,
      ' ',
    )
    .replace(/\bU\.?S\.?(?:A\b|\b)/g, 'United States')
    .replace(/\bU\.?K\b/g, 'United Kingdom')
    .replace(/\bUAE\b/g, 'United Arab Emirates')
    .replace(/\bDRC\b/g, 'DR Congo');
  const words = clean.match(/[\p{L}\p{N}]+/gu) ?? [];
  const hits = [];
  for (let i = 0; i < words.length; i++) {
    if (!/^\p{Lu}/u.test(words[i])) continue;
    for (let end = Math.min(i + 5, words.length); end > i; end--) {
      const key = normalize(words.slice(i, end).join(' '));
      const city = cities.get(key);
      if (!nations.has(key) && !city) continue;
      const before = words.slice(Math.max(0, i - 5), i).join(' ');
      const explicit =
        /\b(?:in|across|near|outside|throughout|hits?|strikes?|rocks?)(?: the)?(?: northern| southern| eastern| western| central| coastal)?(?: (?:city|town|capital) of)?$/i.test(
          before,
        ) ||
        (hits.at(-1)?.explicit && /\b(?:and|or)$/i.test(before));
      const code =
        nations.get(key) ?? city.code ?? areaAt(city.lat, city.lon)?.code;
      if (countries[code] && COUNTRY_CENTRES[code])
        hits.push({
          code,
          city,
          explicit,
          topic: /\b(?:over|about|regarding|line on)$/i.test(before),
        });
      i = end - 1;
      break;
    }
  }
  const physical = hits.filter((h) => h.explicit);
  // A policy mentioned in an institutional appeal is not an incident there.
  if (!physical.length && /^(?:ICC|EU|UN|NATO|WHO|IMF)\b/i.test(title))
    return null;
  const choices = physical.length ? physical : hits.filter((h) => !h.topic);
  if (new Set(choices.map((h) => h.code)).size !== 1) return null;
  const { code } = choices[0];
  if (physical.length === 1 && physical[0].city) {
    const { name, lat, lon } = physical[0].city;
    return {
      code,
      place: name + ', ' + countries[code],
      lat,
      lon,
      precision: 'city',
    };
  }
  const [lat, lon] = COUNTRY_CENTRES[code];
  return { code, place: countries[code], lat, lon, precision: 'country' };
}

// Keep this a public-affairs digest. Omit tactical incidents and common
// non-news formats. Priority is an editorial heuristic, never an official alert.
const feature =
  /\?|\b(?:watch|explained|opinion|in pictures|news in brief|daily|podcast|as it happened|year in review|years? (?:on|ago|later|after)|anniversary|retrospective|obituary|football|olympic\w*|sports?|world cup|championship|tennis|cricket|celebrity|film|music|carnival)\b|^(?:how|why|what|who|where|when)\b/i;
const tactical =
  /\b(?:shoot\w*|gun\w*|shot|attack\w*|bomb\w*|airstrikes?|air strikes?|missiles?|drones?|rockets?|shelling|artillery|troops?|military|weapons?|raids?|hostages?|armed|forces|defen[cs]e|naval|nuclear|explosives?|security operation|targeting|rebel\w*|soldiers?|front ?line|fighting|outbreak of (?:civil )?war)\b/i;
const topics = [
  [
    'Disaster',
    /\b(?:earthquakes?|quakes?|tsunami|flood\w*|wildfires?|landslides?|hurricanes?|typhoons?|cyclones?|tornado\w*|volcan\w*|eruption|drought|heatwave|avalanche|storms?|trapped|evacuat\w*|rescue\w*|disasters?|mine explosion|planes? (?:crash\w*|collide\w*|clip))\b/i,
  ],
  [
    'Health',
    /\b(?:outbreak|epidemic|pandemic|famine|hunger|malnutrition|ebola|cholera|measles|dengue|influenza|flu|covid|mpox|vaccin\w*|public health|virus|health emergency)\b/i,
  ],
  [
    'Economy',
    /\b(?:inflation|prices|trade|tariffs?|gdp|interest rates?|oil|debt|budget|bankruptcy|recession|unemployment|banking|economic|economy|central bank|currency|jobs|markets?|sanctions)\b/i,
  ],
  [
    'Politics',
    /\b(?:elections?|parliament\w*|referendum|resign\w*|impeach\w*|prime minister|premier|government|president\w*|court|law|bill|votes?|protests?|coup|amnesty|pardons?|summit|g20|g7|ambassador|peace talks|ceasefire|treaty|diploma\w*)\b/i,
  ],
  [
    'World',
    /\b(?:emergency|displace\w*|humanitarian|refugees?|migration|crisis|blackout|power outage|human rights|aid|truce|food insecurity|mass arrests?|political prisoners|investigation|internet forum|cyberattack)\b/i,
  ],
];
const urgent =
  /\b(?:state of emergency|declares? (?:a |an )?(?:national |public health )?emergency|tsunami warning|evacuation orders?|ordered to evacuate|trapped (?:miners|underground)|miners trapped|search for survivors)\b/i;
const major =
  /\b(?:deadly|kills|death toll|displaces|thousands|million (?:people|children)|outbreak|famine|earthquake|eruption|massive|evacuat\w*|ceasefire|resigns?|coup|wins? (?:the )?election|landmark ruling|political prisoners|amnesty|pardons? .*1,000|trade deal|default|recession|tariffs|emergency|peace agreement)\b/i;

export function parseWorldNews(feed, text, now) {
  if (!/<rss\b/i.test(text) || !text.includes('</channel>'))
    throw new Error('Invalid news feed');
  const reports = [];
  for (const chunk of text.split('<item>').slice(1, 101)) {
    const item = chunk.split('</item>', 1)[0];
    const read = (field) =>
      unescapeHtml(
        new RegExp('<' + field + '>([\\s\\S]*?)</' + field + '>')
          .exec(item)?.[1]
          ?.trim()
          .replace(/^<!\[CDATA\[([\s\S]*)\]\]>$/, '$1'),
      );
    const title = read('title').replace(/^🔴\s*/, '');
    const time = Date.parse(read('pubDate'));
    if (
      !title ||
      title.length > 320 ||
      /[<>]/.test(title) ||
      feature.test(title) ||
      tactical.test(title) ||
      !(time <= now && time >= now - 72 * 3600_000)
    )
      continue;
    const link = webLink(read('link'));
    if (!link || link.length > 2048) continue;
    const article = new URL(link);
    if (
      !feed.hosts.includes(article.host) ||
      article.pathname === '/' ||
      /\/(?:sport|video|videos|tv-shows|film|live|commentisfree|opinion|culture)\//.test(
        article.pathname,
      )
    )
      continue;
    if (article.host === 'news.un.org')
      article.pathname = article.pathname.replace(/^\/feed\/view\//, '/');
    article.hash = article.search = '';
    const url = article.href;
    const category = topics.find(([, pattern]) => pattern.test(title))?.[0];
    if (!category) continue;
    let location = locate(title);
    if (!location) continue;
    // A short RSS summary can narrow a national disaster or health headline
    // to one city in the same country. Never keep the summary or load articles.
    if (
      location.precision === 'country' &&
      (category === 'Disaster' || category === 'Health')
    ) {
      const summary = read('description')
        .slice(0, 512)
        .replace(/<[^>]*>/g, ' ');
      const detail = !tactical.test(summary) && locate(summary);
      if (detail?.precision === 'city' && detail.code === location.code)
        location = detail;
    }
    const priority =
      urgent.test(title) &&
      now - time < 6 * 3600_000 &&
      !/\b(?:no|lifts?|lifted|expires?|ended|cancelled|withdrawn|rescued|drill|hoax|false|test)\b/i.test(
        title,
      )
        ? 3
        : major.test(title) || urgent.test(title)
          ? 2
          : 1;
    reports.push({
      id: 'world-' + fnv1a(url).toString(36),
      title,
      url,
      publisher: feed.name,
      time,
      ...location,
      category,
      priority,
    });
  }
  return reports;
}

export const worldNewsFeeds = [
  {
    name: 'BBC World',
    url: 'https://feeds.bbci.co.uk/news/world/rss.xml',
    hosts: ['www.bbc.co.uk', 'www.bbc.com'],
  },
  {
    name: 'France 24',
    url: 'https://www.france24.com/en/rss',
    hosts: ['www.france24.com'],
    minIntervalMs: 300_000,
  },
  {
    name: 'NPR World',
    url: 'https://feeds.npr.org/1004/rss.xml',
    hosts: ['www.npr.org'],
    minIntervalMs: 300_000,
  },
  {
    name: 'The Guardian',
    url: 'https://www.theguardian.com/world/rss',
    hosts: ['www.theguardian.com'],
  },
  {
    name: 'UN News',
    url: 'https://news.un.org/feed/subscribe/en/news/all/rss.xml',
    hosts: ['news.un.org'],
  },
].map((feed) => ({
  name: feed.name,
  url: feed.url,
  minIntervalMs: feed.minIntervalMs ?? 60_000,
  parse: (text, nowMs = Date.now()) => parseWorldNews(feed, text, nowMs),
}));
