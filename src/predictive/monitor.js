import { onBeforeUnmount, onMounted, reactive } from 'vue';
import { httpUrl, neutralText } from './model.js';

const minute = 60_000;
const day = 1440 * minute;
export const precisionLabels = {
  point: 'Reported epicenter',
  city: 'City estimate',
  country: 'Country reference',
  area: 'Affected area',
};
export const levels = ['', 'Update', 'Major', 'Urgent'];
export function age(time, now) {
  const elapsed = Math.floor((now - time) / minute);
  return elapsed < 1
    ? 'Just now'
    : elapsed < 60
      ? elapsed + 'm ago'
      : Math.floor(elapsed / 60) + 'h ago';
}
export function utc(time) {
  return new Date(time).toISOString().slice(11, 16) + ' UTC';
}
export function locationNote(event) {
  if (event.precision !== 'point') return precisionLabels[event.precision];
  const coord = (n, pos, neg) =>
    Math.abs(n).toFixed(3) + '°' + (n < 0 ? neg : pos);
  return coord(event.lat, 'N', 'S') + '  ' + coord(event.lon, 'E', 'W');
}
function acceptable(event, now) {
  const text = (v) => typeof v === 'string' && v.trim() && v.length <= 512;
  return (
    event &&
    [event.title, event.id, event.place, event.publisher, event.category].every(
      text,
    ) &&
    Number.isFinite(event.time) &&
    event.time > now - day &&
    event.time <= now &&
    Number.isFinite(event.lat) &&
    Math.abs(event.lat) <= 90 &&
    Number.isFinite(event.lon) &&
    Math.abs(event.lon) <= 180 &&
    [1, 2, 3].includes(event.priority) &&
    Object.hasOwn(precisionLabels, event.precision) &&
    httpUrl(event.url).startsWith('https://') &&
    neutralText(event.title) === event.title
  );
}

// The initial snapshot is a baseline. Only subsequent important reports or
// escalations can interrupt a view. A briefly unavailable source can rejoin
// without replaying a day's worth of alerts.
export function incomingAlerts(events, seen, initial, now) {
  for (const [key, entry] of seen)
    if (entry.time <= now - day) seen.delete(key);
  const fresh = [];
  for (const event of events) {
    const priority = seen.get(event.id)?.priority || 0;
    seen.set(event.id, {
      priority: Math.max(priority, event.priority),
      time: event.time,
    });
    if (
      !initial &&
      event.priority >= 2 &&
      event.priority > priority &&
      event.time >= now - 2 * 60 * minute
    )
      fresh.push(event);
  }
  return fresh.sort((a, b) => b.priority - a.priority || b.time - a.time);
}

export function useNewsMonitor() {
  const state = reactive({
    events: [],
    sources: [],
    checked: 0,
    loading: false,
    failed: false,
    alert: null,
    refresh,
  });
  const seen = new Map();
  const life = new AbortController();
  let baseline = false;
  let timer, dispatchTimer;
  const pending = [];
  function dispatch() {
    dispatchTimer = undefined;
    while (pending.length) {
      const id = pending.shift();
      const alert = state.events.find((e) => e.id === id && e.priority >= 2);
      if (!alert) continue;
      state.alert = alert;
      // Leave each new story on the map long enough to read, even if
      // multiple sources publish between checks.
      dispatchTimer = setTimeout(dispatch, 15000);
      break;
    }
  }
  let attempted = 0;
  async function refresh() {
    if (state.loading || life.signal.aborted) return;
    clearTimeout(timer);
    attempted = Date.now();
    state.loading = true;
    try {
      const response = await fetch('/api/predictive/monitor', {
        redirect: 'error',
        cache: 'no-store',
        signal: AbortSignal.any([life.signal, AbortSignal.timeout(12_000)]),
      });
      if (!response.ok) throw new Error();
      const data = await response.json();
      if (
        !data?.sources?.length ||
        !Array.isArray(data.events) ||
        !Number.isFinite(data.checked)
      )
        throw new Error();
      life.signal.throwIfAborted();
      const now = Date.now();
      const events = data.events
        .filter((e) => acceptable(e, now))
        .sort((a, b) => b.time - a.time);
      state.sources = data.sources;
      state.checked = data.checked;
      state.failed = !data.sources.some((x) => x.state === 'live');
      state.events = events;
      if (!state.failed) {
        const alerts = incomingAlerts(events, seen, !baseline, now);
        pending.push(...alerts.map((x) => x.id));
        if (pending.length && !dispatchTimer) dispatch();
        baseline = true;
      }
    } catch {
      if (life.signal.aborted) return;
      state.failed = true;
      state.sources = state.sources.map((x) => ({ ...x, state: 'offline' }));
      state.events = state.events.filter((e) => acceptable(e, Date.now()));
    } finally {
      if (!life.signal.aborted) {
        if (state.alert && !state.events.some((e) => e.id === state.alert.id))
          state.alert = null;
        state.loading = false;
        timer = setTimeout(refresh, minute);
      }
    }
  }
  function resume() {
    if (!document.hidden && Date.now() - attempted >= 55_000) refresh();
  }
  onMounted(() => {
    refresh();
    document.addEventListener('visibilitychange', resume);
    window.addEventListener('online', refresh);
  });
  onBeforeUnmount(() => {
    clearTimeout(timer);
    clearTimeout(dispatchTimer);
    document.removeEventListener('visibilitychange', resume);
    window.removeEventListener('online', refresh);
    life.abort();
  });
  return state;
}
