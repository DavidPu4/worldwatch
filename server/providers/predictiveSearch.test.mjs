import assert from 'node:assert/strict';
import { EventEmitter } from 'node:events';
import { DatabaseSync } from 'node:sqlite';
import test from 'node:test';
import { chapters, timed } from '../../scripts/predictive-editions.mjs';
import { predictiveSearchProxy, searchPassages } from './predictiveSearch.js';

const first = 'sample-a_01';
const second = 'sample-b_02';

function index(t) {
  const db = new DatabaseSync(':memory:');
  t.after(() => db.close());
  db.exec(
    'CREATE VIRTUAL TABLE passage USING fts5(id UNINDEXED, start UNINDEXED, body)',
  );
  const insert = db.prepare('INSERT INTO passage VALUES (?, ?, ?)');
  for (const row of [
    [first, 120, 'Monetary policy in São Paulo'],
    [first, 0, 'History of the spice trade'],
    [first, 60, 'Trade policy and tariffs'],
    [second, 30, 'Trade policy and economic growth'],
  ])
    insert.run(...row);
  return { db, insert };
}

test('lecture browsing is chronological and cannot cross into a different video', (t) => {
  const { db } = index(t);
  const hits = searchPassages(db, { id: first });
  assert.deepEqual(
    hits.map((hit) => hit.start),
    [0, 60, 120],
  );
  assert.ok(hits.every((hit) => hit.id === first));
  assert.deepEqual(searchPassages(db, {}), []);
  assert.deepEqual(searchPassages(db, { q: '-*():' }), []);
  assert.deepEqual(searchPassages(db, { id: "' OR 1=1 --" }), []);
});

test('normal searches require every distinct term and bind the optional video ID', (t) => {
  const { db } = index(t);
  const hits = searchPassages(db, { q: 'POLICY, "trade" trade' });
  assert.deepEqual(hits.map((hit) => hit.id).sort(), [first, second]);
  const [hit] = searchPassages(db, { id: first, q: 'São Paulo' });
  assert.equal(hit.start, 120);
  assert.match(hit.body, /São Paulo/);
  assert.deepEqual(searchPassages(db, { id: second, q: 'tariffs' }), []);
  // FTS operators and parentheses in user text must never become query syntax.
  assert.deepEqual(searchPassages(db, { q: 'trade OR (tariffs*)' }), []);
});

test('context can retrieve different terms, but only from the selected lecture', (t) => {
  const { db } = index(t);
  const hits = searchPassages(db, {
    q: 'What does spice have in common with monetary reform?',
    id: first,
    context: true,
  });
  assert.deepEqual(
    hits.map((hit) => hit.start).sort((a, b) => a - b),
    [0, 120],
  );
  assert.ok(hits.every((hit) => hit.id === first));
  assert.deepEqual(
    searchPassages(db, { id: first, q: 'growth', context: true }),
    [],
  );
});

test('context recognizes short terms and preserves matches late in long passages', (t) => {
  const { db, insert } = index(t);
  insert.run(first, 141, 'economics '.repeat(100) + 'GDP');
  const hits = searchPassages(db, {
    id: first,
    q: 'What is GDP?',
    context: true,
  });
  assert.equal(hits.length, 1);
  assert.equal(hits[0].start, 141);
  assert.match(hits[0].body, /GDP/);
});

test('long searches remain bounded both by passage count and text size', (t) => {
  const { db, insert } = index(t);
  for (let n = 1; n <= 40; n++)
    insert.run(first, 120 + n, 'scarcity ' + 'economics '.repeat(100));
  const options = { id: first, q: 'scarcity' };
  const hits = searchPassages(db, options);
  assert.equal(hits.length, 32);
  assert.ok(hits.every((hit) => hit.body.length <= 700));
  assert.equal(searchPassages(db, { ...options, context: true }).length, 2);
});

