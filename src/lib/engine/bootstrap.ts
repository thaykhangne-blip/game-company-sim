/**
 * Start the existing browser-only simulation exactly once per loaded page.
 * The old entrypoint still owns save recovery, initialization, globals and
 * simulation timing. Do not import the game engine from SSR components.
 */
let bootPromise: Promise<void> | null = null;

export function bootLegacyGame(): Promise<void> {
  if (typeof window === 'undefined') {
    return Promise.reject(new Error('The game can only start in a browser'));
  }

  if (!bootPromise) {
    bootPromise = import('../../main.js')
      .then((): void => undefined)
      .catch((error: unknown): never => {
        bootPromise = null;
        throw error;
      });
  }
  return bootPromise;
}
