import './inks.css';
import { DEFAULT_SETTINGS } from '../inks';
import { PRESETS } from '../presets';
import type { PrintSettings } from '../types';
import { addSection, type Panel } from './panel';

const LAYERS = [
  ['c', 'Cyan'],
  ['m', 'Magenta'],
  ['y', 'Yellow'],
  ['k', 'Black'],
] as const;

export function mountInks(root: HTMLElement, panel: Panel) {
  const { find } = addSection(
    root,
    `
    <fieldset>
      <legend>Inks and paper</legend>
      <div class="ui-row">
        <label for="ui-preset">Preset</label>
        <select id="ui-preset">
          ${PRESETS.map(({ id, name }) => `<option value="${id}">${name}</option>`).join('')}
        </select>
      </div>
      <div class="ui-layers">
        ${LAYERS.map(
          ([layer, name]) => `<label class="ui-row"><input type="checkbox" data-layer="${layer}" /> ${name}</label>`,
        ).join('')}
      </div>
      <button type="button" id="ui-all-inks">All inks</button>
    </fieldset>`,
  );

  const change = (settings: Partial<PrintSettings>) =>
    panel.onChange({ ...panel.state, settings: { ...panel.state.settings, ...settings } });

  const preset = find<HTMLSelectElement>('#ui-preset');
  preset.addEventListener('change', () => change({ preset: preset.value }));

  const layers = LAYERS.map(([layer]) => ({ layer, input: find(`[data-layer=${layer}]`) }));
  for (const { layer, input } of layers) {
    input.addEventListener('change', () =>
      change({ layers: { ...panel.state.settings.layers, [layer]: input.checked } }),
    );
  }
  find('#ui-all-inks').addEventListener('click', () => change({ layers: DEFAULT_SETTINGS.layers }));

  return () => {
    const { settings } = panel.state;
    preset.value = settings.preset;
    // An unknown id is printed as the standard preset, which is the first one.
    if (preset.selectedIndex === -1) preset.selectedIndex = 0;
    for (const { layer, input } of layers) input.checked = settings.layers[layer];
  };
}
