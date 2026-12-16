import '../testSupport/registerDom.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import { createApp, nextTick } from 'vue';
import ForecastDesk from './ForecastDesk.vue';
import { trackerKey } from './tracker.js';

test('map selection, analyst, trade paths, tracker saves, and cleanup', async (t) => {
  const host = document.body.appendChild(document.createElement('div'));
  const canvas = document.createElement('canvas');
  const flights = [];
  let release = false;
  const scene = {
    viewer: {},
    renderer: {
      canvas,
      frame: {
        on: () => () => {
          release = true;
        },
      },
      query: { isOccluded: () => false, project: () => ({ x: 100, y: 100 }) },
      camera: { flyTo: (value) => flights.push(value) },
    },
  };
  const evidence = {
    growth: [{ year: 2024, value: 3 }],
    trade: [],
    inflation: [],
    country: 'Italy',
    headlines: [],
    errors: [],
  };
  const prompts = [];
  t.mock.method(globalThis, 'fetch', async (path, opts) => {
    if (path.includes('monitor'))
      return Response.json({
        checked: Date.now(),
        sources: [{ name: 'News', state: 'live' }],
        events: [],
      });
    if (path.includes('search'))
      return Response.json({
        ids: ['ErPOGZcUDlI'],
        results: path.includes('preview=1')
          ? [
              {
                id: 'ErPOGZcUDlI',
                start: null,
                position: 22,
                section: 'Circular financing',
                anchor: 'circular-financing',
                body: 'A relevant passage about financing.',
              },
            ]
          : [],
      });
    if (path.includes('evidence'))
      return Response.json({ ...evidence, code: path.split('=').at(-1) });
    if (opts?.method === 'POST') {
      prompts.push(JSON.parse(opts.body).prompt);
      return Response.json({
        text: 'interpretation: Answer from local AI\n\nAlternative — A second view.\n\nEvidence\nCheck the record.',
      });
    }
    return Response.json({ model: 'Qwen', available: true });
  });
  const app = createApp(ForecastDesk, { scene });
  t.after(async () => {
    host.remove();
    localStorage.removeItem(trackerKey);
    await window.happyDOM.abort();
  });
  app.mount(host);
  const button = (name) =>
    [...host.querySelectorAll('button')].find((el) =>
      el.textContent.includes(name),
    );
  const settle = async () => {
    await nextTick();
    await new Promise((resolve) => setImmediate(resolve));
    await nextTick();
  };
  const click = async (name) => {
    const target = button(name);
    assert.ok(target, name);
    target.click();
    await settle();
  };
  await settle();
  assert.match(host.textContent, /Breaking news/);
  await click('Atlas');
  assert.equal(flights.at(-1).lon, -121.9552);
  assert.doesNotMatch(host.textContent, /Octavian|Genghis/i);
  assert.equal(host.querySelectorAll('.ph-forecast').length, 4);
  assert.match(
    host.querySelector('.ph-right').textContent,
    /withdraws the November prediction/,
  );
  await click('Compare the November prediction');
  assert.match(
    host.querySelector('.ph-right').textContent,
    /explicitly withdrew/,
  );
  await click('Read the December correction');
  await click('Review in Tracker');
  assert.match(
    host.querySelector('.ph-right').textContent,
    /congressional scrutiny/,
  );
  await click('Atlas');
  assert.match(host.textContent, /Strategic assessment/);
  assert.equal(host.querySelector('.ph-right details').open, false);
  await click('Archive');
  assert.doesNotMatch(host.textContent, /jiang|xueqin/i);
  assert.equal(host.querySelectorAll('.ph-abstract').length, 204);
  const priorFlights = flights.length;
  await click('What Octavian inherited');
  assert.equal(flights.length, priorFlights);
  assert.equal(host.querySelector('.ph-pins .ph-focused'), null);
  assert.doesNotMatch(host.querySelector('.ph-pins').textContent, /Rome/);
  assert.notEqual(flights.at(-1).lon, 12.49);
  await click('Transcripts');
  assert.match(
    host.querySelector('.ph-right').textContent,
    /A relevant passage about financing/,
  );
  assert.equal(host.querySelector('.ph-quote a').hash, '#circular-financing');
  assert.match(
    host.querySelector('.ph-quote a').textContent,
    /Circular financing/,
  );
  await click('Mapped');
  const entry = host.querySelectorAll('.ph-row')[1];
  entry.click();
  await settle();
  assert.ok(flights.at(-1).lon < 0);
  await click('Generate AI brief');
  assert.equal(prompts.length, 1);
  assert.match(prompts[0], /Huang’s departure/);
  assert.match(host.textContent, /AI strategy brief/);
  assert.equal(host.querySelectorAll('.ph-answer h3').length, 3);
  assert.equal(
    host.querySelector('.ph-answer p').textContent,
    'Answer from local AI',
  );
  await click('Refresh');
  assert.equal(prompts.length, 1);
  await click('Atlas');
  await click('Analyst');
  assert.equal(prompts.length, 1);
  await click('Analyze locally');
  assert.equal(prompts.length, 2);
  assert.ok(host.textContent.includes('Answer from local AI'));
  await click('Simulator');
  await click('10 years');
  await click('Track scenario');
  assert.ok(host.querySelector('textarea').value.includes('real GDP'));
  const confirm = (window.confirm = t.mock.fn(() => false));
  t.after(() => {
    delete window.confirm;
  });
  await click('Atlas');
  assert.equal(confirm.mock.callCount(), 1);
  assert.ok(host.querySelector('textarea').value.includes('real GDP'));
  await click('Save prediction');
  assert.equal(
    JSON.parse(localStorage.getItem(trackerKey))[0].origin,
    'Simulation',
  );
  await click('Atlas');
  await click('Tracker');
  assert.ok(host.querySelector('textarea').value.includes('real GDP'));
  await click('Simulator');
  await click('Custom scenario');
  await click('Explore three paths');
  assert.ok(host.textContent.includes('Answer from local AI'));
  app.unmount();
  assert.ok(release);
  assert.ok(!document.body.classList.contains('ph-open'));
});
