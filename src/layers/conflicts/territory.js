import maps from './territories.json' with { type: 'json' };

// Broad regional views. Some conflicts cross borders or have only a local
// map, so report coverage and the footprint of the shading may differ.
export const wars = [
  [
    'ukraine',
    'Russia–Ukraine',
    'UA RU',
    48.6,
    32.65,
    2080,
    'Russo-Ukrainian_war',
  ],
  ['gaza', 'Israel–Palestine · Gaza', 'PS IL', 31.42, 34.38, 84, 'Gaza_war'],
  ['yemen', 'Yemen', 'YE', 15.7, 48.2, 2130, 'Yemeni_civil_war_(2014–present)'],
  ['iran', 'Iran', 'IR', 32.25, 54.5, 2920, '2026_Iran_war'],
  [
    'sudan',
    'Sudan',
    'SD',
    15.9,
    30.7,
    2940,
    'Sudanese_civil_war_(2023–present)',
  ],
  ['syria', 'Syria', 'SY', 35, 39.4, 1170, 'Aftermath_of_the_Syrian_civil_war'],
  ['myanmar', 'Myanmar', 'MM', 18.9, 97, 3500, 'Myanmar_conflict'],
  ['drc', 'DR Congo · North Kivu', 'CD', -1.2, 29, 510, 'M23_campaign'],
  ['somalia', 'Somalia', 'SO', 5.2, 46.9, 2690, 'Somali_Civil_War'],
  ['mali', 'Sahel · Mali', 'ML NE BF', 17.5, -3.5, 2850, 'War_in_the_Sahel'],
  ['afghanistan', 'Afghanistan', 'AF', 34, 66.5, 2070, 'Afghan_conflict'],
  ['cameroon', 'Cameroon', 'CM', 5.9, 12.8, 1840, 'Anglophone_Crisis'],
  [
    'car',
    'Central African Republic',
    'CF',
    6.6,
    21.1,
    1960,
    'Central_African_Republic_Civil_War',
  ],
  ['colombia', 'Colombia', 'CO', 4.2, -73, 2790, 'Colombian_conflict'],
  ['ecuador', 'Ecuador', 'EC', -1.5, -78, 1220, 'Ecuadorian_conflict'],
  [
    'ethiopia',
    'Ethiopia',
    'ET',
    9,
    40,
    2200,
    'Ethiopian_civil_conflict_(2018–present)',
  ],
  ['haiti', 'Haiti', 'HT', 18.96, -72.7, 480, 'Haitian_crisis'],
  ['mexico', 'Mexico', 'MX', 23.5, -101, 4090, 'Mexican_drug_war'],
  ['nigeria', 'Nigeria', 'NG', 9.3, 8.7, 2040, 'Communal_conflicts_in_Nigeria'],
  ['pakistan', 'Pakistan', 'PK', 30.4, 69.5, 2540, 'Terrorism_in_Pakistan'],
  ['venezuela', 'Venezuela', 'VE', 7, -65, 2200, 'Crisis_in_Venezuela'],
].map(([id, name, codes, lat, lon, km, article]) => ({
  id,
  name,
  codes: codes.split(' '),
  view: { lat, lon, height: km * 1000 },
  background: 'https://en.wikipedia.org/wiki/' + article,
  map: maps[id],
}));

export const warIndex =
  'https://en.wikipedia.org/w/index.php?title=List_of_ongoing_armed_conflicts&oldid=1391235345';
export const colors = [
  '#54baff',
  '#ff6663',
  '#ffcc50',
  '#b597ff',
  '#63deaf',
  '#ff92cc',
];
export const dateLabel = (iso) =>
  new Date(iso + 'T12:00Z').toLocaleDateString('en-GB', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
    timeZone: 'UTC',
  });
export const areaLabel = (km) =>
  km ? Number(km.toPrecision(2)).toLocaleString('en-US') : '—';

