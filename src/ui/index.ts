import './style.css';
import type { AppState } from '../types';
import { mountColour } from './colour';
import type { Panel } from './panel';
import { mountSaved } from './saved';
import { mountSettings } from './settings';
import { mountValue } from './value';

export { loadState, saveState } from './state';

/** In the order they are shown. */
const SECTIONS = [mountColour, mountValue, mountSaved, mountSettings];

/** update() runs after every change, including the panel's own, so it must never call onChange. */
export function mountControls(
  root: HTMLElement,
  state: AppState,
  onChange: (next: AppState) => void,
): { update(state: AppState): void } {
  const panel: Panel = { state, onChange };
  const refreshers = SECTIONS.map((mount) => mount(root, panel));
  const update = (next: AppState) => {
    panel.state = next;
    for (const refresh of refreshers) refresh();
  };
  update(state);
  return { update };
}
