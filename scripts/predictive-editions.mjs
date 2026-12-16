// Private local search index for the public transcript editions missing
// from the timestamped community archive. Never deploy the database.
import { DatabaseSync } from 'node:sqlite';
import { fileURLToPath } from 'node:url';
import { setTimeout as delay } from 'node:timers/promises';
import { readResponseTextCapped } from '../src/sources/httpBody.js';
import { unescapeHtml } from '../server/providers/news/upstream.js';
import channel from '../src/predictive/catalog/channel.json' with { type: 'json' };
import links from '../src/predictive/catalog/transcriptLinks.json' with { type: 'json' };

const path = (name) =>
  fileURLToPath(new URL('../.cache/' + name, import.meta.url));
const plain = (s) => unescapeHtml(s.replace(/<[^>]+>/g, ' '));
const visible = (s) =>
  s.replace(/<!--[\s\S]*?-->|<(script|style)\b[^>]*>[\s\S]*?<\/\1>/gi, ' ');

export function chapters(text) {
  const article = visible(text)
    .split(/<div\b[^>]*\sclass=["'][^"']*\bgh-content\b[^"']*["'][^>]*>/i, 2)[1]
    ?.split(/<div\b[^>]*\sclass=["']gh-comments|<\/article>|<footer/i, 1)[0];
  if (!article) throw new Error('No public article');
  let anchor = '',
    section = 'Opening';
  const rows = [];
  const seen = new Set();
  for (const [, tag, attributes, content] of article.matchAll(
    /<(h2|h3|p)\b([^>]*)>([\s\S]*?)<\/\1>/gi,
  )) {
    const body = plain(content);
    if (tag.toLowerCase() !== 'p') {
      anchor = /\sid=["']([\w-]+)["']/i.exec(attributes)?.[1] || '';
      section = body;
    } else if (
      body.length > 55 &&
      !body.startsWith('The chart on his screen') &&
      !seen.has(body)
    ) {
      // A few article editions repeat a block under a second set of anchors.
      seen.add(body);
      rows.push([null, body, anchor, section]);
    }
  }
  return rows;
}
export function timed(text, id) {
  if (!text.includes(id)) throw new Error('Video identifier missing');
  const rows = [];
  let words = [],
    start,
    anchor;
  for (const [, attributes, content] of visible(text).matchAll(
    /<span\b([^>]*\sid=["']seg-\d+-chunk-\d+["'][^>]*)>([\s\S]*?)<\/span>/gi,
  )) {
    const seconds = Number(
      /\sdata-seek-start=["'](\d+(?:\.\d+)?)["']/i.exec(attributes)?.[1],
    );
    const body = plain(content);
    if (!Number.isFinite(seconds) || !body) continue;
    if (!words.length) {
      start = Math.floor(seconds);
      anchor = /\sid=["'](seg-\d+)-/i.exec(attributes)[1];
    }
    words.push(...body.split(' '));
    if (words.length >= 70) {
      rows.push([start, words.join(' '), anchor, '']);
      words = [];
    }
  }
  if (words.length) rows.push([start, words.join(' '), anchor, '']);
  return rows;
}
if (import.meta.main) {
  const original = new DatabaseSync(path('ph-search.sqlite'), {
    readOnly: true,
  });
  const ids = new Set(
    original
      .prepare('SELECT DISTINCT id FROM passage')
      .all()
      .map((r) => r.id),
  );
  original.close();
  const db = new DatabaseSync(path('ph-editions.sqlite'));
  try {
    db.exec(
      'CREATE VIRTUAL TABLE IF NOT EXISTS passage USING fts5(id UNINDEXED, start UNINDEXED, body, anchor UNINDEXED, section UNINDEXED)',
    );
    const insert = db.prepare('INSERT INTO passage VALUES(?,?,?,?,?)');
    const exists = db.prepare('SELECT 1 FROM passage WHERE id=? LIMIT 1');
    const clear = db.prepare('DELETE FROM passage WHERE id=?');
    for (const { id } of channel) {
      if (
        ids.has(id) ||
        !links[id] ||
        (exists.get(id) && !process.argv.includes('--refresh'))
      )
        continue;
      const url = new URL(links[id]);
      if (
        url.protocol !== 'https:' ||
        url.username ||
        url.password ||
        !['predictivehistory.com', 'jianglens.com'].includes(url.host)
      )
        throw new Error('Invalid edition');
      try {
        const signal = AbortSignal.timeout(20000);
        const res = await fetch(url, { signal, redirect: 'error' });
        if (!res.ok) throw new Error('HTTP ' + res.status);
        const text = await readResponseTextCapped(
          res,
          14 * 1024 * 1024,
          signal,
        );
        const rows =
          url.host === 'predictivehistory.com'
            ? chapters(text)
            : timed(text, id);
        if (rows.length < 3 || rows.map((r) => r[1]).join(' ').length < 1500)
          throw new Error('No full public text');
        db.exec('BEGIN IMMEDIATE');
        clear.run(id);
        for (const row of rows) insert.run(id, ...row);
        db.exec('COMMIT');
        console.log(id, rows.length);
      } catch (error) {
        if (db.isTransaction) db.exec('ROLLBACK');
        console.warn(id, error.message);
      }
      await delay(240);
    }
    console.log(
      db
        .prepare(
          'SELECT COUNT(DISTINCT id) AS editions, count(*) AS passages FROM passage',
        )
        .get(),
    );
  } finally {
    db.close();
  }
}
