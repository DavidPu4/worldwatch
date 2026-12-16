import { reportProxy } from './common/reportProxy.js';
import { worldNewsFeeds } from './predictiveWorldNews.js';
import { hazardFeeds } from './predictiveHazards.js';

export function predictiveMonitorProxy(options = {}) {
  return reportProxy({
    name: 'predictive-monitor',
    route: '/api/predictive/monitor',
    feeds: [...worldNewsFeeds, ...hazardFeeds],
    maxAgeMs: 86_400_000,
    ...options,
  });
}
