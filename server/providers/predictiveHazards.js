import { countries } from '../../src/predictive/evidence.js';

const DAY = 86_400_000;
const types = new Map([
  ['TC', 'Tropical cyclone'],
  ['FL', 'Flood'],
  ['VO', 'Volcanic activity'],
  ['DR', 'Drought'],
  ['WF', 'Wildfire'],
]);

function recent(time, now) {
  return Number.isSafeInteger(time) && time <= now && time > now - DAY;
}

function label(value) {
  if (typeof value !== 'string') return '';
  const text = value.replace(/\s+/g, ' ').trim();
  return text.length <= 120 &&
    /\p{L}/u.test(text) &&
    !/[<>\x00-\x1f]/.test(text) &&
    !/^(?:unknown|n\/?a|null|undefined|none)$/i.test(text)
    ? text
    : '';
}

// A malformed response should fail the feed. Individual bad features must
// neither mask other alerts nor produce a marker at a made-up location.
function points(text, now, read) {
  const data = JSON.parse(text);
  if (data?.type !== 'FeatureCollection' || !Array.isArray(data.features))
    throw new Error('Invalid hazard feed');
  const rows = [];
  for (const feature of data.features) {
    const geometry = feature?.geometry;
    if (geometry?.type !== 'Point' || !Array.isArray(geometry.coordinates))
      continue;
    const [lon, lat] = geometry.coordinates;
    if (
      !Number.isFinite(lat) ||
      Math.abs(lat) > 90 ||
      !Number.isFinite(lon) ||
      Math.abs(lon) > 180 ||
      (lon === 0 && lat === 0)
    )
      continue;
    const row = read(feature.properties, now, feature.id);
    if (row) rows.push({ ...row, lat, lon, category: 'Disaster' });
  }
  return rows;
}

function earthquake(p, now, id) {
  if (
    p?.type !== 'earthquake' ||
    !['automatic', 'reviewed'].includes(p.status) ||
    typeof id !== 'string' ||
    !/^[\w-]{1,64}$/.test(id) ||
    !recent(p.time, now) ||
    !Number.isFinite(p.mag) ||
    p.mag <= 0 ||
    p.mag > 10
  )
    return;
  // USGS defines a significant event as sig > 600. Never infer danger
  // from the tsunami field or promote a revision using its updated time.
  const elevated = ['yellow', 'orange', 'red'].includes(p.alert);
  const significant = Number.isFinite(p.sig) && p.sig > 600;
  const place = label(p.place);
  if (!place || (p.mag < 5 && !significant && !elevated)) return;
  const priority =
    p.alert === 'red' ? 3 : p.alert === 'orange' || p.mag >= 7 ? 2 : 1;
  const alert = elevated ? ' · PAGER ' + p.alert : '';
  const magnitude = Number.isInteger(p.mag) ? p.mag.toFixed(1) : String(p.mag);
  return {
    id: 'usgs-' + id,
    title: 'M' + magnitude + ' earthquake · ' + place + alert,
    url: 'https://earthquake.usgs.gov/earthquakes/eventpage/' + id,
    publisher: 'USGS',
    time: p.time,
    place,
    precision: 'point',
    priority,
  };
}

// GDACS GeoJSON uses UTC without a zone suffix. Reject invalid dates rather
// than letting Date.parse roll them over into the next calendar month.
function utc(value) {
  if (
    typeof value !== 'string' ||
    !/^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d(?:\.\d+)?Z?$/.test(value)
  )
    return NaN;
  const date = new Date(value.endsWith('Z') ? value : value + 'Z');
  return Number.isFinite(date.getTime()) &&
    date.toISOString().slice(0, 19) === value.slice(0, 19)
    ? date.getTime()
    : NaN;
}

function regionalAlert(p, now) {
  const type = types.get(p?.eventtype);
  if (!type) return;
  // The overall level can remain red long after the latest episode turns
  // green. Require a current, confirmed, elevated episode of a known type.
  const level = p.episodealertlevel;
  if (
    ![true, 'true'].includes(p.iscurrent) ||
    ![false, 'false'].includes(p.istemporary) ||
    !['Orange', 'Red'].includes(level) ||
    !['Orange', 'Red'].includes(p.alertlevel) ||
    !Number.isSafeInteger(p.eventid) ||
    p.eventid <= 0 ||
    !Number.isSafeInteger(p.episodeid) ||
    p.episodeid <= 0
  )
    return;
  const start = utc(p.fromdate);
  const end = utc(p.todate);
  const modified = utc(p.datemodified);
  // Historical episodes can receive routine edits. Require both a fresh
  // bulletin and an event window that still intersects the last 24 hours.
  if (
    !(start <= modified && end >= start && end > now - DAY) ||
    !recent(modified, now)
  )
    return;
  const update = !recent(start, now);
  const affected = Array.isArray(p.affectedcountries)
    ? p.affectedcountries
    : [];
  const names = affected
    .map((country) => label(country?.countryname))
    .filter(Boolean);
  const place =
    names.length > 3
      ? names.slice(0, 3).join(', ') + ' and ' + (names.length - 3) + ' more'
      : names.join(', ') || label(p.country);
  if (!place) return;
  const code = affected.length === 1 ? affected[0]?.iso2 : null;
  const name = ['TC', 'VO'].includes(p.eventtype) ? label(p.eventname) : '';
  return {
    id: 'gdacs-' + p.eventtype + '-' + p.eventid,
    title:
      type +
      (name ? ' ' + name : '') +
      (update ? ' update' : '') +
      ' · ' +
      place +
      ' · ' +
      level.toLowerCase() +
      ' alert',
    url:
      'https://www.gdacs.org/report.aspx?eventid=' +
      p.eventid +
      '&episodeid=' +
      p.episodeid +
      '&eventtype=' +
      p.eventtype,
    publisher: 'GDACS',
    time: update ? modified : start,
    place,
    precision: 'area',
    priority: level === 'Red' ? 3 : 2,
    ...(typeof code === 'string' && Object.hasOwn(countries, code)
      ? { code }
      : {}),
  };
}

export const hazardFeeds = [
  {
    name: 'USGS',
    url: 'https://earthquake.usgs.gov/earthquakes/feed/v1.0/summary/all_day.geojson',
    parse: (text, now) => points(text, now, earthquake),
  },
  {
    name: 'GDACS',
    url: 'https://www.gdacs.org/gdacsapi/api/events/geteventlist/SEARCH?eventlist=TC;FL;VO;DR;WF&alertlevel=Orange;Red',
    parse: (text, now) => points(text, now, regionalAlert),
  },
];
