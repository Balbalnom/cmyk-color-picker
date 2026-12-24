import { suggest } from './color/suggest';
import { presetInks } from './presets';
import { createStage } from './render';
import type { AppState } from './types';
import { DEFAULT_STATE, loadState, mountControls, saveState } from './ui';
import { mergeShared } from './ui/state';

let state = loadState() ?? DEFAULT_STATE;
/** The state as this tab last read it from storage or wrote it there. */
let seen = state;
let image: ImageBitmap | null = null;

const stage = createStage(document.querySelector<HTMLCanvasElement>('#stage')!);
const controls = mountControls(document.querySelector<HTMLElement>('#controls')!, state, apply, {
  savePicture: () => stage.toPng(),
  openImage: showImage,
  closeImage: () => showImage(null),
});

function render() {
  const { current, saved, settings, palette, showSuggestions } = state;
  stage.setScene({
    swatches: [...palette.swatches, ...saved],
    current,
    settings,
    inks: presetInks(settings.preset),
    suggestions: showSuggestions && !image ? suggest(current).map(({ cmyk }) => cmyk) : [],
    image,
  });
}

/** Makes `next` the state, together with what other tabs did to the saved swatches and the palette. */
function show(next: AppState) {
  const stored = loadState();
  state = stored ? mergeShared(next, seen, stored) : next;
  seen = stored ?? seen;
  render();
  controls.update(state);
}

function apply(next: AppState) {
  show(next);
  // After a failed save, `seen` stays without this change, so the next save tries to add it again.
  if (saveState(state)) seen = state;
}

function showImage(next: ImageBitmap | null) {
  const previous = image;
  image = next;
  render();
  previous?.close();
}

stage.onPick((current) => apply({ ...state, current }));

// Neither one saves: the current colour and settings in storage are those of the tab that made the change.
addEventListener('storage', () => show(state));
// A tab in the background can miss the storage event.
document.addEventListener('visibilitychange', () => show(state));

render();
