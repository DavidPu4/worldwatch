import '../../testSupport/registerDom.mjs';
import test from 'node:test';
import { nextTick } from 'vue';
import assert from 'node:assert/strict';
import { LayerLifecycle } from '../../data/lifecycle.js';
import { bindRenderer } from '../../render/rendererOf.js';
import { createApplicationConflicts } from './conflicts.js';

test('the conflict panel mounts once per activation and releases its host and frame listeners', async (t) => {
  const viewer = {};
  const frames = new Set();
  const unbind = bindRenderer(viewer, {
    canvas: document.createElement('canvas'),
    frame: {
      on(_, callback) {
        frames.add(callback);
        return () => frames.delete(callback);
      },
    },
    query: { isOccluded: () => false, project: () => null },
  });
  const manager = new LayerLifecycle(viewer);
  t.after(async () => {
    await manager.destroyAll();
    unbind();
    await window.happyDOM.abort();
  });
  let calls = 0;
  const layer = createApplicationConflicts({
    source: {
      async getSnapshot() {
        calls++;
        return { events: [], checked: Date.now(), sources: [] };
      },
    },
  });
  manager.register(layer);
  layer.attachDataManager(manager);
  const hosts = () => document.querySelectorAll('#gev-conflicts').length;
  assert.equal(hosts(), 0);
  assert.equal(calls, 0);
  assert.equal(await manager.setEnabled('conflicts', true), true);
  assert.equal(hosts(), 1);
  assert.equal(frames.size, 1);
  await manager.setEnabled('conflicts', true);
  assert.equal(hosts(), 1);
  assert.equal(calls, 1);
  document
    .querySelector('#gev-conflicts [aria-label="Turn off Conflict Map"]')
    .click();
  await manager.waitForLayerSettled('conflicts');
  assert.equal(manager.isEnabled('conflicts'), false);
  assert.equal(hosts(), 0);
  assert.equal(frames.size, 0);
  await manager.setEnabled('conflicts', true);
  assert.equal(hosts(), 1);
  assert.equal(calls, 2);
  await manager.destroyAll();
  assert.equal(hosts(), 0);
  assert.equal(frames.size, 0);
});

test('the live map keeps the selected article stable when another report arrives', async (t) => {
  const canvas = document.createElement('canvas');
  canvas.getBoundingClientRect = () => ({
    left: 0,
    top: 0,
    width: 900,
    height: 650,
  });
  const viewer = {},
    flights = [];
  const unbind = bindRenderer(viewer, {
    canvas,
    frame: { on: () => () => {} },
    camera: { flyTo: (where) => flights.push(where) },
    query: { project: () => ({ x: 420, y: 335 }), isOccluded: () => false },
  });
  const now = Date.now();
  const event = (id, age) => ({
    id,
    time: now - age * 3600000,
    lat: 50.5,
    lon: 30.5,
    code: 'UA',
    place: 'Kyiv, Ukraine',
    precision: 'city',
    title: 'Published report ' + id,
    publisher: 'News',
    url: 'https://example.org/' + id,
    category: 'Attack',
  });
  const events = [event('a', 1), event('b', 32)];
  events[0].telegramUrl = 'https://t.me/Newsroom/7';
  let offline = false;
  const layer = createApplicationConflicts({
    source: {
      getSnapshot: async () => {
        if (offline) throw Error('unavailable');
        return {
          checked: Date.now(),
          events: [...events],
          sources: [{ name: 'News', state: 'live' }],
        };
      },
    },
  });
  t.after(async () => {
    layer.destroy();
    unbind();
    await window.happyDOM.abort();
  });
  layer.attachShellServices({ runNavigation: (fn) => fn() });
  layer.init(viewer);
  layer.enable(viewer, { visibilityOrigin: 'user' });
  await layer.update();
  await nextTick();
  const find = (selector) =>
    document.querySelector('#gev-conflicts ' + selector);
  const click = async (selector) => {
    find(selector).click();
    await nextTick();
  };
  assert.equal(flights.length, 1);
  assert.equal(find('.cm-dot span').textContent, '2');
  await click('.cm-dot');
  assert.match(find('.cm-popover a').href, /\/a$/);
  await click('[aria-label="Next report here"]');
  assert.match(find('.cm-popover a').href, /\/b$/);
  assert.match(find('.cm-report.cm-active').textContent, /report b/);
  const before = flights.length;
  events.unshift(event('new', 0.25));
  await layer.update();
  await nextTick();
  assert.equal(flights.length, before);
  assert.equal(find('.cm-dot span').textContent, '3');
  assert.match(find('.cm-popover a').href, /\/b$/);
  await click('.cm-segments button');
  assert.equal(layer.getStats().count, 2);
  assert.equal(find('.cm-popover'), null);
  assert.equal(find('.cm-dot span').textContent, '2');
  offline = true;
  await layer.update();
  await nextTick();
  assert.equal(layer.getStats().stale, true);
  assert.match(find('.cm-status').textContent, /Cached/);
  assert.ok(find('.cm-dot'));
  await click('.cm-tg-switch');
  assert.equal(layer.getStats().count, 1);
  assert.equal(find('.cm-telegram-link').href, 'https://t.me/Newsroom/7');
  assert.equal(find('.cm-tg-switch').getAttribute('aria-pressed'), 'true');
  await click('.cm-tg-switch');
  assert.equal(layer.getStats().count, 2);
  assert.equal(find('.cm-dot span').textContent, '2');
});

