import { randomBytes } from 'node:crypto';
import { appendFile, lstat, readFile } from 'node:fs/promises';
import { createInterface } from 'node:readline/promises';
import { Writable } from 'node:stream';
import { setTimeout as delay } from 'node:timers/promises';

const envFile = new URL('../.env.local', import.meta.url);
const error = (message) => {
  throw new Error(message);
};

async function checkFile(file) {
  try {
    const info = await lstat(file);
    if (!info.isFile() || info.nlink !== 1)
      error('Please use a regular .env.local file in the app folder.');
    if (
      /^\s*(?:export\s+)?GEV_TELEGRAM_\w+\s*=/m.test(
        await readFile(file, 'utf8'),
      )
    )
      error(
        'This app already has Telegram settings in .env.local. See CONFLICT_MAP.md to edit them.',
      );
  } catch (e) {
    if (e.code !== 'ENOENT') throw e;
  }
}

async function readToken() {
  if (!process.stdin.isTTY)
    error('Run Connect Telegram.cmd in a local terminal.');
  const quiet = new Writable({
    write(_data, _encoding, done) {
      done();
    },
  });
  const prompt = createInterface({
    input: process.stdin,
    output: quiet,
    terminal: true,
    historySize: 0,
  });
  console.log('Create a new bot with /newbot at https://t.me/BotFather.');
  console.log(
    'Use a dedicated bot. The map will consume its incoming updates.',
  );
  console.log(
    'Pairing saves your bot token and Telegram user ID to the local .env.local file.',
  );
  console.log(
    'Paste its token here and press Enter. Input is hidden. Press Ctrl+C to cancel.',
  );
  try {
    return (await prompt.question('')).trim();
  } finally {
    prompt.close();
  }
}

export async function connectTelegram({
  file = envFile,
  tokenPrompt = readToken,
  fetchImpl = globalThis.fetch,
  log = console.log,
  wait = delay,
} = {}) {
  await checkFile(file);
  const token = await tokenPrompt();
  if (!/^\d{5,16}:[a-z0-9_-]{25,100}$/i.test(token))
    error('Check the token provided by BotFather.');
  async function api(method, args = {}) {
    try {
      const response = await fetchImpl(
        'https://api.telegram.org/bot' + token + '/' + method,
        {
          method: 'POST',
          redirect: 'error',
          signal: AbortSignal.timeout(12000),
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(args),
        },
      );
      if (!response.ok) throw new Error();
      const data = await response.json();
      if (!data.ok) throw new Error();
      return data.result;
    } catch {
      // The request URL includes the token. Never relay the underlying error.
      error(
        'Could not reach the Telegram bot. Check your connection and token.',
      );
    }
  }
  const me = await api('getMe');
  if (!me?.is_bot || !/^[a-z][a-z0-9_]{3,31}$/i.test(me.username || ''))
    error('Telegram did not return a valid bot.');
  const webhook = await api('getWebhookInfo');
  if (webhook?.url !== '')
    error('This bot uses a webhook. Create a dedicated bot for this map.');
  const code = '/start ' + randomBytes(8).toString('hex');
  log(
    'Open https://t.me/' +
      me.username +
      ' in Telegram. Send this line privately to that bot within three minutes.',
  );
  log(code);
  const end = Date.now() + 180000;
  while (Date.now() < end) {
    const updates = await api('getUpdates', {
      timeout: 5,
      limit: 100,
      allowed_updates: ['message', 'channel_post', 'edited_channel_post'],
    });
    if (!Array.isArray(updates)) error('Unexpected response from Telegram.');
    for (const { message } of updates) {
      const id = message?.from?.id;
      if (
        message?.chat?.type !== 'private' ||
        message.text !== code ||
        message.forward_origin ||
        message.from?.is_bot ||
        !Number.isSafeInteger(id) ||
        id < 1 ||
        id !== message.chat.id
      )
        continue;
      await checkFile(file);
      await appendFile(
        file,
        '\nGEV_TELEGRAM_BOT_TOKEN=' +
          token +
          '\nGEV_TELEGRAM_OWNER_ID=' +
          id +
          '\n',
        { mode: 0o600 },
      );
      log(
        'Paired. Restart the local server and open Conflict Map. Forward public channel posts to @' +
          me.username +
          '.',
      );
      return;
    }
    if (updates.length >= 100)
      error('This bot already has a full inbox. Create a new bot for the map.');
    // Do not acknowledge existing updates or print their contents during setup.
    if (updates.length) await wait(3000);
  }
  error('Pairing expired. Run Connect Telegram.cmd to try again.');
}

if (import.meta.main) {
  connectTelegram().catch((e) => {
    console.error(
      e.code
        ? 'Could not access .env.local. Check the app folder permissions.'
        : e.message,
    );
    process.exitCode = 1;
  });
}
