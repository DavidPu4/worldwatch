import test from 'node:test';
import assert from 'node:assert/strict';
import { createStubRenderer } from '../../render/stub/index.js';
import { fromDegrees } from '../../geo/ellipsoid.js';
import { createTerritoryOverlay } from './territoryOverlay.js';

function rectangle(x, y, side) {
  return [
    [x, y],
    [x + side, y],
    [x + side, y + side],
    [x, y + side],
    [x, y],
  ];
}

const feature = (coordinates, type = 'Polygon', opacity = 0.35) => ({
  type: 'Feature',
  properties: { fill: '#ff8000', stroke: '#00f', opacity },
  geometry: { type, coordinates },
});

function fixture(t) {
  const renderer = createStubRenderer();
  const overlay = createTerritoryOverlay(renderer);
  t.after(() => {
    overlay.destroy();
    renderer.destroy();
  });
  const sets = () => renderer.testing.sets().map(renderer.testing.setRecord);
  return { renderer, overlay, sets };
}

test('multipolygons retain each hole and border in non-pickable surface batches', (t) => {
  const { overlay, sets } = fixture(t);
  const outer = rectangle(0, 0, 5);
  const hole = rectangle(1, 1, 1).reverse();
  const island = rectangle(10, 10, 1);
  const features = [
    feature([[outer, hole], [island]], 'MultiPolygon'),
    feature([rectangle(-6, -9, 2)], 'Polygon', 0),
  ];
  const copy = structuredClone(features);
  assert.equal(overlay.show(features), 3);
  assert.deepEqual(features, copy);
  const [shapes, lines] = sets();
  assert.equal(shapes.kind, 'shapes');
  assert.equal(lines.kind, 'lines');
  for (const set of [shapes, lines]) {
    assert.equal(set.spec.pickable, false);
    assert.equal(set.spec.clampTo, 'both');
  }
  assert.ok(lines.spec.drawOrder > shapes.spec.drawOrder);
  const fills = [...shapes.items.values()];
  assert.deepEqual(
    fills.map((f) => f.geometry.rings.length),
    [2, 1, 1],
  );
  assert.equal(fills[0].height, 'clampGround');
  assert.equal(fills[0].geometry.kind, 'polygon');
  assert.deepEqual(fills[0].fill, [1, 128 / 255, 0, 0.35]);
  assert.equal(fills[2].fill[3], 0);
  const rings = fills.flatMap((f) => f.geometry.rings);
  assert.equal(lines.items.size, 4);
  for (const [i, line] of [...lines.items.values()].entries()) {
    assert.equal(line.mode, 'draped');
    assert.equal(line.style.kind, 'solid');
    assert.deepEqual(line.style.color, [0, 0, 1, 1]);
    assert.deepEqual(line.positions, [...rings[i], rings[i][0]]);
  }
  assert.deepEqual(
    rings[1],
    hole.slice(0, -1).map(([x, y]) => fromDegrees(x, y)),
  );
});

test('an invalid hole cannot be painted over and valid siblings remain visible', (t) => {
  const { overlay, sets } = fixture(t);
  const outer = rectangle(0, 0, 4);
  const invalid = rectangle(0, 0, 1);
  invalid[1][0] = NaN;
  const open = rectangle(10, 20, 1).slice(0, -1);
  open.unshift(open[0]);
  assert.equal(
    overlay.show([
      null,
      feature([outer], 'LineString'),
      feature([rectangle(0, 89, 2)]),
      feature([
        [
          [0, 0],
          [1, 0],
          [2, 0],
          [0, 0],
        ],
      ]),
      feature([[outer, invalid], [open]], 'MultiPolygon'),
    ]),
    1,
  );
  const [shapes, lines] = sets();
  assert.equal(shapes.items.size, 1);
  assert.equal(lines.items.size, 1);
  const border = [...lines.items.values()][0].positions;
  assert.equal(border.length, 5);
  assert.deepEqual(border[0], fromDegrees(10, 20));
  assert.deepEqual(border[0], border.at(-1));
});

test('replacement, clearing and disposal remove stale geometry without touching other owners', (t) => {
  const { renderer, overlay, sets } = fixture(t);
  const second = createTerritoryOverlay(renderer);
  const a = feature([rectangle(-10, -10, 2)]);
  const b = feature([rectangle(5, 10, 1)]);
  overlay.clear();
  assert.equal(sets().length, 0);
  overlay.show([a, b]);
  const first = sets();
  second.show([b]);
  assert.equal(sets().length, 4);
  overlay.show([b]);
  assert.deepEqual(
    first.map((set) => set.items.size),
    [1, 1],
  );
  overlay.clear();
  assert.deepEqual(
    first.map((set) => set.items.size),
    [0, 0],
  );
  overlay.show([a]);
  overlay.show([]);
  assert.deepEqual(
    first.map((set) => set.items.size),
    [0, 0],
  );
  overlay.show([b]);
  overlay.destroy();
  overlay.destroy();
  assert.equal(overlay.show([a]), 0);
  assert.deepEqual(
    sets().map((set) => set.items.size),
    [1, 1],
  );
  second.destroy();
  assert.deepEqual(sets(), []);
});

test('a host without native drawing ports remains usable', () => {
  const overlay = createTerritoryOverlay({ draw: {} });
  assert.equal(overlay.show([feature([rectangle(0, 0, 1)])]), 0);
  overlay.clear();
  overlay.destroy();
});

test('the earlier map in Changes supplies context lines without filling unchanged areas', (t) => {
  const { overlay, sets } = fixture(t);
  assert.equal(
    overlay.show(
      [feature([rectangle(1, 1, 0.25)])],
      [feature([rectangle(0, 0, 3)])],
    ),
    1,
  );
  const [shapes, lines] = sets();
  assert.equal(shapes.items.size, 1);
  assert.equal(lines.items.size, 2);
  const [reference, change] = [...lines.items.values()];
  assert.ok(reference.style.color[3] < change.style.color[3]);
  assert.ok(reference.widthPx < change.widthPx);
});
