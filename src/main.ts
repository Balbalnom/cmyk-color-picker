import { suggest } from './color/suggest';
import { presetInks } from './presets';
import { createStage } from './render';
import type { AppState } from './types';
import { DEFAULT_STATE, loadState, mountControls, saveState } from './ui';

let state = loadState() ?? DEFAULT_STATE;

const stage = createStage(document.querySelector<HTMLCanvasElement>('#stage')!);
const controls = mountControls(document.querySelector<HTMLElement>('#controls')!, state, apply, {
  savePicture: () => stage.toPng(),
  openImage: () => Promise.reject(new Error('Opening a picture is not available yet.')),
  closeImage() {},
});

function render() {
  const { current, saved, settings, palette, showSuggestions } = state;
  stage.setScene({
    swatches: [...palette.swatches, ...saved],
    current,
    settings,
    inks: presetInks(settings.preset),
    suggestions: showSuggestions ? suggest(current).map(({ cmyk }) => cmyk) : [],
    image: null,
  });
}

function apply(next: AppState) {
  state = next;
  render();
  controls.update(state);
  saveState(state);
}

stage.onPick((current) => apply({ ...state, current }));

render();
