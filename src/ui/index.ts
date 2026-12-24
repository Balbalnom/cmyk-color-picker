// Stub: renders and stores nothing until the UI module is built.
import type { AppState } from '../types';

/** update() runs after every change, including the panel's own, so it must never call onChange. */
export function mountControls(
  root: HTMLElement,
  state: AppState,
  onChange: (next: AppState) => void,
): { update(state: AppState): void } {
  return { update() {} };
}

export function loadState(): AppState | null {
  return null;
}

export function saveState(state: AppState): void {}
