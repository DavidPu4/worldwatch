import test from 'node:test';
import assert from 'node:assert/strict';
import { LayerLifecycle } from '../data/lifecycle.js';
import { LayerStateCoordinator } from '../data/layerStateCoordinator.js';
import { launchConflictLink } from './conflictLink.js';

function makePage(search) {
  const location = new URL('https://localhost/' + search);
  const state = { entry: 7 };
  return {
    location,
    history: {
      state,
      replaceState(next, _, href) {
        assert.equal(next, state);
        location.href = href;
      },
    },
  };
}

test('a conflict link opens after an off restore and leaves the standard toggle in charge', async (t) => {
  const dataManager = new LayerLifecycle({});
  const origins = [];
  dataManager.register({
    id: 'conflicts',
    init() {},
    enable(_, { visibilityOrigin }) {
      origins.push(visibilityOrigin);
    },
    update() {},
    disable() {},
  });
  dataManager.finalizeRegistrations([
    { id: 'conflicts', disposition: 'enabled-only' },
  ]);
  const coordinator = new LayerStateCoordinator(dataManager, null);
  t.after(async () => {
    coordinator.destroy();
    await dataManager.destroyAll();
  });
  await coordinator.start({ allowLocalState: false });

  const restore = Promise.withResolvers();
  const options = {
    controls: { styleManager: { initialRestorePromise: restore.promise } },
    data: { dataManager },
    signal: new AbortController().signal,
  };
  const page = makePage('?conflicts=1&welcome=0#v=2&l=');
  const pending = launchConflictLink(options, page);
  await dataManager.setEnabled('conflicts', false, { origin: 'share-link' });
  assert.deepEqual(origins, []);
  page.location.hash = 'v=2&l=e';
  restore.resolve();
  await pending;
  assert.deepEqual(origins, ['conflict-link']);
  assert.deepEqual(coordinator.getDurableState().enabledLayerIds, [
    'conflicts',
  ]);
  assert.equal(page.location.search, '?welcome=0');
  assert.equal(page.location.hash, '#v=2&l=e');
  await dataManager.setEnabled('conflicts', false, { origin: 'user' });
  await launchConflictLink(options, page);
  assert.deepEqual(coordinator.getDurableState().enabledLayerIds, []);
  assert.deepEqual(origins, ['conflict-link']);
});

test('disabled links and disposed applications leave the view intact', async () => {
  const controller = new AbortController();
  const options = {
    controls: { styleManager: {} },
    data: {
      dataManager: { setEnabled: () => assert.fail('unexpected enable') },
    },
    signal: controller.signal,
  };
  await launchConflictLink(options, makePage('?conflicts=0'));
  const page = makePage('?conflicts=1');
  const pending = launchConflictLink(options, page);
  controller.abort();
  await pending;
  assert.equal(page.location.search, '?conflicts=1');
});
