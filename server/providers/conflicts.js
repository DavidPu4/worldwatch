import { reportProxy } from './common/reportProxy.js';
import { telegramFeed } from './conflictTelegram.js';
import { conflictFeeds } from './conflictReports.js';

export function conflictProxy(options = {}) {
  const bot = telegramFeed();
  return reportProxy({
    name: 'conflict-reports',
    route: '/api/conflicts',
    feeds: bot ? [...conflictFeeds, bot] : conflictFeeds,
    maxAgeMs: 7 * 86_400_000,
    sizeLimit: 4 * 1024 * 1024,
    userAgent: 'Worldwatch/1.0 (public RSS reader)',
    retain: true,
    ...options,
  });
}
