import { fnv1a } from '../../src/data/fnv1a.js';
import { unescapeHtml, webLink } from './news/upstream.js';
import {
  resolveConflictPlace,
  resolveConflictPlaces,
} from './conflictPlaces.js';

const week = 7 * 86_400_000;

// Prefer publisher RSS channels with sustained English coverage of local impacts.
// A country hint disambiguates a place name. It never supplies a missing place.
const sources = [
  ['Ukrinform', 'https://www.ukrinform.net/rss/rubric-ato', 'UA'],
  ['Ukrainska Pravda', 'https://www.pravda.com.ua/eng/rss/view_news/', 'UA'],
  ['Kyiv Post', 'https://www.kyivpost.com/feed', 'UA'],
  [
    'The Kyiv Independent',
    'https://kyivindependent.com/news-archive/rss/',
    'UA',
  ],
  ['The Moscow Times', 'https://www.themoscowtimes.com/rss/news', 'RU'],
  [
    'Anadolu Middle East',
    'https://www.aa.com.tr/en/rss/default?cat=middle-east',
  ],
  ['Anadolu Africa', 'https://www.aa.com.tr/en/rss/default?cat=africa'],
  ['Radio Dabanga', 'https://www.dabangasudan.org/en/all-news/feed', 'SD'],
  ['IranWire', 'https://iranwire.com/en/feed/', 'IR'],
  ['Yemen Monitor', 'https://www.yemenmonitor.com/en/feed', 'YE'],
  [
    'The Guardian',
    'https://www.theguardian.com/world/palestinian-territories/rss',
  ],
  ['Middle East Monitor', 'https://www.middleeastmonitor.com/feed/'],
  ['Al Jazeera', 'https://www.aljazeera.com/xml/rss/all.xml'],
  ['Gwara Media', 'https://gwaramedia.com/en/feed/', 'UA'],
  ['Euromaidan Press', 'https://euromaidanpress.com/feed/', 'UA'],
  ['ZMINA', 'https://zmina.info/en/feed/', 'UA'],
  ['Kyiv24', 'https://kyiv24.news/feed', 'UA'],
  ['Nakypilo', 'https://nakypilo.ua/feed/', 'UA'],
  ['MOST Kherson', 'https://most.ks.ua/feed/', 'UA'],
  ['Informator Dnipro', 'https://dp.informator.ua/uk/rss', 'UA'],
  ['Ukrinform Regions', 'https://www.ukrinform.ua/rss/rubric-regions', 'UA'],
  ['Radio Svoboda', 'https://www.radiosvoboda.org/api/zrqiteuuir', 'UA'],
  ['Rubryka', 'https://rubryka.com/en/feed/', 'UA'],
  ['Darfur24', 'https://darfur24.com/en/feed/', 'SD'],
  ['Myanmar Now', 'https://myanmar-now.org/en/feed/', 'MM'],
  ['The Irrawaddy', 'https://www.irrawaddy.com/feed', 'MM'],
  ['Garowe Online', 'https://www.garoweonline.com/feed/en', 'SO'],
  ['BBC World', 'https://feeds.bbci.co.uk/news/world/rss.xml'],
];

const editorial =
  /\?|^(?:how|why|what|where|when|watch|live|explainer|analysis|opinion|war update)\b|\b(?:live updates?|live blog|briefing|roundup|recap|anniversary|in pictures|podcast|explained|fact check|interview|survived|recalled|aftermath|investigation|inquiry|protest note|condemn\w*|denie[sd]|vows?|threat\w*|demands?|urges?|calls? for|mourn\w*|fears?|warn\w*|suspects?|plans?|may|might|could|would|will|preparing|imminent|expected|possible|foiled|attempted|averted|prevented|announces?|social media|years? (?:ago|on|later)|last year|last month|since 20\d\d)\b/i;
