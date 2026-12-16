import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  newPrediction,
  restorePredictions,
  reviewPrediction,
} from './tracker.js';
import { score } from './model.js';

const sample = {
  id: 'alpha',
  date: '2023-02-01',
  timestamp: 35,
  code: 'KR',
  forecast: 'Example forecast',
  url: 'https://www.youtube.com/watch?v=alpha',
};
const items = new Map([
  ['alpha', sample],
  ['beta', { id: 'beta', forecast: null }],
]);

test('archived forecasts and their citations come from curated source records', () => {
  const original = restorePredictions(items, []);
  assert.equal(original.length, 1);
  const [seed] = original;
  assert.equal(seed.id, 'lecture-alpha');
  assert.equal(seed.source, sample.url + '&t=35s');
  assert.throws(
    () => reviewPrediction({ ...seed, date: '2000-01-01' }, seed, ''),
    /fixed/,
  );
  const modified = {
    ...seed,
    claim: 'Replaced',
    date: '',
    source: 'invalid',
    notes: 'My criteria',
  };
  const [restored] = restorePredictions(items, [modified]);
  assert.deepEqual(restored, { ...seed, notes: 'My criteria' });
});

test('refreshing archived wording preserves existing reviews and personal records verbatim', () => {
  const [seed] = restorePredictions(items, []);
  const old = {
    ...seed,
    origin: 'Lecture',
    claim: 'Earlier source wording',
    due: '2028-01-01',
    notes: 'Owner notes, retained verbatim.',
    status: 'Inconclusive',
    log: [
      {
        at: '2026-11-10T14:00:00Z',
        status: 'Inconclusive',
        evidence: 'Older citation and notes.',
      },
    ],
  };
  const personal = reviewPrediction(
    newPrediction('US', {
      claim: 'My version',
      notes: 'Personal evidence',
      origin: 'AI-assisted',
    }),
    null,
    '',
  );
  const [unchanged, updated] = restorePredictions(
    items,
    JSON.parse(JSON.stringify([personal, old])),
  );
  assert.deepEqual(unchanged, personal);
  assert.deepEqual(updated, {
    ...old,
    claim: sample.forecast,
    origin: 'Archived forecast',
  });
  assert.equal(old.claim, 'Earlier source wording');
});

test('each forecast keeps its own citation and reviews when the source gains more claims', () => {
  const [old] = restorePredictions(items, []);
  const reviewed = reviewPrediction(
    {
      ...old,
      status: 'Confirmed',
      notes: 'Check next year',
      due: '2028-01-01',
    },
    old,
    'Observed in the original report.',
  );
  const item = {
    ...sample,
    evidenceUrl: 'https://example.org/transcript/#overview',
    forecasts: [
      {
        key: 'growth',
        claim: 'Second claim',
        anchor: 'growth',
        horizon: '2028',
        signal: 'Employment',
      },
      { claim: 'Updated wording' },
      { key: 'prices', claim: 'Third claim', start: 0 },
    ],
  };
  const expanded = new Map([[item.id, item]]);
  const [growth, original, prices] = restorePredictions(expanded, [reviewed]);
  assert.equal(original.id, old.id);
  assert.deepEqual(original, { ...reviewed, claim: 'Updated wording' });
  assert.equal(growth.id, 'lecture-alpha-growth');
  assert.equal(growth.source, 'https://example.org/transcript/#growth');
  assert.equal(growth.timestamp, null);
  assert.equal(growth.status, 'Open');
  assert.equal(growth.horizon, '2028');
  assert.equal(growth.signal, 'Employment');
  assert.equal(prices.timestamp, 0);
  assert.equal(prices.source, sample.url);
  const saved = reviewPrediction({ ...growth, notes: 'My notes' }, growth, '');
  item.forecasts.reverse();
  const reordered = restorePredictions(expanded, [
    { ...saved, horizon: 'Wrong', signal: 'Wrong', source: 'Wrong' },
    original,
    prices,
  ]);
  assert.deepEqual(reordered, [prices, original, saved]);
});

