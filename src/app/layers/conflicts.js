import { createApp, shallowReactive } from 'vue';
import { createConflictLayer } from '../../layers/conflicts/index.js';
import ConflictMap from '../../layers/conflicts/ConflictMap.vue';

function mountPanel(props) {
  const host = document.createElement('div');
  host.id = 'gev-conflicts';
  const app = createApp(ConflictMap, props);
  document.body.append(host);
  try {
    app.mount(host);
  } catch (error) {
    host.remove();
    throw error;
  }
  return () => {
    try {
      app.unmount();
    } finally {
      host.remove();
    }
  };
}

/** Keep the Vue panel and its lifetime at the application boundary. */
export function createApplicationConflicts({ source }) {
  return createConflictLayer({
    source,
    createState: shallowReactive,
    mountPanel,
  });
}