const unrelated =
  /\b(?:workers?|union|rail|teachers?|doctors?|nationwide|general|labou?r|transport|transit) strikes?\b|\b(?:cyber\w*|hack\w*|heart attack|panic attack|hunger strikes?|industrial action|strikes? (?:deal|agreement)|go on strike|went on strike|attack on (?:press|speech|academic|freedom|democracy)|verbal attacks?|fans?|teams?|matches|clash of words|fighting (?:fire|disease|cancer|corruption)|wildlife|walkouts?|lightning|earthquakes?|floods?|storm\w*|weather|wildfires?|accidents?|collisions?|gas explosion|coal mine|malaria|poisoning|sports?|football|soccer|cricket|elections?|sanctions?|fraud|domestic violence|animal|shark)\b/i;
const operations =
  /\b(?:front[ -]?lines?|fronts?|sectors?|operations?|tactical|offensives?|counteroffensives?|battles?|advanc\w*|recaptur\w*|captur\w*|liberat\w*|encircl\w*|seiz\w*|retreat\w*|withdraw\w*|deploy\w*|movements?|reinforc\w*|regroup\w*|positions?|stationed|supply lines?|alerts?|sirens?|airspace|intercept\w*|shot down|shoot\w* down|downed|takeoff|take off|launch\w*|incoming|heading|en route|flying|radar\w*|defen[cs]e\w*)\b/i;
const combatants =
  /\b(?:military|armed forces|army|navy|guerrillas?|special forces|armed groups?|squads?|platoons?|snipers?|garrisons?|patrols?|naval|troops?|soldiers?|servicem[ae]n|generals?|command\w*|officers?|brigad\w*|battalions?|units?|regiments?|divisions?|squadrons?|operatives?|marines?|paratroopers?|mercenar\w*|fighters?|militants?|security personnel|RSF|IRGC|IDF|AFU|SBU|FSB|NATO|CENTCOM)\b/i;
const sensitiveLocation =
  /\b(?:bases?|outposts?|checkpoints?|camps?|bunkers?|barracks|train stations?|border crossings?|factories|warehouses?|silos?|power stations?|substations?|airfields?|airports?|depots?|refiner\w*|pipelines?|logistics|hangars?|warships?|tankers?|vessels?|ports?|strait|ship\w*|routes?|highways?|bridges?|streets?|avenues?|neighbou?rhoods?|coordinates?|\d+\s?(?:km|miles?|mm|metres?|meters?))\b|\d{1,3}\.\d{3,}|[°º]/i;
const technical =
  /\b(?:weapons?|ammunition|munitions?|explosives?|rockets?|missiles?|drones?|uavs?|fpv|projectiles?|ballistic|artillery|howitzers?|machine guns?|mines?|warplanes?|glide|mortar\w*|bombs?|landmines?|rifles?|grenades?|tanks?|jets?|aircraft|helicopters?|submarines?|nuclear|warheads?|hypersonic|long[ -]range|cruise|guided|double[ -]tap|shahed\w*|iskander\w*|zircon\w*|patriot\w*|himars|[a-z]{1,5}[-‑–]?\d{1,4}[a-z]?)\b/i;
const attack =
  /\b(?:attacks?|attacked|pounded|strikes?|struck|air[ -]?strikes?|air[ -]?raids?|shells?|shelled|shelling|bombing\w*|bombarded|bombardments?|raids?|raided|massacres?|gunfire|opens? fire|opened fire|under fire|police fire|israeli fire|russian fire)\b/i;
const clashes = /\b(?:clashes|clashed|fighting|unrest|sectarian violence)\b/i;
const impact =
  /\b(?:kill\w*|dead|deaths?|injur\w*|wound\w*|casualt\w*|hurt|civilian\w*|homeless|damag\w*|destroy\w*|destruction|fires?|blackouts?|power outages?|without (?:power|water|electricity|heating)|evacuat\w*|displac\w*|flee\w*|fled)\b/i;
const disruption =
  /\b(?:displac\w*|forced to flee|fleeing|evacuat\w*|blackouts?|power outages?|without (?:power|water|electricity|heating))\b/i;
