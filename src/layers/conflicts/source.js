import { readResponseJsonCapped } from '../../sources/httpBody.js';

const MAX_BYTES = 8 * 1024 * 1024;

/** Fetch a public conflict snapshot only when the layer requests one. */
export function createConflictSource({
  fetchImpl = (...args) => globalThis.fetch(...args),
  timeoutMs = 30_000,
} = {}) {
  return {
    async getSnapshot({ signal } = {}) {
      signal?.throwIfAborted();
      const timeout = AbortSignal.timeout(timeoutMs);
      const request = signal ? AbortSignal.any([signal, timeout]) : timeout;
      const response = await fetchImpl('/api/conflicts', {
        signal: request,
        cache: 'no-store',
        redirect: 'error',
      });
      if (!response.ok) {
        void response.body?.cancel().catch(() => {});
        throw new Error(`Conflict Map unavailable (HTTP ${response.status})`);
      }
      return readResponseJsonCapped(response, MAX_BYTES, request);
    },
  };
}
