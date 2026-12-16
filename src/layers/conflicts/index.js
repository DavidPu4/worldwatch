import { rendererOf } from '../../render/rendererOf.js';
import {
  isPointerFree,
  cockpitHoldsCamera,
} from '../../data/inputOwnership.js';
import { prefersReducedMotion } from '../../reducedMotion.js';
import { validReport, categories } from './reports.js';

const ID = 'conflicts';
const empty = () => ({
  events: [],
  sources: [],
  checked: 0,
  loading: false,
  failed: false,
});
export function createConflictLayer({
  source,
  createState = (state) => state,
  mountPanel,
}) {
  const state = createState(empty());
  let viewer, panel, manager, navigate, unmount, controller;
  let visibleCount;
  let enabled = false,
    destroyed = false;
  function fly(destination) {
    if (!enabled || !isPointerFree() || cockpitHoldsCamera()) return;
    navigate?.(
      () =>
        enabled &&
        rendererOf(viewer)?.camera.flyTo(destination, {
          durationS: prefersReducedMotion() ? 0 : 1.1,
          orientation: { heading: 0, pitch: -Math.PI / 2, roll: 0 },
        }),
    );
  }
  function disable() {
    enabled = false;
    controller?.abort();
    controller = null;
    unmount?.();
    unmount = null;
    visibleCount = undefined;
    Object.assign(state, empty());
  }
  return {
    id: ID,
    name: 'Conflict Map',
    icon: '◉',
    source: 'Public news feeds',
    updateInterval: 120_000,
    getMapSwatch: () =>
      Object.entries(categories).map(([label, { color }]) => ({
        label,
        color,
      })),
    attachDataManager(value) {
      manager = value;
    },
    attachShellServices(services) {
      navigate = services?.runNavigation;
    },
    init(nextViewer, { panel: nextPanel } = {}) {
      viewer = nextViewer;
      panel = nextPanel;
    },
    enable(_viewer, { visibilityOrigin } = {}) {
      if (enabled || destroyed) return;
      enabled = true;
      const renderer = rendererOf(viewer);
      if (!renderer?.query || !renderer?.frame || !renderer?.canvas) return;
      unmount = mountPanel?.({
        renderer,
        state,
        focusOnOpen:
          visibilityOrigin === 'user' || visibilityOrigin === 'conflict-link',
        onNavigate: fly,
        onRefresh: () => manager?.refreshLayer(ID),
        onCount(count) {
          visibleCount = count;
          panel?.invalidate();
        },
        onClose: () => manager?.setEnabled(ID, false, { origin: 'user' }),
      });
    },
    async update(_viewer, { signal } = {}) {
      if (!enabled || destroyed || signal?.aborted) return;
      controller?.abort();
      const request = (controller = new AbortController());
      const active = signal
        ? AbortSignal.any([signal, request.signal])
        : request.signal;
      state.loading = true;
      try {
        const { events, sources, checked } = await source.getSnapshot({
          signal: active,
        });
        if (active.aborted || !enabled) return;
        if (
          !Array.isArray(events) ||
          !Array.isArray(sources) ||
          !Number.isFinite(checked)
        )
          throw new TypeError('Invalid conflict feed');
        state.events = events.filter(validReport);
        state.sources = sources;
        state.checked = checked;
        state.failed = !sources.some((s) => s.state !== 'offline');
      } catch {
        if (!active.aborted) state.failed = true;
      } finally {
        if (controller === request) {
          state.loading = false;
          controller = null;
          panel?.invalidate();
        }
      }
    },
    disable,
    getStats() {
      const live = state.sources.filter((s) => s.state === 'live').length;
      return {
        count: visibleCount ?? state.events.length,
        loading: state.loading,
        lastUpdate: state.checked || null,
        source: 'Public news feeds',
        partial: live > 0 && live < state.sources.length,
        stale: (!live || state.failed) && !!state.events.length,
        unavailable: state.failed && !state.events.length,
      };
    },
    destroy() {
      disable();
      destroyed = true;
      viewer = panel = manager = navigate = null;
    },
  };
}
