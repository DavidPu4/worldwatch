import '../testSupport/registerDom.mjs';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createApp, nextTick } from 'vue';
import ForecastDesk from './ForecastDesk.vue';
import { incomingAlerts, locationNote, age } from './monitor.js';

const start = Date.parse('2026-08-10T15:00Z');
const story = (id, props = {}) => ({
  id,
  title: id + ' report',
  time: start - 60_000,
  lat: 43.7,
  lon: -79.4,
  precision: 'city',
  place: 'Toronto, Canada',
  publisher: 'Test source',
  category: 'World',
  priority: 1,
  url: 'https://example.org/' + id,
  ...props,
});
const first = story('Initial', { time: start - 3 * 60_000 });
const quake = story('Quake', {
  precision: 'point',
  time: start - 2 * 60_000,
  category: 'Disaster',
  lat: -10.1234,
  lon: 162.22,
  priority: 2,
});
const alert = story('Urgent', {
  lat: 12.56,
  lon: 43.278,
  priority: 3,
  precision: 'area',
});

test('baseline, severity escalations, aging, and late arrivals are distinguished', () => {
  const seen = new Map();
  assert.deepEqual(incomingAlerts([first, quake], seen, true, start), []);
  assert.deepEqual(incomingAlerts([], seen, false, start), []);
  assert.deepEqual(incomingAlerts([first, quake], seen, false, start), []);
  const promoted = { ...first, priority: 2 };
  const late = story('Late', { priority: 3, time: start - 6 * 3600_000 });
  assert.deepEqual(
    incomingAlerts([promoted, quake, alert, late], seen, false, start),
    [alert, promoted],
  );
  assert.deepEqual(incomingAlerts([first, quake], seen, false, start), []);
  assert.deepEqual(incomingAlerts([promoted], seen, false, start), []);
  incomingAlerts([], seen, false, start + 86400_000);
  assert.equal(seen.size, 0);
  assert.equal(locationNote(first), 'City estimate');
  assert.equal(locationNote(quake), '10.123°S  162.220°E');
  assert.equal(age(alert.time, start), '1m ago');
});

test('the live globe follows new alerts once, respects user controls, preserves other tabs and stops on close', async (t) => {
  const host = document.createElement('div');
  document.body.appendChild(host);
  const canvas = document.createElement('canvas');
  canvas.getBoundingClientRect = () => ({
    width: 840,
    height: 720,
    left: 300,
    top: 72,
  });
  let frame;
  const flights = [];
  const scene = {
    viewer: {},
    renderer: {
      canvas,
      frame: {
        on: (_, f) => {
          frame = f;
          return () => {
            frame = null;
          };
        },
      },
      query: { project: () => ({ x: 420, y: 360 }), isOccluded: () => false },
      camera: { flyTo: (target) => flights.push(target) },
    },
  };
  const bad = story('No location', { lat: null });
  const expired = story('Old', { time: start - 86400_000 });
  const unsafe = story('Bad URL', { url: 'javascript:alert(1)' });
  let items = [first, quake, bad, expired, unsafe];
  let calls = 0,
    offline = false;
  t.mock.timers.enable({
    apis: ['Date', 'setTimeout', 'setInterval'],
    now: start,
  });
  t.mock.method(globalThis, 'fetch', async (path) => {
    if (path.includes('search')) return Response.json({ ids: [] });
    assert.equal(path, '/api/predictive/monitor');
    calls++;
    if (offline) throw new Error('Offline');
    return Response.json({
      events: items,
      sources: [{ name: 'Test source', state: 'live', at: Date.now() }],
      checked: Date.now(),
    });
  });
  const app = createApp(ForecastDesk, { scene });
  let open = true;
  t.after(async () => {
    if (open) app.unmount();
    host.remove();
    t.mock.timers.reset();
    await window.happyDOM.abort();
  });
  const settle = async () => {
    await new Promise((resolve) => setImmediate(resolve));
    await nextTick();
  };
  const tick = async (ms) => {
    t.mock.timers.tick(ms);
    await settle();
  };
  const click = async (selector) => {
    const el = host.querySelector(selector);
    assert.ok(el, selector);
    el.click();
    await settle();
  };
  const popup = () => host.querySelector('.ph-story-popup');
  app.mount(host);
  await settle();
  assert.equal(calls, 1);
  assert.equal(host.querySelectorAll('.ph-wire-row').length, 2);
  assert.deepEqual(flights.at(-1), {
    lat: quake.lat,
    lon: quake.lon,
    height: 11200000,
  });
  assert.match(popup().textContent, /Epicenter/);
  assert.equal(
    host.querySelector('.ph-event-anchor').style.transform,
    'translate3d(720px,432px,0)',
  );
  await click('[aria-label="Close news popup"]');
  assert.equal(popup(), null);
  await click('.ph-focused');
  assert.match(popup().textContent, /Quake report/);
  const prior = flights.length;
  await tick(60000);
  assert.equal(calls, 2);
  assert.equal(flights.length, prior);
  items = [
    first,
    quake,
    alert,
    story('Second', { priority: 2, lon: -9.52, time: start + 50000 }),
  ];
  await tick(60000);
  assert.match(popup().textContent, /Urgent report/);
  assert.equal(flights.at(-1).lon, alert.lon);
  await tick(15000);
  assert.match(popup().textContent, /Second report/);
  assert.equal(flights.at(-1).lon, -9.52);
  await click('.ph-follow');
  items.push(story('Muted', { priority: 3, time: Date.now() }));
  await tick(45000);
  assert.match(popup().textContent, /Second report/);
  await click('.ph-news-toast');
  assert.match(popup().textContent, /Muted report/);
  await click('.ph-tour');
  await tick(15000);
  assert.doesNotMatch(popup().textContent, /Muted report/);
  await click('[aria-label="Next report"]');
  assert.equal(
    host.querySelector('.ph-tour').getAttribute('aria-pressed'),
    'false',
  );
  await click('nav button:nth-child(2)');
  items.push(story('While reading', { time: Date.now(), priority: 2 }));
  await tick(60000);
  assert.match(
    host.querySelector('.ph-news-toast').textContent,
    /While reading/,
  );
  assert.match(host.textContent, /Strategy library/);
  await click('.ph-news-toast button');
  assert.match(popup().textContent, /While reading/);
  assert.equal(
    host.querySelector('.ph-follow').getAttribute('aria-checked'),
    'false',
  );
  offline = true;
  await tick(60000);
  assert.match(host.textContent, /Updates paused/);
  assert.match(popup().textContent, /While reading/);
  offline = false;
  await tick(60000);
  assert.doesNotMatch(host.textContent, /Updates paused/);
  const count = calls;
  app.unmount();
  open = false;
  await tick(120000);
  assert.equal(frame, null);
  assert.equal(calls, count);
});
