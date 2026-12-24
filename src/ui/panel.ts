import { cmykToScreenRgb, rgbToHex } from '../color';
import { presetInks } from '../presets';
import type { AppState, CMYK } from '../types';

/** Things the panel can ask for that are not part of the state. A rejection's message is written for the user. */
export type Actions = {
  savePicture(): Promise<Blob>;
  /** Shows the picture until another one replaces it or it is closed, and then frees it. */
  openImage(image: ImageBitmap): void;
  closeImage(): void;
};

/** What every section gets. `state` is replaced on each change, so read it when it is needed. */
export type Panel = {
  state: AppState;
  onChange: (next: AppState) => void;
  actions: Actions;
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

/** The CSS colour of a mix as printed with the chosen inks and paper. */
export const printed = (cmyk: CMYK, { settings }: AppState) =>
  rgbToHex(cmykToScreenRgb(cmyk, presetInks(settings.preset)));

/** Leaves the field alone while the user is typing in it. */
export function setText(input: HTMLInputElement, value: string) {
  if (input !== document.activeElement) input.value = value;
}
