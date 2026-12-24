import './style.css';
import type { AppState } from '../types';
import { mountColor } from './color';
import { mountInks } from './inks';
import { mountPaints } from './paints';
import { mountPalette } from './palette';
import type { Actions, Panel } from './panel';
import { mountPicture } from './picture';
import { mountSaved } from './saved';
import { mountSettings } from './settings';
import { mountSuggestions } from './suggestions';
import { mountValue } from './value';

export { DEFAULT_STATE, loadState, saveState } from './state';

/** In the order they are shown. */
const SECTIONS = [
  mountColor,
  mountValue,
  mountPaints,
  mountSuggestions,
  mountSaved,
  mountPalette,
  mountInks,
  mountSettings,
  mountPicture,
];

/** update() runs after every change, including the panel's own, so it must never call onChange. */
export function mountControls(
  root: HTMLElement,
  state: AppState,
  onChange: (next: AppState) => void,
  actions: Actions,
): { update(state: AppState): void } {
  const panel: Panel = { state, onChange, actions };
  const refreshers = SECTIONS.map((mount) => mount(root, panel));
  const update = (next: AppState) => {
    panel.state = next;
    for (const refresh of refreshers) refresh();
  };
  update(state);
  return { update };
}