const conflict =
  /\b(?:insecurity|violence|hostilities|conflict|war|unrest|siege|blockade|armed|protests?|occupation)\b/i;
const unsafeText = /[<>\u0000-\u001f\u202a-\u202e\u2066-\u2069]/;
const unsuitable = [
  unsafeText,
  editorial,
  unrelated,
  operations,
  combatants,
  sensitiveLocation,
];

const sentences = new Intl.Segmenter('en', { granularity: 'sentence' });
const detailExclusions =
  /https?:|www\.|\.\.\.|[“”"…;]|\b(?:separate|elsewhere|another incident|enemy|invaders?|terrorists?|genocid\w*|district|villages?|suburbs?|blocks?|addresses?|located|nearby|south of|north of|east of|west of|shelters?|facilities|stations?|plants?|premises|read more|click|copyright|first appeared)\b/i;

// Include at most one complete, short impact sentence from the public RSS
// teaser. Keep the article link with it and omit repeated or unrelated copy.
function impactDetail(title, summary, location) {
  if (!summary) return;
  const words = (text) => text.toLowerCase().match(/[\p{L}\p{N}]+/gu) ?? [];
  const headline = new Set(words(title));
  for (const { segment } of sentences.segment(summary)) {
    const line = segment.trim();
    if (
      line.length > 180 ||
      line.split(/\s+/).length > 22 ||
      !impact.test(line) ||
      unsuitable.some((pattern) => pattern.test(line)) ||
      technical.test(line) ||
      detailExclusions.test(line)
    )
      continue;
    const extra = words(line).filter(
      (word) =>
        !headline.has(word) &&
        (/\d/.test(word) ||
          (word.length > 2 &&
            !/^(?:was|has|had|been|were|have|people|other|and|the)$/.test(
              word,
            ))),
    );
    if (new Set(extra).size < 2) continue;
    const other = resolveConflictPlace(line);
    if (other && other.place !== location.place) continue;
    return line;
  }
}

function classify(title, description) {
  if (clashes.test(title)) return 'Clashes';
  if (attack.test(title) || (/\bpounds\b/i.test(title) && impact.test(title)))
    return disruption.test(title) ? 'Civilian impact' : 'Attack';
  // The summary may corroborate a civilian impact in the headline.
  // Only the headline is used to choose a map location.
  if (
    impact.test(title) &&
    (conflict.test(title) ||
      attack.test(description) ||
      clashes.test(description))
  )
    return 'Civilian impact';
  return null;
}

function field(item, name) {
  const value =
    new RegExp(
      '<' + name + '(?:\\s[^>]{0,256})?>([\\s\\S]*?)</' + name + '>',
      'i',
    ).exec(item)?.[1] ?? '';
  return unescapeHtml(
    value.trim().replace(/^<!\[CDATA\[([\s\S]*)\]\]>$/, '$1'),
  );
}

// Restrict Date.parse to date-times with a stated offset. Check the calendar
// date as well because JavaScript rolls some impossible dates into next month.
function publicationTime(value) {
  const match =
    /^(?:(?:[A-Za-z]{3}, )?(\d{1,2}) [A-Za-z]{3} \d{4} |\d{4}-\d{2}-(\d{2})T)(?:[01]\d|2[0-3]):[0-5]\d(?::[0-5]\d(?:\.\d+)?)? ?(GMT|UTC|Z|[+-](?:[01]\d|2[0-3]):?[0-5]\d)$/i.exec(
      value,
    );
  if (!match) return NaN;
  const local = value.slice(0, -match[3].length) + (match[1] ? 'GMT' : 'Z');
  if (new Date(local).getUTCDate() !== Number(match[1] || match[2])) return NaN;
  return Date.parse(value);
}

function storyUrl(value, hosts) {
  if (
    !value ||
    value.length > 2048 ||
    unsafeText.test(value) ||
    /[\\\s]/.test(value)
  )
    return null;
  const link = webLink(value);
  if (!link) return null;
  const article = new URL(link);
  if (
    !hosts.includes(article.host) ||
    !/^\/[\w-]/.test(article.pathname) ||
    /%(?:2f|5c|3a)|\/(?:redirect|go|out|login|share|rss|feed|live|live-blog|opinion|commentisfree|sport|sports|video|videos|podcasts?|thread|analysis|api)(?:[/.]|$)/i.test(
      article.pathname,
    )
  )
    return null;
  article.search = article.hash = '';
  return article.href;
}

// Only keep canonical links to individual public posts cited in the
// syndicated article. Never follow a URL supplied by a feed on the server.
function citedPost(item) {
  const body = field(item, 'content:encoded') || field(item, 'description');
  for (const [_, user, number] of body.matchAll(
    /<a\b[^>]*?\shref\s*=\s*["']https:\/\/t\.me\/([A-Za-z][A-Za-z0-9_]{3,31})\/([1-9]\d{0,14})(?:[?#][^"']*)?["']/gi,
  )) {
    if (
      /^(?:share|login|joinchat|proxy|socks|addstickers|confirmphone|boost|invoice|contact|giftcode|resolve|iv|addlist|setlanguage|privatepost|redirect)$/i.test(
        user,
      )
    )
      continue;
    return 'https://t.me/' + user + '/' + number;
  }
}

// Keep only an English outcome label for Ukrainian-language reports.
// Never guess the location from a broadcaster's name or regional edition.
function ukrainianImpact(text, places) {
  if (
    !/[\u0400-\u04ff]/u.test(text) ||
    /(?:нема[є]?|не було|без)\s+(?:даних про |інформації про )?(?:жертв|поранен|постраждал|загибл|травмован)|(?:поранених|травмованих|жертв|постраждалих|загиблих)\s+(?:нема|не було|не зафіксовано)/iu.test(
      text,
    ) ||
    !/(?:обстріл|атак[аиеоуі]|удар[ауіо]?[\s.,:]|бойових дій)/iu.test(text) ||
    /(?:тривог|загроз|можлив|зараз|увага|напрямк|бойовик|військов|підрозділ|позиц|збройн|вулиц|проспект|бригад|оборони|аеродром|маршрут|пункт пропуску|летить|минулого|роковин|запереч|навчан|без постраждал|без поранен|не поранен|не постраждал|не загину|немає постраждал|без жертв|немає загибли|загиблих немає|обійшлося без|постраждалих немає|атаку відбито|кібератак|серцев|займан|ДТП|збит[оаі]|вчення|прогноз|[?°])/iu.test(
      text,
    )
  )
    return null;
  const type =
    /(?:загину[вл]|загибли|загибел|постраждал|поранен|травмован)/iu.test(text)
      ? 'Casualties reported'
      : /(?:пошкодж|зруйн|руйнув)/iu.test(text)
        ? 'Damage reported'
        : /(?:евакуювали|евакуйовано)/iu.test(text)
          ? 'Evacuations reported'
          : /(?:знеструм|без світла|без води)/iu.test(text)
            ? 'Service disruptions reported'
            : null;
  if (!type) return null;
  return (
    type +
    ' after an attack in ' +
    places.map((p) => p.place.split(',')[0]).join(', ')
  );
}

export function makeConflictReport({
  raw,
  url,
  time,
  name,
  hint = '',
  summary = '',
  telegramUrl,
}) {
  if (
    !raw ||
    raw.length > 280 ||
    unsuitable.some((pattern) => pattern.test(raw))
  )
    return null;
  const locations = resolveConflictPlaces(raw, hint);
  if (!locations.length) return null;
  const localTitle = ukrainianImpact(raw, locations);
  if (/[\u0400-\u04ff]/u.test(raw) && !localTitle) return null;
  // Keep the reported outcome while omitting delivery methods in otherwise
  // useful headlines. Drop all reports with remaining technical details.
  const title =
    localTitle ??
    raw
      .replace(/\s+[-–—]\s+(?:photos?|videos?)$/i, '')
      .replace(/\s+with (?:ballistic )?(?:missiles|drones)(?=[:,.]|$)/i, '')
      .replace(/\b(?:drone|missile|rocket) (?=(?:attack|strike)s?\b)/gi, '')
      .replace(/^[a-z]/, (letter) => letter.toUpperCase())
      .replace(
        /\b([Pp]olice) ([Gg])unfire\b/g,
        (_, police, g) => police + (g === 'G' ? ' Fire' : ' fire'),
      );
  if (technical.test(title)) return null;

  const category = localTitle ? 'Civilian impact' : classify(title, summary);
  if (!category) return null;
  const detail =
    !localTitle &&
    locations.length === 1 &&
    impactDetail(title, summary, locations[0]);
  return {
    id: 'report-' + fnv1a(url).toString(36),
    title,
    url,
    publisher: name,
    time,
    ...locations[0],
    category,
    priority: 1,
    ...(locations.length > 1 && { locations }),
    ...(localTitle && { headlineKey: fnv1a(raw.toLowerCase()).toString(36) }),
    ...(detail && { detail }),
    ...(telegramUrl && { telegramUrl }),
  };
}

function parse({ name, hosts, hint }, rss, now) {
  if (
    !/<rss\b/i.test(rss) ||
    !/<channel\b/i.test(rss) ||
    !/<\/channel>\s*<\/rss>/i.test(rss)
  )
    throw new Error('Invalid news feed');
  const stories = new Map();
  // IranWire lists its newest stories last. Bound the scan without treating
  // source order as publication order.
  for (const block of rss.split(/<item(?:\s[^>]{0,256})?>/i, 601).slice(1)) {
    const end = block.indexOf('</item>');
    if (end < 0 || end > 128 * 1024) continue;
    const item = block.slice(0, end);
    const time = publicationTime(field(item, 'pubDate'));
    if (!(time <= now && time >= now - week)) continue;
    const url = storyUrl(field(item, 'link'), hosts);
    if (!url || stories.get(url)?.time >= time) continue;
    if (name === 'Ukrainska Pravda' && /Interfax[ -]Ukraine/i.test(item))
      continue;
    const teaser = field(item, 'description');
    const summary =
      teaser.length > 2048 || /<(?:script|style|iframe)\b/i.test(teaser)
        ? ''
        : teaser
            .replace(/<[^>]*>/g, ' ')
            .replace(/\s+/g, ' ')
            .trim();
    const raw = field(item, 'title');
    const telegramUrl = citedPost(item);
    const base = { url, time, name, hint, telegramUrl };
    let event = makeConflictReport({ ...base, raw, summary });
    // Some publishers link the Telegram source in the article and name the
    // affected region only in the lead. A self-contained, attributed impact
    // sentence can stand alone. Never guess a place for a vague headline.
    if (
      !event &&
      raw &&
      raw.length <= 280 &&
      telegramUrl &&
      !unsuitable.some((p) => p.test(raw)) &&
      !resolveConflictPlace(raw, hint) &&
      !technical.test(raw)
    ) {
      const lead = sentences.segment(summary).containing(0)?.segment.trim();
      if (
        lead &&
        lead.length <= 170 &&
        !detailExclusions.test(lead) &&
        (impact.test(lead) || /[\u0400-\u04ff]/u.test(lead)) &&
        lead.split(/\s+/).length <= 22
      )
        event = makeConflictReport({ ...base, raw: lead });
    }
    if (event) stories.set(url, event);
  }
  return [...stories.values()].sort((a, b) => b.time - a.time);
}

export const conflictFeeds = sources.map(([name, url, hint = '']) => {
  const hosts =
    name === 'BBC World'
      ? ['www.bbc.co.uk', 'www.bbc.com']
      : [new URL(url).host];
  return {
    name,
    url,
    minIntervalMs: 120_000,
    parse: (rss, nowMs = Date.now()) =>
      parse({ name, hosts, hint }, rss, nowMs),
  };
});
