import test from 'node:test';
import assert from 'node:assert/strict';
import { telegramFeed } from './conflictTelegram.js';
import { conflictProxy } from './conflicts.js';

const now = Date.parse('2026-12-15T12:00Z');
const date = now / 1000 - 360;
const token = '1234567:' + 'x'.repeat(34);
const config = {
  GEV_TELEGRAM_BOT_TOKEN: token,
  GEV_TELEGRAM_OWNER_ID: '321',
  GEV_TELEGRAM_CHANNELS: '@newsroom',
};
const channel = { type: 'channel', username: 'Newsroom' };
const message = {
  chat: channel,
  date,
  message_id: 18,
  text: 'Homes damaged after attacks in Kyiv and Odesa\nRead more',
};
function update(id, msg = message) {
  return { update_id: id, channel_post: msg };
}
function request(result, check = () => {}) {
  return {
    now,
    signal: new AbortController().signal,
    fetchImpl: async (url, options) => {
      assert.equal(url, 'https://api.telegram.org/bot' + token + '/getUpdates');
      assert.equal(options.redirect, 'error');
      check(JSON.parse(options.body));
      return Response.json({ ok: true, result });
    },
  };
}
test('disabled unless configured, validates channels and excludes credentials from feed metadata and errors', async () => {
  assert.equal(telegramFeed({}), null);
  const bot = telegramFeed(config);
  assert.ok(!JSON.stringify(bot).includes(token));
  const bad = telegramFeed({
    ...config,
    GEV_TELEGRAM_CHANNELS: 'https://evil.example',
  });
  let called = false;
  await assert.rejects(
    bad.read({
      now,
      fetchImpl: () => {
        called = true;
      },
    }),
    /unavailable/,
  );
  assert.equal(called, false);
  await assert.rejects(
    bot.read({
      now,
      fetchImpl: () => {
        throw Error(token);
      },
    }),
    (err) => !String(err).includes(token),
  );
});
test('only authorized public channel posts map to one dated, sourced article and multiple places', async () => {
  const bot = telegramFeed(config);
  const items = await bot.read(
    request([
      update(1),
      update(2, { ...message, chat: { ...channel, username: 'Elsewhere' } }),
      update(3, { ...message, message_id: 19, date: date - 86400 * 7 }),
      update(4, { ...message, message_id: 20, has_protected_content: true }),
      update(5, { ...message, message_id: 21, date: date + 3600 }),
      update(6, {
        ...message,
        message_id: 22,
        text: 'Incoming attack warning in Kyiv',
      }),
    ]),
  );
  assert.equal(items.length, 1);
  assert.equal(items[0].url, 'https://t.me/Newsroom/18');
  assert.equal(items[0].telegramUrl, items[0].url);
  assert.equal(items[0].locations.length, 2);
  assert.equal(items[0].time, date * 1000);
  assert.ok(!items[0].title.includes('Read more'));
  const edited = {
    update_id: 7,
    edited_channel_post: { ...message, text: 'Correction withdrawn' },
  };
  let sent;
  assert.deepEqual(
    await bot.read(
      request([edited], (body) => {
        sent = body;
      }),
    ),
    [],
  );
  assert.equal(sent.offset, 7);
});
test('protected edits, links and contact details never remain in the report list', async () => {
  const bot = telegramFeed(config);
  assert.equal((await bot.read(request([update(1)]))).length, 1);
  assert.deepEqual(
    await bot.read(
      request([
        {
          update_id: 2,
          edited_channel_post: { ...message, has_protected_content: true },
        },
        ...['https://example.org', '@contact', '+1 555 010 5555'].map(
          (extra, i) =>
            update(3 + i, {
              ...message,
              message_id: 30 + i,
              text: 'Clashes in Kyiv ' + extra,
            }),
        ),
      ]),
    ),
    [],
  );
});
test('only explicit owner forwards from public channels survive, with source publication time and link', async () => {
  const bot = telegramFeed({ ...config, GEV_TELEGRAM_CHANNELS: '' });
  const forwarded = {
    chat: { type: 'private', id: 321 },
    from: { id: 321 },
    date: date + 120,
    forward_origin: {
      type: 'channel',
      chat: { ...channel, username: 'LocalPress' },
      date,
      message_id: 71,
    },
    caption: '📰 Clashes in Khuzestan injure three residents',
  };
  const updates = [
    forwarded,
    { ...forwarded, forward_origin: undefined },
    { ...forwarded, from: { id: 111 } },
    {
      ...forwarded,
      forward_origin: {
        ...forwarded.forward_origin,
        chat: { type: 'channel' },
        message_id: 73,
      },
    },
    {
      ...forwarded,
      forward_origin: {
        ...forwarded.forward_origin,
        date: date - 9 * 86400,
        message_id: 75,
      },
    },
  ].map((message, i) => ({ update_id: i + 100, message }));
  const result = await bot.read(request(updates));
  assert.equal(result.length, 1);
  assert.equal(result[0].category, 'Clashes');
  assert.equal(result[0].url, 'https://t.me/LocalPress/71');
  assert.equal(result[0].time, date * 1000);
  assert.equal(JSON.stringify(result).includes('321'), false);
  assert.equal(
    (await bot.read({ ...request([]), now: now + 8 * 86400_000 })).length,
    0,
  );
});
test('bot and publisher articles with one Telegram citation are counted once in the API', async () => {
  const feed = telegramFeed(config);
  const rss = {
    name: 'Source',
    url: 'https://example.org/news',
    parse: () => [
      {
        id: 'rss',
        title: 'Reported impacts',
        url: 'https://example.org/item',
        lat: 46,
        lon: 31,
        precision: 'city',
        time: now - 500_000,
        priority: 1,
        telegramUrl: 'https://t.me/newsroom/18',
      },
    ],
  };
  const proxy = conflictProxy({
    feeds: [rss, feed],
    now: () => now,
    fetchImpl: async (url) =>
      url === rss.url
        ? new Response('rss')
        : Response.json({ ok: true, result: [update(25)] }),
  });
  let handle;
  proxy.configureServer({
    middlewares: {
      use(_, fn) {
        handle = fn;
      },
    },
  });
  let snapshot;
  await handle(
    {
      headers: { host: 'localhost:4173', origin: 'http://localhost:4173' },
      socket: { remoteAddress: '127.0.0.1' },
      method: 'GET',
      url: '/',
    },
    {
      setHeader() {},
      end(body) {
        snapshot = JSON.parse(body);
      },
    },
  );
  assert.equal(snapshot.events.length, 1);
  assert.equal(snapshot.events[0].id, 'rss');
  assert.equal(snapshot.events[0].telegramUrl, 'https://t.me/newsroom/18');
  assert.ok(!JSON.stringify(snapshot).includes(token));
  assert.equal(snapshot.sources[1].state, 'live');
});
