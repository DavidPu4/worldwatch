import { fromDegrees } from '../../geo/ellipsoid.js';
import { cssColor, withAlpha } from '../../render/color.js';

let instances = 0;

// The fill closes each ring itself. The draped border needs its first point
// repeated at the end. Keep one set of surface positions for both.
function surfaceRing(ring) {
  if (!Array.isArray(ring)) return null;
  const points = [];
  let area = 0;
  for (const pair of ring) {
    if (!Array.isArray(pair)) return null;
    const [lon, lat] = pair;
    if (
      !Number.isFinite(lon) ||
      Math.abs(lon) > 180 ||
      !Number.isFinite(lat) ||
      Math.abs(lat) > 90
    )
      return null;
    const last = points.at(-1);
    if (last && last[0] === lon && last[1] === lat) continue;
    if (last) {
      const [x, y] = points[0];
      area += (last[0] - x) * (lat - y) - (lon - x) * (last[1] - y);
    }
    points.push(pair);
  }
  if (!area) return null;
  if (points.at(-1)[0] === points[0][0] && points.at(-1)[1] === points[0][1])
    points.pop();
  return points.map(([lon, lat]) => fromDegrees(lon, lat));
}

function appendFeature(feature, fills, borders, outline = false) {
  const { geometry, properties } = feature ?? {};
  if (!geometry || !Array.isArray(geometry.coordinates)) return;
  const polygons =
    geometry.type === 'Polygon'
      ? [geometry.coordinates]
      : geometry.type === 'MultiPolygon'
        ? geometry.coordinates
        : [];
  const base = cssColor(properties?.fill);
  const stroke = cssColor(properties?.stroke);
  if (!base || !stroke) return;
  const opacity = Number.isFinite(properties.opacity)
    ? Math.min(1, Math.max(0, properties.opacity))
    : 0.35;
  const fill = withAlpha(base, base[3] * opacity);
  for (const polygon of polygons) {
    if (!Array.isArray(polygon) || !polygon.length) continue;
    const rings = polygon.map(surfaceRing);
    // A malformed hole invalidates its polygon. Dropping just the hole
    // would color an area the source expressly excluded.
    if (rings.includes(null)) continue;
    const id = outline ? `earlier:${borders.length}` : String(fills.length);
    if (!outline)
      fills.push({
        id,
        geometry: { kind: 'polygon', rings },
        height: 'clampGround',
        fill,
      });
    rings.forEach((ring, i) => {
      borders.push({
        id: `${id}:${i}`,
        positions: [...ring, ring[0]],
        mode: 'draped',
        widthPx: outline ? 1.5 : properties.emphasis ? 4 : 2,
        style: {
          kind: 'solid',
          color: outline ? [0.9, 0.94, 1, 0.54] : stroke,
        },
      });
    });
  }
}

/** One dated snapshot at a time. The native draw sets request their own frames. */
export function createTerritoryOverlay(renderer) {
  const draw = renderer?.draw;
  const prefix = `conflicts:territory:${++instances}`;
  let fills, borders;
  let destroyed = false;

  function clear() {
    fills?.clear();
    borders?.clear();
  }

  return {
    /** Replace the display and return the number of polygon parts drawn. */
    show(features, earlier = []) {
      if (destroyed || !draw?.shapes || !draw?.lines) return 0;
      const shapes = [];
      const lines = [];
      for (const feature of earlier)
        appendFeature(feature, shapes, lines, true);
      if (Array.isArray(features))
        for (const feature of features) appendFeature(feature, shapes, lines);
      if (!shapes.length) {
        clear();
        return 0;
      }
      // Batch the borders separately so every ring stays above the fills.
      const common = { clampTo: 'both', pickable: false };
      fills ??= draw.shapes({
        ...common,
        id: `${prefix}:fills`,
        drawOrder: -1,
      });
      borders ??= draw.lines({
        ...common,
        id: `${prefix}:borders`,
        drawOrder: 0,
      });
      fills.set(shapes);
      borders.set(lines);
      return shapes.length;
    },
    clear,
    destroy() {
      if (destroyed) return;
      destroyed = true;
      fills?.dispose();
      borders?.dispose();
      fills = borders = null;
    },
  };
}