function edition(rows) {
  const db = new DatabaseSync(':memory:');
  db.exec(
    'CREATE VIRTUAL TABLE passage USING fts5(id UNINDEXED, start UNINDEXED, body, anchor UNINDEXED, section UNINDEXED)',
  );
  const insert = db.prepare('INSERT INTO passage VALUES (?,?,?,?,?)');
  for (const row of rows) insert.run(...row);
  return db;
}

test('preview scores terms, spaces timed passages and returns them in video order', (t) => {
  const { db, insert } = index(t);
  insert.run(first, 45, 'Irrelevant introduction');
  const preview = { id: first, preview: true };
  const hits = searchPassages(db, {
    ...preview,
    q: 'Why monetary policy and trade?',
  });
  assert.deepEqual(
    hits.map((p) => p.start),
    [0, 60, 120],
  );
  // With no matches the preview still has context, unlike a requested search.
  assert.deepEqual(
    searchPassages(db, { ...preview, q: 'unmatched' }).map((p) => p.start),
    [0, 60, 120],
  );
  assert.deepEqual(searchPassages(db, { id: first, q: '-:()' }), []);
  assert.deepEqual(
    searchPassages(db, { id: first, q: 'why is that', context: true }),
    [],
  );
});

test('edition previews preserve null time, skip repeated paragraphs and reach later chapters', (t) => {
  const same = 'A specific passage about the salt trade';
  const db = edition([
    ...Array.from({ length: 40 }, (_, n) => [
      first,
      null,
      'Salt trade by ship ' + n,
      'shipping',
      'Shipping',
    ]),
    [first, null, same, 'arrival', 'Arrival'],
    [first, null, same, 'arrival-1', 'Arrival'],
    [first, null, 'Final markets for salt', 'markets', 'Markets'],
  ]);
  t.after(() => db.close());
  const hits = searchPassages(db, { id: first, preview: true, q: 'absent' });
  assert.deepEqual(
    hits.map((p) => p.anchor),
    ['shipping', 'arrival', 'markets'],
  );
  assert.ok(hits.every((p) => p.start === null));
  assert.equal(hits[1].section, 'Arrival');
  const matches = searchPassages(db, { id: first, q: 'specific salt' });
  assert.equal(matches.length, 1);
  assert.equal(matches[0].anchor, 'arrival');
  assert.ok(matches[0].position > hits[0].position);
  assert.match(matches[0].body, /salt trade/);
});

test('chapter extraction keeps heading ids and ignores markup, duplicate blocks and footer', () => {
  const paragraph =
    'The second section discusses agricultural prices and the costs of storage.';
  const rows = chapters(
    [
      '<div class="gh-content gh-canvas">',
      '<p>The opening paragraph introduces the question of long distance trade.</p>',
      '<h2 class="heading" id="markets">Grain &amp; <em>rice</em></h2>',
      '<p class="text">' + paragraph + '</p>',
      '<h3 id="markets-1">Repeated</h3>',
      '<p>' + paragraph + '</p>',
      '<script><p>Hidden content should never appear even when its length exceeds the cutoff.</p></script>',
      '<footer><p>Footer content is outside the article and should never enter search.</p></footer>',
    ].join(''),
  );
  assert.equal(rows.length, 2);
  assert.deepEqual(rows[0].slice(2), ['', 'Opening']);
  assert.deepEqual(rows[1], [null, paragraph, 'markets', 'Grain & rice']);
  assert.throws(() => chapters('<p>Missing article</p>'), /No public article/);
});

test('timed edition groups seek chunks under the first segment and ignores invalid times', () => {
  const text = [
    first,
    '<span id="seg-0001-chunk-0" data-seek-start="..">invalid</span>',
    '<span data-seek-start="0.4" id="seg-0002-chunk-0">Early text</span>',
    '<span id="seg-0003-chunk-0" data-seek-start="10.5">' +
      'words '.repeat(70) +
      '</span>',
    '<span id="seg-0004-chunk-0" data-seek-start="61.2">Later passage</span>',
  ].join('');
  const rows = timed(text, first);
  assert.equal(rows.length, 2);
  assert.equal(rows[0][0], 0);
  assert.equal(rows[0][2], 'seg-0002');
  assert.match(rows[0][1], /^Early text words/);
  assert.deepEqual(rows[1], [61, 'Later passage', 'seg-0004', '']);
  assert.throws(() => timed(text, second), /Video identifier/);
});

