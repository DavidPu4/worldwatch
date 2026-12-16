import { forecastEntries, passageHref, verdicts } from './model.js';
import { countries } from './evidence.js';

export const trackerKey = 'gev.predictive.tracker.v1';
export const archiveOrigin = 'Archived forecast';
const origins = ['Personal', 'AI-assisted', 'Simulation'];
// i18n-ignore: Open is the persisted verdict identifier used by scoring and exports.
const blank = () => ({ due: '', status: 'Open', notes: '', log: [] });
export const utcDay = () => new Date().toISOString().slice(0, 10);

export function newPrediction(code, draft = {}) {
  return {
    ...blank(),
    code: draft.code || code,
    id: '',
    date: utcDay(),
    itemId: draft.itemId || '',
    origin: origins.includes(draft.origin) ? draft.origin : 'Personal',
    claim: draft.claim || '',
    notes: draft.notes || '',
    due: draft.due || '',
  };
}

// Keep the original ID prefix so older reviews stay attached to the same
// source. Refresh the summary and citation without touching personal notes.
export function restorePredictions(items, stored) {
  const seeds = new Map();
  for (const item of items.values()) {
    for (const entry of forecastEntries(item)) {
      if (seeds.has(entry.id)) throw new Error('Duplicate archived forecast');
      seeds.set(entry.id, {
        ...blank(),
        id: entry.id,
        origin: archiveOrigin,
        itemId: item.id,
        code: item.code,
        claim: entry.claim,
        date: item.date,
        source: passageHref(item, entry),
        timestamp:
          entry.anchor && item.evidenceUrl
            ? null
            : (entry.start ?? item.timestamp ?? null),
        ...(entry.horizon != null ? { horizon: entry.horizon } : {}),
        ...(entry.signal != null ? { signal: entry.signal } : {}),
      });
    }
  }
  const personal = [];
  const seen = new Set();
  if (!Array.isArray(stored)) throw new Error('Invalid tracker data');
  for (const row of stored) {
    if (
      typeof row?.id !== 'string' ||
      seen.has(row.id) ||
      !Array.isArray(row.log) ||
      !verdicts.includes(row.status) ||
      row.log.some(
        (entry) =>
          typeof entry?.at !== 'string' ||
          !verdicts.includes(entry.status) ||
          typeof entry.evidence !== 'string',
      ) ||
      (row.status !== 'Open' &&
        !(
          row.log.at(-1)?.status === row.status &&
          row.log.at(-1).evidence.trim()
        )) ||
      typeof row.notes !== 'string' ||
      typeof row.due !== 'string'
    )
      throw new Error('Invalid tracker entry');
    seen.add(row.id);
    const seed = seeds.get(row.id);
    if (seed) {
      const { due, notes, log, status } = row;
      Object.assign(seed, { due, notes, log, status });
    } else if (
      origins.includes(row.origin) &&
      /^local-[\w-]+$/.test(row.id) &&
      Object.hasOwn(countries, row.code) &&
      typeof row.claim === 'string' &&
      typeof row.date === 'string'
    ) {
      personal.push(row);
    } else throw new Error('Unrecognized tracker entry');
  }
  return [...personal, ...seeds.values()];
}

export function reviewPrediction(row, previous, evidence, when = new Date()) {
  const reason = evidence.trim();
  const globalArchive =
    previous?.origin === archiveOrigin &&
    previous.code === '' &&
    row.code === '';
  if (
    !verdicts.includes(row.status) ||
    (!globalArchive && !Object.hasOwn(countries, row.code))
  )
    throw new Error('Choose a country and ruling.');
  if (
    previous?.origin === archiveOrigin &&
    (previous.claim !== row.claim ||
      previous.date !== row.date ||
      previous.code !== row.code)
  )
    throw new Error('Archived forecasts and their source dates are fixed.');
  const revised =
    previous &&
    row.origin !== archiveOrigin &&
    (previous.claim !== row.claim.trim() || previous.code !== row.code);
  if (!row.claim.trim()) throw new Error('Write a prediction before saving.');
  if (row.due && row.due < row.date)
    throw new Error('Review dates cannot precede the prediction.');
  if (
    row.status !== 'Open' &&
    !reason &&
    (previous?.status !== row.status || revised)
  )
    throw new Error(
      'Add evidence for your ruling, including the source and observation date.',
    );
  const result = { ...row, claim: row.claim.trim(), notes: row.notes.trim() };
  if (!row.id) result.id = 'local-' + crypto.randomUUID();
  if (reason || revised || row.status !== (previous?.status || 'Open')) {
    result.log = [
      ...row.log,
      {
        at: when.toISOString(),
        status: row.status,
        evidence: reason,
        ...(revised
          ? { previousClaim: previous.claim, previousCode: previous.code }
          : {}),
      },
    ];
  }
  return result;
}
