export const hour = 3_600_000;
export const categories = {
  Attack: { color: '#f45455', icon: 'burst' },
  Clashes: { color: '#f99d39', icon: 'clash' },
  'Civilian impact': { color: '#469cff', icon: 'people' },
};

const countries = new Intl.DisplayNames('en', { type: 'region' });
export function countryName(code) {
  return code === 'PS' ? 'Gaza & West Bank' : countries.of(code);
}

export function reportAge(then, now) {
  const minutes = Math.floor((now - then) / 60000);
  if (minutes < 1) return 'Just now';
  if (minutes < 60) return minutes + 'm ago';
  const hours = Math.floor(minutes / 60);
  return hours < 24 ? hours + 'h ago' : Math.floor(hours / 24) + 'd ago';
}
export function published(time) {
  const date = new Date(time).toISOString();
  return date.slice(0, 10) + ' · ' + date.slice(11, 16) + ' UTC';
}

const validText = (s) => typeof s === 'string' && s.trim() && s.length <= 512;
function validPlace(p) {
  return (
    !!p &&
    validText(p.place) &&
    typeof p.code === 'string' &&
    /^[A-Z]{2}$/.test(p.code) &&
    Number.isFinite(p.lat) &&
    Math.abs(p.lat) <= 90 &&
    Number.isFinite(p.lon) &&
    Math.abs(p.lon) <= 180 &&
    (p.precision === 'city' || p.precision === 'region')
  );
}

const samePlace = (a, b) =>
  a.code === b.code && a.lat === b.lat && a.lon === b.lon;

function validLocations(report) {
  const { locations } = report;
  if (locations === undefined) return true;
  if (!Array.isArray(locations) || locations.length < 2 || locations.length > 8)
    return false;
  for (const place of locations) if (!validPlace(place)) return false;
  const first = locations[0];
  return (
    samePlace(report, first) &&
    first.place === report.place &&
    first.precision === report.precision
  );
}

// Check the complete original string. URL normalization could otherwise
// turn a path containing escapes, credentials or extra segments into a match.
function telegramPost(url) {
  if (typeof url !== 'string') return false;
  const post =
    /^https:\/\/t\.me\/([A-Za-z][A-Za-z0-9_]{3,31})\/[1-9]\d{0,14}$/.exec(url);
  return (
    !!post &&
    !/^(?:share|login|joinchat|proxy|socks|addstickers|confirmphone|boost|invoice|contact|giftcode|resolve|iv|addlist|setlanguage|privatepost|redirect)$/i.test(
      post[1],
    )
  );
}

export function validReport(e) {
  if (
    !e ||
    ![e.title, e.id, e.publisher].every(validText) ||
    !Number.isFinite(e.time) ||
    !validPlace(e) ||
    !validLocations(e) ||
    typeof e.url !== 'string' ||
    (e.telegramUrl !== undefined && !telegramPost(e.telegramUrl)) ||
    !Object.hasOwn(categories, e.category)
  )
    return false;
  try {
    const url = new URL(e.url);
    return (
      url.protocol === 'https:' &&
      (url.hostname !== 't.me' || telegramPost(e.url)) &&
      !url.username &&
      !url.password &&
      url.pathname !== '/'
    );
  } catch {
    return false;
  }
}

// Keep article identity, wording and publisher links on the root. A nested
// location supplies only geographic fields, even if it carries other keys.
function placeFields({ lat, lon, code, place, precision }) {
  return { lat, lon, code, place, precision };
}

/** Distinct locations in source order for a validated article. */
export function reportLocations(report) {
  if (!report) return [];
  if (!report.locations) return [placeFields(report)];
  const places = [];
  for (const location of report.locations) {
    if (!places.some((p) => samePlace(p, location)))
      places.push(placeFields(location));
  }
  return places;
}

