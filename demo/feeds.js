export const kinds = {
  news: { label: 'World news', color: '#5fe6d5' },
  conflict: { label: 'Conflict', color: '#ff796e' },
  quake: { label: 'Earthquakes', color: '#ffc262' },
  nature: { label: 'Natural events', color: '#86b8ff' },
  case: { label: 'Case study', color: '#75eee0' },
};
export const sources = {
  quake:
    'https://earthquake.usgs.gov/earthquakes/feed/v1.0/summary/2.5_day.geojson',
  nature:
    'https://eonet.gsfc.nasa.gov/api/v3/events?status=open&days=14&limit=80',
};
export function usable(e) {
  return (
    e &&
    Object.hasOwn(kinds, e.kind) &&
    typeof e.title === 'string' &&
    e.title.length <= 260 &&
    typeof e.id === 'string' &&
    typeof e.place === 'string' &&
    typeof e.publisher === 'string' &&
    Number.isFinite(e.lat) &&
    Math.abs(e.lat) <= 90 &&
    Number.isFinite(e.lon) &&
    Math.abs(e.lon) <= 180 &&
    Number.isFinite(e.time) &&
    e.time > 0 &&
    /^https:\/\/[a-z0-9.-]+\//i.test(e.url)
  );
}
export async function readJSON(url) {
  const response = await fetch(url, {
    cache: 'no-cache',
    signal: AbortSignal.timeout(12000),
    credentials: 'omit',
  });
  if (!response.ok) throw new Error('Feed not reachable');
  return response.json();
}
export async function hazards(kind) {
  const data = await readJSON(sources[kind]);
  if (kind === 'quake') {
    return data.features
      .filter(
        (f) =>
          f.geometry?.type === 'Point' && Number.isFinite(f.properties.mag),
      )
      .map(({ id, geometry, properties: p }) => {
        const [lon, lat, depth] = geometry.coordinates;
        return {
          id: 'usgs-' + id,
          kind,
          lat,
          lon,
          place: p.place || 'Earthquake',
          title: p.title,
          time: p.time,
          url: p.url,
          publisher: 'USGS',
          precision: 'epicenter',
          note: 'Depth ' + Number(depth).toFixed(1) + ' km',
        };
      })
      .filter(usable);
  }
  return data.events
    .map((e) => {
      const point = e.geometry
        .filter((g) => g.type === 'Point')
        .sort((a, b) => Date.parse(b.date) - Date.parse(a.date))[0];
      if (!point) return null;
      const [lon, lat] = point.coordinates;
      return {
        id: e.id,
        kind,
        lat,
        lon,
        time: Date.parse(point.date),
        title: e.title,
        place: e.categories[0].title,
        precision: 'reported location',
        publisher: 'NASA EONET',
        url:
          e.sources?.find((s) => s.url?.startsWith('https://'))?.url || e.link,
      };
    })
    .filter(usable);
}
