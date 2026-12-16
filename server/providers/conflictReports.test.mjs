import assert from 'node:assert/strict';
import test from 'node:test';
import { conflictFeeds } from './conflictReports.js';

const now = Date.UTC(2026, 11, 15, 12);
const day = 86400_000;
const publisher = (name) => conflictFeeds.find((feed) => feed.name === name);
const ua = publisher('Ukrinform');
const headline = 'Attack in Kyiv damages homes';
const feedXml = (...items) =>
  '<rss version="2.0"><channel>' + items.join('') + '</channel></rss>';
function item(
  title = headline,
  {
    feed = ua,
    link = new URL('/news/story', feed.url).href,
    published = new Date(now).toUTCString(),
    summary = '',
  } = {},
) {
  return `<item>
    <title>${title}</title>
    <link>${link}</link>
    <description>${summary}</description>
    <pubDate>${published}</pubDate>
    </item>`;
}
function read(title, options = {}) {
  return (options.feed ?? ua).parse(feedXml(item(title, options)), now);
}

test('conflict sources have unique HTTPS feeds with a two-minute interval', () => {
  assert.equal(
    new Set(conflictFeeds.map((feed) => feed.url)).size,
    conflictFeeds.length,
  );
  for (const feed of conflictFeeds) {
    assert.equal(new URL(feed.url).protocol, 'https:');
    assert.equal(feed.minIntervalMs, 120000);
    assert.throws(
      () => feed.parse('<html>Maintenance</html>', now),
      /Invalid news feed/,
    );
    assert.deepEqual(feed.parse(feedXml(), now), []);
  }
});

test('attributes current reports, normalizes tracking and keeps only public article fields', () => {
  const [report] = read(
    '<![CDATA[Attack in Kyiv damages homes &amp; schools – photos]]>',
    {
      link: 'https://www.ukrinform.net/news/story?utm_medium=rss&amp;source=feed#top',
      published: 'Tue, 15 Dec 2026 13:40:00 +0200',
      summary:
        '<![CDATA[<p>Two residents were injured and families were relocated.</p>]]>',
    },
  );
  assert.equal(report.publisher, ua.name);
  assert.equal(report.url, 'https://www.ukrinform.net/news/story');
  assert.equal(report.id, read()[0].id);
  assert.equal(report.title, 'Attack in Kyiv damages homes & schools');
  assert.equal(
    report.detail,
    'Two residents were injured and families were relocated.',
  );
  assert.equal(report.time, now - 20 * 60_000);
  assert.equal(report.category, 'Attack');
  assert.equal(report.priority, 1);
  assert.equal(report.code, 'UA');
  assert.equal(report.precision, 'city');
  assert.match(report.place, /Kyiv/);
  assert.ok(Number.isFinite(report.lat) && Number.isFinite(report.lon));
  assert.ok(!('description' in report));
});

test('only accepts published reports from the last seven days, including explicit time zones', () => {
  for (const published of [
    new Date(now - 7 * day - 1000).toUTCString(),
    new Date(now + 1000).toISOString(),
    'Tue, 15 Dec 2026 12:00:00',
    'yesterday',
    '',
    '2026',
  ])
    assert.deepEqual(read(headline, { published }), [], published);
  assert.equal(
    read(headline, { published: new Date(now - 7 * day).toISOString() })[0]
      .time,
    now - 7 * day,
  );
  assert.deepEqual(
    ua.parse(
      feedXml(item(headline, { published: '31 Feb 2026 12:00:00 GMT' })),
      Date.UTC(2026, 2, 4),
    ),
    [],
  );
});

test('oldest-first feeds retain late entries, sort by publication and prefer newer copies of a link', () => {
  const feed = publisher('IranWire');
  const recent = 'Clashes in Khuzestan injure three residents';
  const old = item(recent, {
    feed,
    published: new Date(now - 20 * day).toUTCString(),
  });
  const reports = feed.parse(
    feedXml(
      old.repeat(420),
      item(recent, { feed, published: new Date(now - day).toUTCString() }),
      item(recent, {
        feed,
        published: new Date(now - 3600_000).toUTCString(),
        link: 'https://iranwire.com/en/news/second/',
      }),
      item(recent, { feed }),
    ),
    now,
  );
  assert.deepEqual(
    reports.map((e) => e.time),
    [now, now - 3600_000],
  );
  assert.equal(reports[0].code, 'IR');
  assert.equal(reports[0].category, 'Clashes');
});

test('keeps distinct city and region precision across local publishers', () => {
  for (const [name, title, code, precision, category] of [
    [
      'Ukrainska Pravda',
      'Three injured in attacks on Dnipropetrovsk Oblast',
      'UA',
      'region',
      'Attack',
    ],
    [
      'Ukrinform',
      'Power outages in Sumy region after strikes',
      'UA',
      'region',
      'Civilian impact',
    ],
    [
      'Yemen Monitor',
      'Taiz: Shelling injures residents',
      'YE',
      'city',
      'Attack',
    ],
    [
      'Anadolu Africa',
      'Insecurity displaces families in Sudan’s Gedaref state',
      'SD',
      'region',
      'Civilian impact',
    ],
    [
      'Anadolu Middle East',
      'Strike kills civilian in central Gaza',
      'PS',
      'region',
      'Attack',
    ],
  ]) {
    const [event] = read(title, { feed: publisher(name) });
    assert.deepEqual(
      [event?.code, event?.precision, event?.category],
      [code, precision, category],
      title,
    );
  }
  const [multiple] = read('Attacks in Kyiv and Odesa damage homes');
  assert.deepEqual(
    multiple.locations.map((p) => p.place.split(',')[0]),
    ['Kyiv', 'Odesa'],
  );
  assert.equal(multiple.place, multiple.locations[0].place);
  for (const title of [
    'Homes destroyed in attacks across Ukraine',
    'Attack injures civilians',
  ]) {
    assert.deepEqual(
      read(title, { summary: 'Residents were injured in Kyiv.' }),
      [],
      title,
    );
  }
});