function service(t, open) {
  const httpServer = new EventEmitter();
  t.after(() => httpServer.emit('close'));
  let handler;
  predictiveSearchProxy({ open }).configureServer({
    httpServer,
    middlewares: {
      use(path, fn) {
        assert.equal(path, '/api/predictive/search');
        handler = fn;
      },
    },
  });
  return async (url = '/', method = 'GET', headers = {}) => {
    const res = {
      setHeader() {},
      writeHead(status) {
        this.statusCode = status;
      },
      end(text) {
        this.body = JSON.parse(text);
      },
    };
    await handler(
      { url, method, headers: { host: 'localhost:4173', ...headers } },
      res,
    );
    return res;
  };
}

const archiveId = 'nOQqGy4boBY';
const editionId = 'si4EYawkU1U';

test('both indexes open once per service and interleave only catalog results', async (t) => {
  const calls = [];
  const get = service(t, (name) => {
    calls.push(name);
    if (name === 'ph-editions.sqlite')
      return edition([[editionId, null, 'Trade policy', 'exports', 'Exports']]);
    const db = new DatabaseSync(':memory:');
    db.exec(
      'CREATE VIRTUAL TABLE passage USING fts5(id UNINDEXED, start UNINDEXED, body)',
    );
    const insert = db.prepare('INSERT INTO passage VALUES(?,?,?)');
    insert.run(first, 0, 'Trade');
    for (let i = 0; i < 50; i++) insert.run(archiveId, 60 * i, 'Trade history');
    return db;
  });
  const [list, found] = await Promise.all([get(), get('/?q=trade')]);
  assert.deepEqual(calls, ['ph-search.sqlite', 'ph-editions.sqlite']);
  assert.deepEqual(list.body.ids, [archiveId, editionId]);
  assert.equal(found.body.results.length, 32);
  assert.deepEqual(
    found.body.results.slice(0, 3).map((x) => x.id),
    [archiveId, editionId, archiveId],
  );
  assert.equal(found.body.results[1].anchor, 'exports');
  const { body } = await get('/?id=' + editionId + '&preview=1&q=unmatched');
  assert.equal(body.results.length, 1);
  assert.equal(body.results[0].start, null);
  assert.equal(body.results[0].section, 'Exports');
  assert.equal(calls.length, 2);
});

test('a missing or damaged index does not disable a healthy one, and can recover', async (t) => {
  let phase = 0;
  const get = service(t, (name) => {
    if (name === 'ph-search.sqlite') {
      if (!phase) return null;
      return edition([[archiveId, 0, 'Opening', 'seg-0001', '']]);
    }
    if (phase < 2) return new DatabaseSync(':memory:');
    return edition([[editionId, null, 'Opening', '', 'Opening']]);
  });
  assert.equal((await get()).statusCode, 503);
  phase++;
  assert.deepEqual((await get()).body.ids, [archiveId]);
  phase++;
  assert.deepEqual((await get()).body.ids, [archiveId, editionId]);
});

test('only bounded, unambiguous same-site GETs can reach the transcript indexes', async (t) => {
  let opened = false;
  const get = service(t, () => {
    opened = true;
  });
  assert.equal((await get('/', 'POST')).statusCode, 405);
  assert.equal(
    (await get('/', 'GET', { origin: 'https://foreign.example' })).statusCode,
    403,
  );
  for (const url of [
    '/nested',
    '/?id=invalid',
    '/?q=a&q=b',
    '/?q=' + 'x'.repeat(601),
    '/?preview=1',
    '/?context=1',
    '/?id=' + archiveId + '&context=1&preview=1',
  ])
    assert.equal((await get(url)).statusCode, 400);
  assert.equal(opened, false);
});
