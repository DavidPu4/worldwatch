import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, readFile, unlink, rmdir, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { connectTelegram } from '../../scripts/connect-telegram.mjs';

const token = '123456:' + 'x'.repeat(34);
async function fixture(t) {
  const dir = await mkdtemp(join(tmpdir(), 'gev-pair-'));
  const file = join(dir, '.env.local');
  t.after(async () => {
    await unlink(file);
    await rmdir(dir);
  });
  await writeFile(file, 'UNCHANGED=true');
  const logs = [];
  return {
    file,
    tokenPrompt: async () => token,
    log: (s) => logs.push(s),
    logs,
  };
}
test('pairing needs a private match and preserves existing configuration', async (t) => {
  const opts = await fixture(t);
  const calls = [];
  await connectTelegram({
    ...opts,
    fetchImpl: async (url, init) => {
      assert.equal(init.redirect, 'error');
      assert.ok(url.startsWith('https://api.telegram.org/bot' + token + '/'));
      const method = url.split('/').pop();
      calls.push(method);
      if (method === 'getMe')
        return Response.json({
          ok: true,
          result: { is_bot: true, username: 'ExampleBot' },
        });
      if (method === 'getWebhookInfo')
        return Response.json({ ok: true, result: { url: '' } });
      assert.equal(JSON.parse(init.body).offset, undefined);
      const text = opts.logs.at(-1);
      assert.match(text, /^\/start [a-f0-9]{16}$/);
      const msg = (id, type = 'private') => ({
        chat: { id, type },
        from: { id },
        text,
      });
      return Response.json({
        ok: true,
        result: [
          { message: msg(44, 'group') },
          { message: { ...msg(55), forward_origin: { type: 'user' } } },
          { message: { ...msg(66), text: 'bad' } },
          { message: msg(77) },
        ],
      });
    },
  });
  assert.deepEqual(calls, ['getMe', 'getWebhookInfo', 'getUpdates']);
  assert.equal(
    await readFile(opts.file, 'utf8'),
    'UNCHANGED=true\nGEV_TELEGRAM_BOT_TOKEN=' +
      token +
      '\nGEV_TELEGRAM_OWNER_ID=77\n',
  );
  assert.ok(!opts.logs.join(' ').includes(token));
  await assert.rejects(
    connectTelegram({ ...opts, tokenPrompt: () => assert.fail() }),
    /already has Telegram settings/,
  );
});
test('pairing refuses existing webhooks and hides request errors', async (t) => {
  const opts = await fixture(t);
  await assert.rejects(
    connectTelegram({
      ...opts,
      fetchImpl: async (url) =>
        Response.json({
          ok: true,
          result: url.endsWith('getMe')
            ? { is_bot: true, username: 'ExampleBot' }
            : { url: 'https://example.org' },
        }),
    }),
    /uses a webhook/,
  );
  await assert.rejects(
    connectTelegram({
      ...opts,
      fetchImpl: async (url) => {
        throw Error(url);
      },
    }),
    (err) => !String(err).includes(token),
  );
  assert.equal(await readFile(opts.file, 'utf8'), 'UNCHANGED=true');
});