/** Keep one list entry per article, anchored at its first in-view place. */
export function reportInPlaces(report, acceptsPlace) {
  const places = reportLocations(report);
  const visible = places.filter(acceptsPlace);
  if (!visible.length) return null;
  if (visible.length === places.length) return report;
  const result = { ...report, ...visible[0] };
  if (visible.length > 1) result.locations = visible;
  else delete result.locations;
  return result;
}

/** Reattach a selected place to the latest version of its article. */
export function reportAtPlace(report, selectedPlace) {
  if (!report || !selectedPlace || samePlace(report, selectedPlace))
    return report;
  const places = reportLocations(report);
  const index = places.findIndex((p) => samePlace(p, selectedPlace));
  if (index < 0) return report;
  const [location] = places.splice(index, 1);
  return { ...report, ...location, locations: [location, ...places] };
}

// Fit the visible reporting areas, leaving room for the panel on either side.
export function overview(reports) {
  if (!reports.length) return null;
  let west = Infinity,
    east = -Infinity,
    south = Infinity,
    north = -Infinity;
  for (const report of reports) {
    for (const place of reportLocations(report)) {
      west = Math.min(west, place.lon);
      east = Math.max(east, place.lon);
      south = Math.min(south, place.lat);
      north = Math.max(north, place.lat);
    }
  }
  const lat = (south + north) / 2,
    lon = (west + east) / 2;
  const span = Math.max(
    north - south,
    (east - west) * Math.cos((lat * Math.PI) / 180),
  );
  return {
    lat,
    lon,
    height: Math.round(Math.min(18_500_000, Math.max(550_000, span * 245_000))),
  };
}

// Each dot remains on a published place. Group nearby dots in screen space
// instead of inventing offsets. Recompute as the camera zooms or rotates.
export function clusterPoints(points, selectedId, gap = 36) {
  const groups = [];
  const articles = new Map();
  function startGroup(point) {
    const group = { ...point, ids: [point.id] };
    articles.set(group, new Set([point.articleId ?? point.id]));
    groups.push(group);
  }
  const selected = points.find((p) => p.id === selectedId);
  if (selected) startGroup(selected);
  for (const p of points) {
    if (p === selected) continue;
    const found = groups.find(
      (g) => (g.x - p.x) ** 2 + (g.y - p.y) ** 2 < gap ** 2,
    );
    if (found) {
      if (found.report?.place !== p.report?.place) found.mixed = true;
      // Several places from one article can share a dot at low zoom. The
      // badge and report pager count that article once, at the chosen place.
      const seen = articles.get(found);
      const owner = p.articleId ?? p.id;
      if (!seen.has(owner)) {
        seen.add(owner);
        found.ids.push(p.id);
      }
    } else startGroup(p);
  }
  return groups;
}

// Avoid placing a label over a dot or over an earlier label. At low zoom
// a cluster can span several places, so it only gets a numeric badge.
export function placeLabels(groups, selectedId, center = Infinity) {
  const boxes = groups.map(({ x, y }) => ({ x, y, w: 20, h: 20 }));
  const labels = new Map();
  for (const group of groups) {
    if (group.id === selectedId || group.mixed) continue;
    const name = group.report.place.split(',')[0];
    const w = Math.ceil(name.length * 3.4) + 9;
    // Bias edge labels inward so the Data Layers and reports panels have room.
    const dx = group.x > center ? -w - 22 : w + 26;
    const vertical = [
      [0, 32],
      [0, -35],
    ];
    const candidates =
      Number.isFinite(center) && Math.abs(group.x - center) > center * 0.17
        ? [[dx, 0], ...vertical]
        : [...vertical, [dx, 0]];
    for (const [offset, dy] of candidates) {
      const x = group.x + offset;
      const y = group.y + dy;
      if (
        boxes.some(
          (b) => Math.abs(b.x - x) < b.w + w && Math.abs(b.y - y) < b.h + 11,
        )
      )
        continue;
      labels.set(group.id, { name, dy, dx: offset });
      boxes.push({ x, y, w, h: 12 });
      break;
    }
  }
  return labels;
}
