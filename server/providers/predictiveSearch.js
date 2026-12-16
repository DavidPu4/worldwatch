import { existsSync } from 'node:fs';
import { join } from 'node:path';
import { sameSiteGated } from './common/same-site.js';
import { defaultSourceRoot } from './common/source-root.js';
import channel from '../../src/predictive/catalog/channel.json' with { type: 'json' };

const catalog = new Set(channel.map(({ id }) => id));
const indexNames = ['ph-search.sqlite', 'ph-editions.sqlite'];

// Punctuation is never interpreted as FTS syntax. Specific terms score
// higher than common ones when selecting context for a question.
export function searchPassages(
  db,
  { q = '', id = '', context = false, preview = false },
  allowedIds,
) {
  const tokens = [...new Set(q.toLowerCase().match(/[\p{L}\p{N}]+/gu) ?? [])]
    .filter(
      (s) =>
        !(context || preview) ||
        (s.length >= 2 &&
          !/^(of|to|is|in|do|on|am|it|and|the|are|how|why|for|can|has|our|its|that|with|this|could|what|when|which|from|would|have|does|should|will|where|there|into|their|about)$/.test(
            s,
          )),
    )
    .slice(0, preview ? 26 : 10);
  const match = tokens
    .map((s) => '"' + s + '"')
    .join(context || preview ? ' OR ' : ' AND ');
  if (!match && (!id || (!preview && q.trim()))) return [];
  const clause = match ? 'passage MATCH ?' : '1';
  const args = match ? [match] : [];
  if (id) args.push(id);
  // Stream until there are enough distinct hits. A single chapter can have
  // more than 32 paragraphs, and some editions contain duplicated sections.
  const result = db
    .prepare(
      `SELECT rowid AS position, *, ${match ? "snippet(passage,2,'','','…',21)" : 'body'} AS excerpt FROM passage WHERE ${clause} ${id ? 'AND id = ?' : ''}
      ORDER BY ${match ? 'rank' : 'start, rowid'}`,
    )
    .iterate(...args);
  const picks = [];
  const limit = context ? 2 : preview ? 3 : 32;
  const seen = new Set();
  for (const {
    id,
    start,
    position,
    excerpt,
    anchor,
    section,
    body,
  } of result) {
    if (allowedIds && !allowedIds.has(id)) continue;
    if (start === null) {
      const key = id + ':' + body;
      if (seen.has(key)) continue;
      seen.add(key);
    }
    if (
      preview &&
      picks.some((p) =>
        start === null ? p.anchor === anchor : Math.abs(p.start - start) < 60,
      )
    )
      continue;
    const words = excerpt.split(/\s+/);
    picks.push({
      id,
      start,
      position,
      anchor,
      section,
      body: (words.length > 23
        ? words.slice(0, 23).join(' ') + '…'
        : excerpt
      ).slice(0, 700),
    });
    if (picks.length === limit) break;
  }
  if (preview && !picks.length && match)
    return searchPassages(db, { id, preview }, allowedIds);
  return preview
    ? picks.sort((a, b) => a.start - b.start || a.position - b.position)
    : picks;
}

async function openIndex(name) {
  const filename = join(defaultSourceRoot, '.cache', name);
  if (!existsSync(filename)) return null;
  const { DatabaseSync } = await import('node:sqlite');
  return new DatabaseSync(filename, { readOnly: true });
}

export function predictiveSearchProxy({ open = openIndex } = {}) {
  return {
    name: 'predictive-search',
    configureServer(server) {
      const indexes = new Map();
      // Share a pending open between simultaneous requests. A missing or
      // damaged optional index must not take the other one down.
      async function readIndex(name, read) {
        if (!indexes.has(name))
          indexes.set(
            name,
            Promise.resolve().then(() => open(name)),
          );
        const pending = indexes.get(name);
        let db;
        try {
          db = await pending;
          if (db) return read(db);
        } catch {
          if (db?.isOpen) db.close();
        }
        if (indexes.get(name) === pending) indexes.delete(name);
        return null;
      }
      server.httpServer?.once('close', () => {
        for (const pending of indexes.values())
          void pending.then(
            (db) => {
              if (db?.isOpen) db.close();
            },
            () => {},
          );
        indexes.clear();
      });
      server.middlewares.use(
        '/api/predictive/search',
        sameSiteGated(async (req, res) => {
          const send = (status, data) => {
            res.writeHead(status, {
              'Content-Type': 'application/json',
              'Cache-Control': 'no-store',
            });
            res.end(JSON.stringify(data));
          };
          if (req.method !== 'GET') return send(405, { error: 'GET required' });
          try {
            const { pathname, searchParams: params } = new URL(
              req.url,
              'http://local',
            );
            const q = params.get('q') || '';
            const id = params.get('id') || '';
            const context = params.get('context') === '1';
            const preview = params.get('preview') === '1';
            if (
              pathname !== '/' ||
              [...params].some(
                ([key, value]) =>
                  !['q', 'id', 'context', 'preview'].includes(key) ||
                  params.getAll(key).length !== 1 ||
                  ((key === 'context' || key === 'preview') && value !== '1'),
              ) ||
              q.length > 600 ||
              (id && !/^[\w-]{11}$/.test(id)) ||
              (context && preview) ||
              ((context || preview) && !id)
            )
              return send(400, { error: 'Invalid query' });
            const listing = !q && !id;
            const read = (db) =>
              listing
                ? db
                    .prepare('SELECT DISTINCT id FROM passage')
                    .all()
                    .map((row) => row.id)
                    .filter((id) => catalog.has(id))
                : searchPassages(db, { q, id, context, preview }, catalog);
            const groups = (
              await Promise.all(indexNames.map((name) => readIndex(name, read)))
            ).filter(Boolean);
            if (!groups.length)
              return send(503, { error: 'Index unavailable' });
            if (listing) return send(200, { ids: [...new Set(groups.flat())] });
            // FTS rank scores are relative to their own corpus. Interleave
            // hits so the larger archive cannot crowd out recent editions.
            const results = [];
            for (let i = 0; i < 32 && results.length < 32; i++) {
              for (const group of groups) if (group[i]) results.push(group[i]);
            }
            return send(200, {
              results: results.slice(0, context ? 2 : preview ? 3 : 32),
            });
          } catch {
            return send(503, { error: 'Transcript search unavailable' });
          }
        }),
      );
    },
  };
}
