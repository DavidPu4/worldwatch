import test from 'node:test';
import assert from 'node:assert/strict';
import { createStubRenderer } from '../../render/stub/index.js';
import { createTerritoryOverlay } from './territoryOverlay.js';
import {
  readComparison,
  writeComparison,
  wars,
  warView,
  territoryFeatures,
  legend,
  areaLabel,
  licenseURL,
} from './territory.js';

test('every comparison has two ordered, credited dates with drawable regional geometry', (t) => {
  assert.equal(new Set(wars.map((w) => w.id)).size, wars.length);
  const renderer = createStubRenderer();
  const overlay = createTerritoryOverlay(renderer);
  t.after(() => {
    overlay.destroy();
    renderer.destroy();
  });
  for (const war of wars) {
    const { map } = war;
    assert.ok(war.codes.every((c) => /^[A-Z]{2}$/.test(c)));
    assert.match(war.background, /^https:/);
    for (const [w, h] of [
      [390, 830],
      [1185, 848],
      [1920, 1080],
    ]) {
      const v = warView(war, w, h);
      assert.ok(
        Math.abs(v.lat) < 90 && Math.abs(v.lon) < 180 && v.height > 0,
        war.id,
      );
    }
    if (!map) {
      assert.deepEqual(territoryFeatures(map, 'new'), []);
      continue;
    }
    assert.equal(map.id, war.id);
    assert.ok(map.credit && map.note && map.source.startsWith('https://'));
    assert.ok(licenseURL(map.license).startsWith('https://'));
    assert.ok(Date.parse(map.old.date) < Date.parse(map.new.date));
    for (const stamp of [map.old, map.new])
      assert.match(stamp.sha256, /^[0-9a-f]{64}$/);
    for (const mode of ['old', 'new', 'changes']) {
      const features = territoryFeatures(map, mode);
      const visible = legend(map, mode).filter((k) => k.shaded);
      assert.deepEqual(
        features.map((f) => f.properties.fill).sort(),
        visible.map((r) => r.color).sort(),
        war.id + ' ' + mode,
      );
      const count = features.reduce(
        (n, f) =>
          n +
          (f.geometry.type === 'Polygon' ? 1 : f.geometry.coordinates.length),
        0,
      );
      assert.ok(count > 0);
      assert.equal(overlay.show(features), count, war.id + ' ' + mode);
    }
    if (map.groups.length > 1) {
      const delta = map.flow.reduce((v, [gain, loss]) => v + gain - loss, 0);
      assert.ok(
        Math.abs(delta) <= map.groups.length,
        war.id + ' gains and losses balance within rounding',
      );
    }
  }
});

test('single-extent changes and rounding cannot imply a new authority or false precision', () => {
  const kivu = wars.find((w) => w.id === 'drc').map;
  assert.ok(
    legend(kivu, 'changes').every(({ name }) =>
      ['Newly shaded', 'No longer shaded'].includes(name),
    ),
  );
  assert.equal(areaLabel(1256), '1,300');
  assert.equal(areaLabel(0), '—');
});

test('bookmarks preserve the selected edition and leave the camera and other flags intact', () => {
  const location = new URL('http://localhost/?territory=1&intro=0#v=2&lat=10');
  const page = {
    location,
    history: {
      replaceState(_, __, href) {
        location.href = href;
      },
    },
  };
  assert.deepEqual(readComparison(location.searchParams), {
    active: true,
    id: 'ukraine',
    edition: 'new',
  });
  writeComparison(page, 'yemen', 'changes');
  assert.deepEqual(readComparison(location.searchParams), {
    active: true,
    id: 'yemen',
    edition: 'changes',
  });
  writeComparison(page, 'iran', 'old');
  assert.equal(readComparison(location.searchParams).edition, 'new');
  writeComparison(page, null, 'new');
  assert.equal(location.href, 'http://localhost/?intro=0#v=2&lat=10');
});