test('missing timestamps stay absent and unavailable transcript links fall back to the video', () => {
  const entry = {
    ...sample,
    timestamp: null,
    forecasts: [
      { claim: 'No timestamp' },
      {
        key: 'related',
        claim: 'Video segment',
        anchor: 'section-2',
        start: 82,
      },
    ],
  };
  const [untimed, timed] = restorePredictions(new Map([[entry.id, entry]]), []);
  assert.equal(untimed.source, sample.url);
  assert.equal(untimed.timestamp, null);
  assert.equal(timed.source, sample.url + '&t=82s');
  assert.equal(timed.timestamp, 82);
});

test('only a global archived forecast can be reviewed without a country', () => {
  const globalItems = new Map([[sample.id, { ...sample, code: '' }]]);
  const [entry] = restorePredictions(globalItems, []);
  const saved = reviewPrediction(
    { ...entry, status: 'Inconclusive' },
    entry,
    'No global data available.',
  );
  assert.deepEqual(restorePredictions(globalItems, [saved]), [saved]);
  const personal = newPrediction('', { claim: 'No country' });
  assert.throws(() => reviewPrediction(personal, null, ''), /country/);
  assert.throws(
    () => reviewPrediction({ ...entry, code: 'US' }, entry, ''),
    /fixed/,
  );
  assert.throws(
    () => restorePredictions(items, [{ ...personal, id: 'local-123' }]),
    /Unrecognized/,
  );
});

test('duplicate archive keys cannot merge independent forecast histories', () => {
  const forecasts = [
    { claim: 'First', key: 'duplicate' },
    { claim: 'Second', key: 'duplicate' },
  ];
  assert.throws(
    () =>
      restorePredictions(new Map([[sample.id, { ...sample, forecasts }]]), []),
    /Duplicate archived forecast/,
  );
});

test('simulation and AI drafts are personal entries and require distinct evidence for rulings', () => {
  const draft = newPrediction('US', {
    origin: 'Simulation',
    code: 'IT',
    itemId: 'alpha',
    claim: 'An outcome',
    notes: 'Model summary',
    due: '2099-12-31',
  });
  const saved = reviewPrediction(draft, null, '');
  assert.match(saved.id, /^local-/);
  assert.equal(saved.origin, 'Simulation');
  assert.equal(saved.code, 'IT');
  assert.equal(saved.due, '2099-12-31');
  assert.throws(
    () => reviewPrediction({ ...saved, status: 'Confirmed' }, saved, '  '),
    /evidence/,
  );
  const when = new Date('2099-12-31T14:00:00Z');
  const ruled = reviewPrediction(
    { ...saved, status: 'Confirmed' },
    saved,
    ' Report found ',
    when,
  );
  assert.deepEqual(ruled.log, [
    { at: when.toISOString(), status: 'Confirmed', evidence: 'Report found' },
  ]);
  assert.equal(saved.log.length, 0);
  const stored = restorePredictions(items, JSON.parse(JSON.stringify([ruled])));
  assert.deepEqual(score(stored), { hits: 1, settled: 1, open: 1, rate: 100 });
  const ai = newPrediction('US', { origin: 'AI-assisted', notes: 'Summary' });
  assert.throws(() => reviewPrediction(ai, null, ''), /prediction/);
  assert.equal(ai.origin, 'AI-assisted');
});

test('changing a scored claim preserves its history and requires a new decision', () => {
  const record = reviewPrediction(
    newPrediction('KR', { claim: 'First draft' }),
    null,
    '',
  );
  const ruled = reviewPrediction(
    { ...record, status: 'Contradicted' },
    record,
    'Source',
  );
  const edit = { ...ruled, claim: 'Different question', code: 'JP' };
  assert.throws(() => reviewPrediction(edit, ruled, ''), /evidence/);
  const reopened = reviewPrediction({ ...edit, status: 'Open' }, ruled, '');
  assert.equal(reopened.log.at(-1).previousClaim, record.claim);
  assert.equal(reopened.log.at(-1).previousCode, 'KR');
  assert.equal(score([reopened]).rate, null);
  assert.throws(
    () => reviewPrediction({ ...record, due: '1900-01-01' }, record, ''),
    /precede/,
  );
});

test('corrupt or duplicate stored records cannot be silently overwritten', () => {
  const [seed] = restorePredictions(items, []);
  for (const value of [
    null,
    [seed, seed],
    [{ ...seed, log: [null] }],
    [{ ...seed, status: 'Inconclusive' }],
  ])
    assert.throws(() => restorePredictions(items, value), /Invalid tracker/);
});
