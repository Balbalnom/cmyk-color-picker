import { suggest } from './color/suggest';
import { presetInks } from './presets';
import { createStage } from './render';
import type { AppState } from './types';
import { DEFAULT_STATE, loadState, mountControls, saveState } from './ui';

let state = loadState() ?? DEFAULT_STATE;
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

function apply(next: AppState) {
  state = next;
  render();
  controls.update(state);
  saveState(state);
}

function showImage(next: ImageBitmap | null) {
  const previous = image;
  image = next;
  render();
  previous?.close();
}

stage.onPick((current) => apply({ ...state, current }));

render();
