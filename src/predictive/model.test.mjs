import assert from 'node:assert/strict';
import test from 'node:test';
import {
  analysisPrompt,
  score,
  simulate,
  recentGrowth,
  atTime,
  httpUrl,
  briefTitle,
  collection,
  generateAnalysis,
  lookup,
  forecastEntries,
  passageHref,
  passageLabel,
  neutralText,
} from './model.js';
import { catalog, lectures, mappedCases } from './lectures.js';

test('all entries have a brief, and only recent subjects appear on the map', () => {
  assert.equal(catalog.length, 204);
  assert.equal(catalog.filter((x) => x.basis === 'guide').length, 15);
  assert.equal(mappedCases[0].id, 'ErPOGZcUDlI');
  assert.equal(forecastEntries(mappedCases[0]).length, 4);
  assert.equal(
    new Set(catalog.flatMap(forecastEntries).map((f) => f.id)).size,
    37,
  );
  for (const entry of catalog) {
    assert.ok(
      entry.summary.length > 70 && entry.question.includes('?'),
      entry.id,
    );
    if (entry.relatedId)
      assert.ok(catalog.some((x) => x.id === entry.relatedId));
    if (entry.basis === 'guide') assert.equal(forecastEntries(entry).length, 0);
    if (forecastEntries(entry).length)
      assert.equal(typeof entry.code, 'string');
    if (!entry.mapped) continue;
    assert.ok(entry.region && entry.code && entry.date >= '2026-05-01');
    assert.ok(Math.abs(entry.lat) < 90 && Math.abs(entry.lon) < 180);
    assert.doesNotMatch(briefTitle(entry), /Octavian|Genghis/i);
  }
});
test('passage links distinguish a chapter, article opening and a timestamp', () => {
  const entry = mappedCases[0];
  const chapter = {
    start: null,
    section: 'Circular financing',
    anchor: 'circular-financing',
  };
  assert.equal(passageLabel(chapter), 'Circular financing');
  assert.equal(
    passageHref(entry, chapter),
    entry.evidenceUrl + '#circular-financing',
  );
  assert.equal(
    passageHref(entry, { start: null, anchor: '' }),
    entry.evidenceUrl,
  );
  assert.equal(passageHref(entry, { start: 82 }), atTime(entry.url, 82));
  assert.equal(passageLabel({ start: 0 }), '0:00');
});
test('the original cases retain unique sources, dates and timestamped references', () => {
  const catalogIds = new Set(catalog.map((x) => x.id));
  assert.equal(catalogIds.size, catalog.length);
  for (const entry of catalog) {
    assert.match(entry.date, /^\d{4}-\d\d-\d\d$/);
    assert.equal(new URL(entry.url).searchParams.get('v'), entry.id);
  }
  assert.equal(new Set(lectures.map((x) => x.id)).size, lectures.length);
  for (const item of lectures) {
    assert.equal(catalogIds.has(item.id), true);
    assert.ok(item.evidenceUrl && item.summary && item.actors.length === 2);
    assert.ok(Math.abs(item.lat) < 90 && Math.abs(item.lon) < 180);
    assert.equal(
      new URL(atTime(item.url, item.timestamp)).searchParams.get('t'),
      item.timestamp + 's',
    );
  }
});
test('the atlas, map labels and model context focus on topics across the whole catalog', () => {
  const names = /jiang|xueqin|professor/i;
  assert.equal(new Set(lectures.map((x) => x.headline)).size, lectures.length);
  for (const item of lectures) {
    assert.ok(item.assessment && item.assessment !== item.summary);
    assert.equal(briefTitle(item), item.headline);
    assert.doesNotMatch(item.assessment + item.question, names);
  }
  for (const item of [...lectures, ...catalog]) {
    assert.doesNotMatch(collection(item) + briefTitle(item), names);
    const prompt = analysisPrompt({
      item,
      country: 'Italy',
      today: '2026-12-15',
      question: 'What could change the outcome?',
      passages: [
        { start: 0, body: 'Professor Jiang here. Today we cover history.' },
      ],
    });
    assert.doesNotMatch(prompt, names);
    assert.match(prompt, /Today we cover history/);
    assert.ok(prompt.length <= 6000);
  }
});

