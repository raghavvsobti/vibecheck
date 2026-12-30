import type { UpdateState } from './appUpdate';

// Google Play distributes and updates this build. No alternative download/installation path.
export const BUILD = 0;
export const updatesSupported = false;
const state: UpdateState = { phase: 'idle' };
export async function checkForUpdate(force = false) { void force; }
export async function installUpdate() {}
export function updateLater() {}
export function useUpdateWatcher() {}
export function useAppUpdate(): { state: UpdateState; showCard: boolean } {
  return { state, showCard: false };
}
