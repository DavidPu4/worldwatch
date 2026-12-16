import assert from 'node:assert/strict';
import test from 'node:test';
import { worldNewsFeeds } from './predictiveWorldNews.js';

const now = Date.UTC(2026, 11, 15, 18);
const bbc = worldNewsFeeds.find((feed) => feed.name === 'BBC World');
const link = 'https://www.bbc.co.uk/news/articles/test';
function parse(
  title,
  {
    url = link,
    time = now,
    feed = bbc,
    summary = 'Rescuers in London issue a tsunami warning',
  } = {},
) {
  const rss = `<rss version="2.0"><channel><item>
    <title>${title}</title>
    <description>${summary}</description>
    <link>${url}</link><pubDate>${new Date(time).toUTCString()}</pubDate>
    </item></channel></rss>`;
  return feed.parse(rss, now);
}

test('credits direct article links, ignores body text and normalizes publisher tracking', () => {
  const [story] = parse(
    '<![CDATA[Japan &amp; France hold climate summit in Nairobi]]>',
    { url: link + '?at_medium=RSS&amp;at_campaign=rss' },
  );
  assert.equal(story.title, 'Japan & France hold climate summit in Nairobi');
  assert.equal(story.url, link);
  assert.equal(story.id, parse(story.title)[0].id);
  assert.equal(story.publisher, bbc.name);
  assert.equal(story.precision, 'city');
  assert.equal(story.place, 'Nairobi, Kenya');
  assert.equal(story.code, 'KE');
  assert.ok(
    Math.abs(story.lat + 1.28) < 0.1 && Math.abs(story.lon - 36.82) < 0.1,
  );
  assert.equal(story.category, 'Politics');
  assert.equal(story.priority, 1);
  assert.equal(story.time, now);
  const [un] = parse('Health emergency in South Sudan', {
    feed: worldNewsFeeds.find((f) => f.name === 'UN News'),
    url: 'https://news.un.org/feed/view/en/story/2026/12/12345',
  });
  assert.equal(un.url, 'https://news.un.org/en/story/2026/12/12345');
  assert.equal(un.category, 'Health');
  assert.equal(un.code, 'SS');
});

test('uses national context for policy, avoids ambiguous or absent places', () => {
  for (const [title, code] of [
    ['US inflation slows', 'US'],
    ['U.S. central bank holds interest rates', 'US'],
    ['French court strikes down law in France', 'FR'],
    ['South Korea votes on parliamentary bill', 'KR'],
    ['DR Congo reports Ebola outbreak', 'CD'],
    ['Tokyo announces new trade tariffs', 'JP'],
  ]) {
    const [event] = parse(title);
    assert.equal(event?.code, code, title);
    assert.equal(event.precision, 'country');
  }
  for (const title of [
    'Floods leave thousands homeless',
    'What tariffs mean for us',
    'Canada and Brazil sign trade deal',
    'Elections in Georgia',
    'Floods in London and Paris',
    'Floods in Paris, Texas',
    'Floods in Washington',
    'Air India requests fresh investigation',
    'Negotiations over Russia sanctions',
    'ICC urges EU to shield it from US sanctions',
  ])
    assert.deepEqual(parse(title), [], title);
});

test('a summary refines a national hazard only with one corroborating city', () => {
  const headline = 'Rescuers in India search for survivors';
  const [event] = parse(headline, {
    summary: 'The incident occurred near the city of Asansol.',
  });
  assert.equal(event.precision, 'city');
  assert.equal(event.place, 'Asansol, India');
  assert.ok(!Object.hasOwn(event, 'summary'));
  assert.ok(!Object.hasOwn(event, 'description'));
  for (const summary of [
    'Officials in Paris are responding.',
    'Delhi announced a response.',
    'Cases in Delhi and Mumbai.',
    'Military exercise in Delhi.',
  ])
    assert.equal(parse(headline, { summary })[0].precision, 'country');
  assert.deepEqual(
    parse('Floods reported nationwide', { summary: 'Floods in Delhi' }),
    [],
  );
  assert.equal(
    parse('India holds election', {
      summary: 'Results announced in Mumbai.',
    })[0].precision,
    'country',
  );
});

test('only recent active urgency cues elevate a report to level three', () => {
  const headline = 'Tsunami warning issued in Japan';
  assert.equal(parse(headline)[0].priority, 3);
  assert.equal(parse(headline)[0].category, 'Disaster');
  assert.equal(parse(headline, { time: now - 7 * 3600_000 })[0].priority, 2);
  assert.ok(parse('Tsunami warning lifted in Japan')[0].priority < 3);
  assert.equal(parse('Italy enters recession')[0].category, 'Economy');
  assert.equal(parse('Italy enters recession')[0].priority, 2);
  assert.equal(parse('Humanitarian aid reaches Haiti')[0].category, 'World');
});

test('skips non-news and tactical incidents even when a location is explicit', () => {
  for (const title of [
    'How France changed its economy',
    'Tokyo earthquake ten years later',
    'Daily news in Brazil',
    'Football championship delayed by floods in Paris',
    'Opinion on elections in Mexico',
    'Shooting at election rally in Rome',
    'Weapons seized during protests in London',
    'Military raid during blackout in Beirut',
  ])
    assert.deepEqual(parse(title), [], title);
});

test('rejects forged URLs, malformed documents and timestamps outside coverage', () => {
  const title = 'Banking crisis in Italy';
  for (const url of [
    'http://www.bbc.com/news/x',
    'https://www.bbc.com.evil.test/x',
    'https://name@www.bbc.com/news/x',
    'javascript:alert(1)',
  ])
    assert.deepEqual(parse(title, { url }), []);
  for (const time of [NaN, now + 60_000, now - 73 * 3600_000])
    assert.deepEqual(parse(title, { time }), []);
  assert.throws(() => bbc.parse('<html>bad gateway</html>', now), /Invalid/);
});