test('source snippets and fresh model output omit the presenter and preserve historical references', async (t) => {
  const source =
    'Prof. Jiang, Jiang Xueqin, Xueqin Jiang and Professor Jiang’s introduction.';
  const keep =
    'Jiang Jie-shu, Jiang Zemin, Jiangsu, Xinjiang and Professor Wang.';
  assert.equal(neutralText(keep), keep);
  t.mock.method(globalThis, 'fetch', async () =>
    Response.json({ text: source, results: [{ start: 0, body: source }] }),
  );
  const [first] = (await lookup({ q: 'introduction' })).results;
  assert.doesNotMatch(first.body, /jiang|xueqin/i);
  assert.match(first.body, /introduction/);
  assert.equal(first.start, 0);
  assert.doesNotMatch(await generateAnalysis('question'), /jiang|xueqin/i);
});
test('a fresh brief tests a hypothesis without copying an archived prediction', () => {
  const item = lectures.find((x) => x.forecast);
  const inputs = {
    item,
    country: 'United States',
    evidence: { growth: [{ year: 2024, value: 1.23 }] },
    today: '2026-12-15',
    passages: [],
  };
  const brief = analysisPrompt({ ...inputs, question: item.question });
  assert.ok(brief.includes(item.assessment));
  assert.ok(!brief.includes(item.forecast));
  assert.doesNotMatch(brief, /2024 = 1.23/);
  const custom = analysisPrompt({
    ...inputs,
    question: 'Make a new economic prediction.',
  });
  assert.ok(!custom.includes(item.forecast));
  assert.match(custom, /2024 = 1.23/);
  assert.ok(
    analysisPrompt({
      ...inputs,
      question: 'Test the archived forecast.',
    }).includes(item.forecast),
  );
});
test('scenario costs apply only during the selected years and compound', () => {
  const inputs = { base: 3, shock: 1, years: 5, duration: 2, strategy: 3 };
  const result = simulate(inputs);
  assert.ok(Math.abs(result.end - 100 * 1.01 ** 2 * 1.03 ** 3) < 1e-8);
  assert.ok(result.gap < 0);
  assert.equal(simulate({ ...inputs, strategy: 0 }).gap, 0);
  assert.equal(
    simulate({ ...inputs, strategy: 1 }).end,
    simulate({ ...inputs, strategy: 2 }).end,
  );
  assert.equal(simulate({ ...inputs, years: 10, shock: 0 }).gap, 0);
  assert.equal(simulate({ ...inputs, years: 1, duration: 1 }).end, 101);
  assert.throws(() => simulate({ ...inputs, years: 1 }));
  assert.throws(() => simulate({ ...inputs, shock: NaN }));
  assert.equal(recentGrowth([]), null);
  assert.equal(
    recentGrowth([111, 2, 3, 4, 5, 6].map((value) => ({ value }))),
    4,
  );
});
test('only resolved decisions enter the score, no default accuracy', () => {
  assert.equal(score([]).rate, null);
  const statuses = [
    'Confirmed',
    'Contradicted',
    'Inconclusive',
    'Open',
    'Open',
  ];
  assert.deepEqual(score(statuses.map((status) => ({ status }))), {
    hits: 1,
    settled: 2,
    open: 2,
    rate: 50,
  });
});
test('model gets selected context, no headline copy or external request target', () => {
  const input = {
    item: lectures[0],
    country: 'United States',
    evidence: {
      growth: [{ year: 2024, value: 1.23 }],
      headlines: [{ title: 'Excluded RSS title' }],
    },
    today: '2026-12-15',
    question: 'What is the alternative?',
    passages: [{ start: 2, body: 'Selected passage' }],
  };
  const prompt = analysisPrompt(input);
  assert.match(prompt, /Selected passage/);
  assert.match(prompt, /2024 = 1.23/);
  assert.doesNotMatch(prompt, /Excluded RSS/);
  assert.match(analysisPrompt({ ...input, branches: true }), /THREE distinct/);
  assert.equal(httpUrl('javascript:alert(1)'), '');
  assert.equal(httpUrl('https://a:b@example.com'), '');
});
