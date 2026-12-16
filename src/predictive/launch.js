import { createApp } from 'vue';
import { onLocaleChange, t } from '../i18n/index.js';

export function installPredictive({ scene, signal, defer }) {
  const actions = document.getElementById('top-center-actions');
  if (!actions) return;
  let desk;
  const trigger = document.createElement('button');
  trigger.id = 'predictive-history';
  trigger.innerHTML =
    '<svg width="19" height="19" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" aria-hidden="true"><circle cx="12" cy="12" r="9"/><path d="M3 12h18M12 3c-5 5-5 13 0 18M12 3c5 5 5 13 0 18M12 3v18"/></svg><span translate="no"></span>';
  const caption = trigger.querySelector('span');
  const featureName = 'Predictive History';
  let failed = false;
  function updateTrigger() {
    caption.textContent = failed ? t('Retry History') : featureName;
    trigger.title = failed
      ? t('Could not load the history panel. Click to retry.')
      : t('Open Predictive History');
    trigger.setAttribute('aria-label', trigger.title);
  }
  updateTrigger();
  defer(onLocaleChange(updateTrigger));
  actions.append(trigger);
  const host = document.createElement('div');
  host.id = 'ph-root';
  document.body.append(host);
  async function open() {
    if (trigger.disabled || signal.aborted) return;
    trigger.disabled = true;
    try {
      if (!desk) {
        const { default: Desk } = await import('./ForecastDesk.vue');
        if (signal.aborted) return;
        desk = createApp(Desk, {
          scene,
          onClose: () => {
            desk.unmount();
            desk = null;
            trigger.focus({ preventScroll: true });
          },
        });
        desk.mount(host);
        failed = false;
      }
    } catch (err) {
      console.error('Predictive History failed to open', err);
      desk?.unmount();
      desk = null;
      failed = true;
    } finally {
      updateTrigger();
      trigger.disabled = false;
    }
  }
  trigger.addEventListener('click', open);
  if (new URLSearchParams(location.search).get('history') === '1') open();
  defer(() => {
    desk?.unmount();
    trigger.remove();
    host.remove();
  });
}