test('war switches replace overlays and stay independent from feed refresh and availability', async (t) => {
  const viewer = {},
    flights = [];
  let shapes = [],
    disposed = false;
  const canvas = document.createElement('canvas');
  canvas.getBoundingClientRect = () => ({
    left: 0,
    top: 0,
    width: 1185,
    height: 848,
  });
  const unbind = bindRenderer(viewer, {
    canvas,
    frame: { on: () => () => {} },
    query: { project: () => null, isOccluded: () => false },
    camera: { flyTo: (v) => flights.push(v) },
    draw: {
      shapes: () => ({
        set: (v) => {
          shapes = v;
        },
        clear: () => {
          shapes = [];
        },
        dispose: () => {
          disposed = true;
        },
      }),
      lines: () => ({ set() {}, clear() {}, dispose() {} }),
    },
  });
  const layer = createApplicationConflicts({
    source: {
      getSnapshot: async () => {
        throw Error('offline');
      },
    },
  });
  t.after(async () => {
    layer.destroy();
    unbind();
    await window.happyDOM.abort();
  });
  layer.attachShellServices({ runNavigation: (fn) => fn() });
  layer.init(viewer);
  layer.enable(viewer, { visibilityOrigin: 'user' });
  const find = (s) => document.querySelector('#gev-conflicts ' + s);
  const click = async (s) => {
    find(s).click();
    await nextTick();
  };
  await click('.cm-modes button:last-child');
  assert.ok(document.body.classList.contains('territory-open'));
  assert.ok(shapes.length);
  assert.equal(flights.length, 1);
  const national = shapes;
  await click('.ct-editions button:first-child');
  assert.notEqual(shapes, national);
  await click('.ct-editions button:last-child');
  const delta = shapes;
  assert.ok(delta.length);
  assert.equal(find('.ct-toggle input').checked, false);
  await layer.update();
  await nextTick();
  assert.equal(flights.length, 1);
  assert.equal(shapes, delta);
  const choose = async (value) => {
    const picker = find('select[aria-label="Choose war"]');
    picker.value = value;
    picker.dispatchEvent(new Event('change'));
    await nextTick();
  };
  await choose('iran');
  assert.equal(shapes.length, 0);
  assert.ok(find('.ct-reports'));
  await choose('yemen');
  assert.ok(shapes.length);
  assert.equal(flights.length, 3);
  assert.equal(
    find('.ct-editions button:nth-child(2)').getAttribute('aria-pressed'),
    'true',
  );
  await click('.cm-modes button:first-child');
  assert.equal(shapes.length, 0);
  assert.ok(!document.body.classList.contains('territory-open'));
  await click('.cm-modes button:last-child');
  layer.disable();
  assert.ok(disposed);
  assert.ok(!document.body.classList.contains('territory-open'));
});
