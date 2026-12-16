import test from 'node:test';
import assert from 'node:assert/strict';
import {
  clusterPoints,
  placeLabels,
  reportAtPlace,
  reportInPlaces,
  reportLocations,
  validReport,
  hour,
  reportAge,
  overview,
} from './reports.js';
const sample = {
  id: 'a',
  time: Date.now(),
  place: 'Name, Ukraine',
  publisher: 'Publisher',
  title: 'Report',
  code: 'UA',
  url: 'https://example.org/r',
  lat: 48.2,
  lon: 32,
  precision: 'region',
  category: 'Attack',
};
test('only safe publisher stories with valid map places can reach the panel', () => {
  assert.ok(validReport(sample));
  for (const patch of [
    { url: 'javascript:alert(1)' },
    { url: 'https://example.org/' },
    { url: 'https://user@example.org/r' },
    { category: 'other' },
    { precision: 'point' },
    { lat: 99 },
    { lon: Infinity },
    { title: '' },
  ])
    assert.equal(validReport({ ...sample, ...patch }), false);
  assert.equal(reportAge(0, 3 * 24 * hour), '3d ago');
  assert.equal(overview([]), null);
  assert.equal(overview([sample]).lat, sample.lat);
});

const [primary] = reportLocations(sample);
const other = {
  place: 'Second city',
  code: 'PL',
  lat: 50,
  lon: 20,
  precision: 'city',
};
const multi = { ...sample, locations: [primary, other] };

test('a report has a matching primary place and at most eight validated locations', () => {
  assert.ok(validReport(multi));
  const eight = Array.from({ length: 8 }, (_, i) => ({
    ...primary,
    lon: primary.lon + i,
  }));
  assert.ok(validReport({ ...sample, locations: eight }));
  for (const locations of [
    null,
    'not an array',
    [],
    [primary],
    [other, primary],
    [...eight, other],
    [{ ...primary, precision: 'city' }, other],
    [{ ...primary, place: 'Mismatch' }, other],
    [primary, undefined],
    [primary, { ...other, code: 'pl' }],
    [primary, { ...other, precision: 'point' }],
    [primary, { ...other, lat: NaN }],
    [primary, { ...other, lon: -181 }],
    [primary, { ...other, place: '' }],
  ])
    assert.equal(validReport({ ...sample, locations }), false);
});

test('filtering and fitting see all places without duplicating articles', () => {
  const duplicate = { ...multi, locations: [primary, other, { ...other }] };
  assert.deepEqual(reportLocations(duplicate), [primary, other]);
  assert.deepEqual(overview([multi]), overview([primary, other]));
  assert.equal(overview([multi]).lon, 26);
  const filtered = reportInPlaces(multi, (p) => p.code === other.code);
  assert.ok(validReport(filtered));
  assert.equal(filtered.id, multi.id);
  assert.deepEqual(reportLocations(filtered), [other]);
  assert.equal(overview([filtered]).lon, other.lon);
  assert.equal(
    reportInPlaces(sample, () => false),
    null,
  );
  assert.equal(
    reportInPlaces(multi, () => true),
    multi,
  );
  const third = { ...other, lon: 23, place: 'Third city' };
  const two = reportInPlaces(
    { ...multi, locations: [primary, other, third] },
    (p) => p.code === other.code,
  );
  assert.deepEqual(reportLocations(two), [other, third]);
  assert.ok(validReport(two));
});

test('place selection reuses current article data and cannot replace its source', () => {
  const latest = {
    ...multi,
    title: 'Revised coverage',
    locations: [
      primary,
      {
        ...other,
        id: 'another',
        title: 'incorrect',
        url: 'javascript:bad',
        telegramUrl: 'https://invalid.example',
        publisher: 'not the publisher',
      },
    ],
  };
  const selected = reportAtPlace(latest, other);
  assert.equal(selected.place, other.place);
  assert.equal(selected.precision, 'city');
  assert.ok(validReport(selected));
  for (const key of ['id', 'title', 'publisher', 'url', 'telegramUrl'])
    assert.equal(selected[key], latest[key]);
  assert.equal(reportAtPlace(undefined, selected), undefined);
  assert.equal(reportAtPlace(sample, selected), sample);
  assert.equal(latest.place, primary.place);
});

test('only direct Telegram post permalinks can be attached as citations', () => {
  const telegramUrl = 'https://t.me/Example_News/12345';
  assert.ok(validReport({ ...sample, telegramUrl }));
  assert.ok(validReport({ ...sample, telegramUrl, url: telegramUrl }));
  for (const unsafe of [
    'https://t.me.evil.test/news/123',
    'https://t.me@evil.test/news/123',
    'https://evil.test@t.me/news/123',
    'https://t.me:123/news/123',
    'https://t.me/share/url?url=https://example.org',
    'https://t.me/Share/123',
    'https://t.me/proxy/123',
    'https://t.me/resolve/123',
    'https://t.me/redirect/123',
    'https://t.me/news/1234567890123456',
    'https://t.me/iv?url=https://example.org',
    'https://t.me/redirect/../news/123',
    'https://t.me/s/news/123',
    'https://t.me/news/123?url=https://example.org',
    'https://t.me/news/%31%32%33',
    'https://t.me/news/0',
    'http://t.me/news/123',
    'javascript:alert(1)',
    [telegramUrl],
    null,
  ])
    assert.equal(validReport({ ...sample, telegramUrl: unsafe }), false);
});

test('collocated places count once per article and keep the selected point', () => {
  const a = { id: 'a1', articleId: multi.id, report: multi, x: 150, y: 100 };
  const b = { ...a, id: 'a2', report: reportAtPlace(multi, other), x: 158 };
  const c = { ...a, id: 'b1', articleId: 'b', x: 168 };
  const [combined] = clusterPoints([a, b, c], b.id);
  assert.deepEqual(combined.ids, [b.id, c.id]);
  assert.equal(combined.x, b.x);
  assert.equal(combined.mixed, true);
  assert.equal(clusterPoints([a, { ...b, x: 310 }]).length, 2);
});
test('selected reports retain their actual anchor and mixed clusters do not mislabel nearby cities', () => {
  const a = { id: 'a', report: sample, x: 200, y: 350 };
  const b = {
    ...a,
    id: 'b',
    x: 205,
    report: { ...sample, place: 'Other, Ukraine' },
  };
  const c = { ...a, id: 'c', y: 500 };
  const groups = clusterPoints([a, b, c], 'b');
  assert.equal(groups.length, 2);
  assert.equal(groups[0].x, 205);
  assert.deepEqual(groups[0].ids, ['b', 'a']);
  const labels = placeLabels(groups);
  assert.ok(!labels.has('b'));
  assert.equal(labels.get('c').name, 'Name');
  assert.equal(clusterPoints([a, { ...b, x: 308 }, c], 'a').length, 3);
});