export function legend(map, edition) {
  if (!map) return [];
  const delta = edition === 'changes';
  const single = delta && map.groups.length === 1;
  const names = single ? ['Newly shaded', 'No longer shaded'] : map.groups;
  return names
    .map((name, i) => ({
      name,
      color: colors[i],
      group: i,
      shaded: (delta ? map.changes : map[edition].areas).some(
        (a) => a.group === i,
      ),
      flow: single ? [map.flow[0][i], 0] : map.flow?.[i],
    }))
    .filter(({ shaded, flow }) => shaded || (!single && flow?.some(Boolean)));
}

export function territoryFeatures(map, edition) {
  if (!map) return [];
  const changes = edition === 'changes';
  const source = changes ? map.changes : map[edition].areas;
  return (source ?? []).map(({ group, geometry }) => ({
    type: 'Feature',
    geometry,
    properties: {
      fill: colors[group],
      stroke: colors[group],
      opacity: changes ? 0.88 : 0.44,
      emphasis: changes,
    },
  }));
}

export function licenseURL(license) {
  if (license === 'ODbL 1.0')
    return 'https://opendatacommons.org/licenses/odbl/1-0/';
  if (license.startsWith('CC0'))
    return 'https://creativecommons.org/publicdomain/zero/1.0/';
  if (license === 'CC BY 4.0')
    return 'https://creativecommons.org/licenses/by/4.0/';
  return 'https://creativecommons.org/licenses/by-sa/4.0/';
}

// Fit the union of both dates in the space left between the side rails.
// Using the same frame for both makes the changes easier to compare.
export function warView(war, width, height) {
  if (!war.map || !width || !height) return war.view;
  let west = 180,
    east = -180,
    south = 90,
    north = -90;
  for (const edition of [war.map.old, war.map.new]) {
    for (const { geometry } of edition?.areas ?? []) {
      const polygons =
        geometry.type === 'Polygon'
          ? [geometry.coordinates]
          : geometry.coordinates;
      for (const [outer] of polygons) {
        for (const [lon, lat] of outer) {
          west = Math.min(west, lon);
          east = Math.max(east, lon);
          south = Math.min(south, lat);
          north = Math.max(north, lat);
        }
      }
    }
  }
  const midLat = (south + north) / 2;
  const longitudeKm = 111.2 * Math.cos((midLat * Math.PI) / 180);
  const stacked = width <= 915 || height <= 560;
  const left = stacked ? 24 : width <= 1100 ? 250 : 285;
  const right = stacked
    ? 24
    : width <= 1100
      ? 330
      : Math.min(388, Math.max(324, width * 0.26)) +
        Math.min(56, width * 0.04) +
        22;
  const top = stacked ? 86 : 151;
  const bottom = stacked ? height * (width <= 600 ? 0.42 : 0.49) + 92 : 130;
  const kmPerPixel = Math.max(
    ((east - west) * longitudeKm) / Math.max(250, width - left - right),
    ((north - south) * 111.2) / Math.max(185, height - top - bottom),
  );
  return {
    lat: midLat + ((top - bottom) * kmPerPixel) / 222.4,
    lon: (west + east) / 2 + ((right - left) * kmPerPixel) / (2 * longitudeKm),
    height: Math.round((kmPerPixel * Math.max(width, height) * 1000) / 1.155),
  };
}

// A shared camera may be restored before the panel mounts. Restore the
// matching comparison as well, without replacing the camera's hash.
export function readComparison(params) {
  const key = params.get('territory');
  const war = wars.find((w) => w.id === (key === '1' ? 'ukraine' : key));
  const requested = params.get('comparison');
  const edition =
    war?.map?.old && ['old', 'changes'].includes(requested) ? requested : 'new';
  return { active: !!war, id: war?.id ?? 'ukraine', edition };
}

export function writeComparison(page, id, edition) {
  if (!page.location?.href || !page.history?.replaceState) return;
  const url = new URL(page.location.href);
  if (id) url.searchParams.set('territory', id);
  else url.searchParams.delete('territory');
  if (id && edition !== 'new') url.searchParams.set('comparison', edition);
  else url.searchParams.delete('comparison');
  page.history.replaceState(page.history.state, '', url.href);
}
