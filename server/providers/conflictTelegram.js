import { discardBody, readResponseJsonCapped } from './common/http.js';
import { makeConflictReport } from './conflictReports.js';

const week = 7 * 86400_000;
const handle = /^[a-z][a-z0-9_]{3,31}$/i;
export const telegramName = 'Telegram Bot';

function post(message, owner, channels) {
  if (!message) return;
  let chat = message.chat,
    id = message.message_id,
    date = message.date;
  if (chat?.type === 'private') {
    // Ignore ordinary private messages and hidden senders. Trust only the
    // Telegram-provided attribution on a public channel forward.
    if (
      !owner ||
      String(chat.id) !== owner ||
      String(message.from?.id) !== owner
    )
      return;
    const origin = message.forward_origin;
    if (origin?.type !== 'channel') return;
    chat = origin.chat;
    id = origin.message_id;
    date = origin.date;
  } else if (!channels.has(String(chat?.username).toLowerCase())) return;
  if (
    chat?.type !== 'channel' ||
    !chat.username ||
    !handle.test(chat.username) ||
    !Number.isSafeInteger(id) ||
    id < 1 ||
    !Number.isSafeInteger(date) ||
    date < 1
  )
    return;
  const url = 'https://t.me/' + chat.username + '/' + id;
  // An edit can remove a report, even when the new text must be ignored.
  // Keep only its identity in that case.
  if (message.has_protected_content || chat.has_protected_content)
    return { url };
  const content = message.text ?? message.caption;
  if (typeof content !== 'string') return { url };
  const line = content.trim().split(/[\r\n]/, 1)[0];
  if (/(?:https?:|www\.|t\.me\/|@|(?:\d[\s().+-]*){8})/i.test(line))
    return { url };
  const raw = line.replace(/^[^\p{L}\p{N}]+/u, '').replace(/\s+/g, ' ');
  return {
    url,
    time: date * 1000,
    name: 'Telegram · @' + chat.username,
    telegramUrl: url,
    raw,
  };
}

// getUpdates consumes an inbox. Only run with credentials explicitly
// configured for this app. Never issue requests to a post-supplied host.
export function telegramFeed(env = process.env) {
  const token = env.GEV_TELEGRAM_BOT_TOKEN?.trim();
  if (!token) return null;
  const owner = env.GEV_TELEGRAM_OWNER_ID?.trim() ?? '';
  const names = (env.GEV_TELEGRAM_CHANNELS ?? '')
    .toLowerCase()
    .split(/[\s,]+/)
    .filter(Boolean)
    .map((s) => s.replace(/^@/, ''));
  const channels = new Set(names);
  const enabled =
    /^\d{5,16}:[a-z0-9_-]{25,100}$/i.test(token) &&
    (!owner || /^[1-9]\d{0,15}$/.test(owner)) &&
    names.every((n) => handle.test(n)) &&
    (channels.size > 0 || owner);
  const allowed = [
    ...(channels.size ? ['channel_post', 'edited_channel_post'] : []),
    ...(owner ? ['message'] : []),
  ];
  let offset,
    retryAfter = 0,
    lastUpdate = 0;
  let retained = new Map();
  return {
    name: telegramName,
    url: 'https://api.telegram.org/',
    minIntervalMs: 120_000,
    async read({ fetchImpl, signal, now }) {
      if (!enabled || now < retryAfter) throw new Error('Telegram unavailable');
      if (now - lastUpdate > week) offset = undefined;
      let data;
      try {
        const response = await fetchImpl(
          'https://api.telegram.org/bot' + token + '/getUpdates',
          {
            method: 'POST',
            redirect: 'error',
            signal,
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              allowed_updates: allowed,
              limit: 100,
              timeout: 0,
              offset,
            }),
          },
        );
        if (!response.ok && response.status !== 429) {
          await discardBody(response);
          throw new Error();
        }
        data = await readResponseJsonCapped(response, 2 * 1024 * 1024, signal);
        if (response.status === 429) {
          retryAfter =
            now +
            1000 * Math.max(120, Number(data?.parameters?.retry_after) || 120);
          throw new Error();
        }
        if (
          !data?.ok ||
          !Array.isArray(data.result) ||
          data.result.length > 100
        )
          throw new Error();
      } catch {
        // Avoid including a credential-bearing request URL or API error body.
        throw new Error('Cannot read Telegram bot updates');
      }
      const next = new Map(retained);
      let nextOffset = offset ?? 0;
      for (const update of data.result) {
        if (
          !Number.isSafeInteger(update?.update_id) ||
          update.update_id < nextOffset
        )
          continue;
        nextOffset = update.update_id + 1;
        const message =
          update.channel_post ?? update.edited_channel_post ?? update.message;
        const input = post(message, owner, channels);
        if (!input) continue;
        const key = input.url.toLowerCase();
        if (update.edited_channel_post) next.delete(key);
        if (!input.raw || input.time <= now - week || input.time > now)
          continue;
        const report = makeConflictReport(input);
        if (report) next.set(key, report);
      }
      if (data.result.length) {
        offset = nextOffset;
        lastUpdate = now;
      }
      const items = [...next.entries()]
        .filter(([, x]) => x.time > now - week && x.time <= now)
        .sort(([, a], [, b]) => b.time - a.time)
        .slice(0, 120);
      retained = new Map(items);
      return [...retained.values()];
    },
  };
}
