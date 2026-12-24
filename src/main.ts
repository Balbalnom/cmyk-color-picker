import { DB16 } from './color';
import { DEFAULT_SETTINGS } from './inks';
import { createStage } from './render';
import type { AppState } from './types';
import { loadState, mountControls, saveState } from './ui';

let state: AppState = loadState() ?? {
  current: { c: 0.75, m: 0.5, y: 0, k: 0.37 },
  saved: [],
  settings: DEFAULT_SETTINGS,
};

const stage = createStage(document.querySelector<HTMLCanvasElement>('#stage')!);
const controls = mountControls(document.querySelector<HTMLElement>('#controls')!, state, apply);

function render() {
  stage.setScene({ swatches: [...DB16, ...state.saved], current: state.current, settings: state.settings });
}

function apply(next: AppState) {
  state = next;
  render();
  controls.update(state);
  saveState(state);
}

stage.onPick((current) => apply({ ...state, current }));

render();