test('rejects non-article links, third parties, credentials, redirects, markup and excluded syndication', () => {
  for (const link of [
    'javascript:alert(1)',
    'http://www.ukrinform.net/news/item',
    'https://www.ukrinform.net.attacker.example/item',
    'https://www.ukrinform.net:8443/news',
    'https://name:pass@www.ukrinform.net/item',
    'https://www.ukrinform.net/',
    'https://www.ukrinform.net/redirect?url=https://example.com',
    'https://www.ukrinform.net/live/chat',
    'https://www.ukrinform.net/opinion/post',
    'https://www.ukrinform.net/a%2fb',
  ])
    assert.deepEqual(read(headline, { link }), [], link);
  assert.deepEqual(read('Attack in Kyiv &lt;img src=x&gt;'), []);
  assert.deepEqual(
    read(headline, {
      feed: publisher('Ukrainska Pravda'),
      summary: 'Interfax-Ukraine reports casualties.',
    }),
    [],
  );
});

test('excludes live movements, tactical and technical content, commentary and unrelated news', () => {
  for (const title of [
    'Troops advance after clashes in Kyiv',
    'Attack on checkpoint in Odesa',
    'New positions reported during fighting in Kyiv',
    'Incoming attack warning in Kyiv',
    'Armed units launch attacks in Kyiv',
    'Attack in Kyiv destroys ammunition depot',
    'Attack in Kyiv, 3 km west of a hospital',
    'Attack on Kyiv street leaves five injured',
    'Explainer: attack in Kyiv',
    'Officials condemn attack in Kyiv',
    'Doctor survived attack in Kyiv last year',
    'Lightning strikes in Kyiv',
    'Hunger strike in Kyiv',
    'Workers strike in Kyiv',
    'Doctors strike in Kyiv',
    'Teams clash in Kyiv',
    'Attack on academic freedom in Kyiv',
    'Fighting corruption in Kyiv',
    'Floods displace 20 in Odesa',
    'Police investigate accident in Kyiv',
  ])
    assert.deepEqual(read(title), [], title);
  const [report] = read('Strike in Kyiv damages homes – photos');
  assert.equal(report.title, 'Strike in Kyiv damages homes');
});

test('keeps reported outcomes without technical or sub-city detail', () => {
  const [event] = read('Drone attack in Kyiv damages homes', {
    summary: 'Residents were displaced from their neighborhood.',
  });
  assert.equal(event.title, 'Attack in Kyiv damages homes');
  assert.equal(event.detail, undefined);
  assert.deepEqual(read('Attack in Kyiv with guided projectiles'), []);
  assert.deepEqual(read('Attack in Kyiv, coordinates shared by witnesses'), []);
});

test('uses short, distinct impact summaries only, with no unrelated locations or unsafe detail', () => {
  for (const summary of [
    headline + '.',
    'Officials said the damaged homes were in Odesa.',
    'Several units were deployed and three people were injured.',
    'Two injured on a street near the incident.',
    'The report is available online.',
    'Homes damaged. ' + 'An injured resident '.repeat(8) + 'arrived.',
    '<![CDATA[<script>Three civilians were badly injured.</script>]]>',
  ])
    assert.ok(!read(headline, { summary })[0].detail, summary);
  const [report] = read('Families displaced in Odesa', {
    summary:
      'An attack damaged homes. Dozens of families fled the affected area.',
  });
  assert.equal(report.category, 'Civilian impact');
  assert.ok(report.detail && report.detail.split(/\s+/).length <= 22);
});

test('attributes only direct public Telegram citations with the original publisher link', () => {
  const link = 'https://t.me/LocalNews/913';
  const story = (url) =>
    read(headline, {
      summary: '<![CDATA[<p><a href="' + url + '">Newsroom</a></p>]]>',
    })[0];
  assert.equal(story(link + '?single').telegramUrl, link);
  assert.equal(
    read(headline, {
      summary: '<![CDATA[<a data-href="' + link + '">Example</a>]]>',
    })[0].telegramUrl,
    undefined,
  );
  assert.equal(story(link).url, 'https://www.ukrinform.net/news/story');
  for (const bad of [
    'http://t.me/LocalNews/1',
    'https://t.me/LocalNews',
    'https://t.me/LocalNews/1/',
    'https://t.me/share/13',
    'https://t.me/c/2211/1',
    'https://t.me.example.com/LocalNews/1',
    'https://t.me/+join/234',
    'https://t.me/redirect/231',
  ])
    assert.equal(story(bad).telegramUrl, undefined);
  const withCitation = item('Homes damaged overnight', {
    summary: 'An attack in Odesa damaged residential buildings.',
  }).replace(
    '</item>',
    '<content:encoded><![CDATA[<a href="' +
      link +
      '">agency</a>]]></content:encoded></item>',
  );
  const [lead] = ua.parse(feedXml(withCitation), now);
  assert.equal(lead.telegramUrl, link);
  assert.equal(lead.place, 'Odesa, Ukraine');
});

test('Ukrainian articles use broad English outcome labels and reject speculation and negation', () => {
  const [story] = read('Після обстрілу у Львові є поранені');
  assert.equal(story.category, 'Civilian impact');
  assert.match(story.title, /Casualties reported .*Lviv/);
  for (const title of [
    'Після обстрілу у Львові постраждалих немає',
    'Після обстрілу у Львові поранених немає',
    'У Києві тривога, загроза атаки',
    'Внаслідок ДТП у Львові травмовано людей',
  ])
    assert.deepEqual(read(title), []);
});
