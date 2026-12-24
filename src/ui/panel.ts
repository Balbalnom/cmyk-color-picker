import { cmykToScreenRgb, rgbToHex } from '../color';
import type { AppState, CMYK } from '../types';

/** What every section gets. `state` is replaced on each change, so read it when it is needed. */
export type Panel = {
  state: AppState;
  onChange: (next: AppState) => void;
};

/** Adds a section's markup to the panel. Static markup only: names are user text and are set through properties. */
export function addSection(root: HTMLElement, html: string) {
  root.insertAdjacentHTML('beforeend', html);
  const section = root.lastElementChild!;
  return {
    section,
    find: <T extends HTMLElement = HTMLInputElement>(selector: string) => section.querySelector<T>(selector)!,
  };
}

/** The CSS colour of a mix as printed. */
export const printed = (cmyk: CMYK) => rgbToHex(cmykToScreenRgb(cmyk));

/** Leaves the field alone while the user is typing in it. */
export function setText(input: HTMLInputElement, value: string) {
  if (input !== document.activeElement) input.value = value;
}
