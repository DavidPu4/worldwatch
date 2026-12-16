import assert from 'node:assert/strict';
import { test } from 'node:test';
import { hazardFeeds } from './predictiveHazards.js';

const now = Date.parse('2026-07-14T12:00:00Z');
const [usgs, gdacs] = hazardFeeds;
const read = (feed, ...features) =>
  feed.parse(JSON.stringify({ type: 'FeatureCollection', features }), now);
const point = (properties, coordinates = [121.1, 14.3]) => ({
  type: 'Feature',
  geometry: { type: 'Point', coordinates },
  properties,
});
const quake = (values = {}) => ({
  id: 'us1234',
  ...point(
    {
      type: 'earthquake',
      status: 'reviewed',
      time: now - 12345,
      mag: 5,
      place: 'Southern Luzon, Philippines',
      ...values,
    },
    [121.1, 14.3, 36],
  ),
});
const flood = (values = {}) =>
  point({
    eventtype: 'FL',
    eventid: 145,
    episodeid: 4,
    iscurrent: 'true',
    istemporary: 'false',
    alertlevel: 'Red',
    episodealertlevel: 'Orange',
    fromdate: '2026-07-14T08:00:00',
    todate: '2026-07-14T10:00:00',
    datemodified: '2026-07-14T11:00:00',
    country: 'Philippines',
    affectedcountries: [{ iso2: 'PH', countryname: 'Philippines' }],
    ...values,
  });

test('USGS uses origin time, longitude first, and a canonical epicenter link', () => {
  const row = quake({ updated: now, tsunami: 1, url: 'https://example.org/' });
  assert.deepEqual(read(usgs, row), [
    {
      id: 'usgs-us1234',
      title: 'M5.0 earthquake · Southern Luzon, Philippines',
      publisher: 'USGS',
      url: 'https://earthquake.usgs.gov/earthquakes/eventpage/us1234',
      lat: 14.3,
      lon: 121.1,
      precision: 'point',
      category: 'Disaster',
      priority: 1,
      time: now - 12345,
      place: 'Southern Luzon, Philippines',
    },
  ]);
});

test('USGS accepts smaller significant or elevated events, reserving urgency for red PAGER', () => {
  const priority = (values) =>
    read(usgs, quake({ mag: 4.9, ...values }))[0]?.priority;
  assert.equal(priority({ sig: 600, alert: 'green', tsunami: 1 }), undefined);
  assert.equal(priority({ sig: 601, status: 'automatic' }), 1);
  assert.equal(priority({ alert: 'yellow' }), 1);
  assert.equal(priority({ alert: 'orange' }), 2);
  assert.equal(priority({ alert: 'red' }), 3);
  assert.equal(priority({ mag: 7 }), 2);
});

test('USGS drops stale revisions, non-earthquakes, unknown records, and unsafe IDs', () => {
  const invalid = [
    { time: now - 86_400_000, updated: now },
    { time: now + 1 },
    { time: null },
    { mag: null, alert: 'red' },
    { mag: '5.0' },
    { mag: 15 },
    { status: 'deleted' },
    { type: 'quarry blast' },
    { type: null },
    { place: 'Unknown' },
    { place: '<html>' },
  ];
  assert.deepEqual(
    read(usgs, ...invalid.map(quake), { ...quake(), id: '../foo' }),
    [],
  );
});

test('GDACS uses UTC and the latest episode level even when the overall maximum was higher', () => {
  const [row] = read(gdacs, flood());
  assert.equal(row.id, 'gdacs-FL-145');
  assert.equal(row.title, 'Flood · Philippines · orange alert');
  assert.equal(row.time, Date.parse('2026-07-14T08:00:00Z'));
  assert.equal(
    row.url,
    'https://www.gdacs.org/report.aspx?eventid=145&episodeid=4&eventtype=FL',
  );
  assert.equal(row.code, 'PH');
  assert.equal(row.precision, 'area');
  assert.equal(row.priority, 2);
});

test('GDACS labels fresh updates to active events and avoids assigning one country to many', () => {
  const [row] = read(
    gdacs,
    flood({
      eventtype: 'TC',
      eventname: 'Example',
      fromdate: '2026-07-10T10:00:00Z',
      todate: '2026-07-15T15:00:00',
      datemodified: '2026-07-14T11:30:00.500Z',
      iscurrent: true,
      istemporary: false,
      episodealertlevel: 'Red',
      affectedcountries: [
        { countryname: 'Philippines', iso2: 'PH' },
        { countryname: 'Vietnam', iso2: 'VN' },
      ],
    }),
  );
  assert.equal(row.time, Date.parse('2026-07-14T11:30:00.500Z'));
  assert.equal(row.priority, 3);
  assert.equal(row.place, 'Philippines, Vietnam');
  assert.match(row.title, /Tropical cyclone Example update/);
  assert.equal(row.code, undefined);
});

test('GDACS skips historic, downgraded, future, invalid and unconfirmed episodes', () => {
  const invalid = [
    { eventtype: 'EQ' },
    { eventtype: 'other' },
    { eventid: '1&foo=2' },
    { episodeid: null },
    { episodealertlevel: 'Green' },
    { episodealertlevel: null },
    { alertlevel: 'Green' },
    { iscurrent: 'false' },
    { istemporary: 'true' },
    { fromdate: '2026-07-15T11:00:00' },
    { fromdate: '2026-02-31T10:00:00' },
    { fromdate: '2025-06-01T00:00:00', todate: '2026-07-12T00:00:00' },
    { datemodified: '2026-07-14T12:00:01' },
    { datemodified: 'unknown' },
    { fromdate: '2026-07-11T00:00:00', datemodified: '2026-07-12T20:00:00' },
    { country: null, affectedcountries: [] },
  ];
  assert.deepEqual(read(gdacs, ...invalid.map(flood)), []);
});

test('both feeds reject malformed responses and isolate bad locations', () => {
  for (const [feed, good] of [
    [usgs, quake()],
    [gdacs, flood()],
  ]) {
    assert.throws(() => feed.parse('<html>', now));
    assert.throws(() => feed.parse('{}', now));
    assert.deepEqual(read(feed), []);
    const invalid = [
      [0, 0],
      [181, 0],
      [1, -91],
      [null, 15],
      ['14', 6],
      [1],
    ].map((coordinates) => ({
      ...good,
      geometry: { type: 'Point', coordinates },
    }));
    assert.deepEqual(read(feed, null, ...invalid, good), read(feed, good));
  }
});
