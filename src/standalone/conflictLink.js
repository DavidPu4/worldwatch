/** Apply a one-shot Conflict Map launch on top of the restored view. */
export async function launchConflictLink(
  { controls: { styleManager }, data: { dataManager }, signal },
  page = globalThis,
) {
  if (new URLSearchParams(page.location?.search).get('conflicts') !== '1')
    return;

  // The saved view can explicitly turn this layer off. Give it the first
  // turn so that the launch has the same effect as opening the layer by hand.
  await Promise.resolve(styleManager.initialRestorePromise).catch(() => {
    // Controls report restoration failures. The layer can still be opened.
  });
  if (signal.aborted) return;
  const opened = await dataManager.setEnabled('conflicts', true, {
    origin: 'conflict-link',
    signal,
  });
  if (
    !opened ||
    signal.aborted ||
    !dataManager.isEffectivelyEnabled('conflicts')
  )
    return;

  // A link has its own focus behavior. Once open, let the normal layer state
  // own the toggle and future reloads without replaying the camera movement.
  if (!dataManager.adoptLayerVisibility('conflicts', true, { origin: 'user' }))
    return;
  const url = new URL(page.location.href);
  if (url.searchParams.get('conflicts') !== '1') return;
  url.searchParams.delete('conflicts');
  page.history.replaceState(page.history.state, '', url.href);
}
