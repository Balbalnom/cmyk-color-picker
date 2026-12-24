import { addSection, type Panel } from './panel';

export function mountSettings(root: HTMLElement, panel: Panel) {
  const { find } = addSection(
    root,
    `
    <fieldset>
      <legend>Print settings</legend>
      <div class="ui-row">
        <label for="ui-dot">Dot size</label>
        <input type="range" id="ui-dot" min="3" max="12" step="0.5" />
        <output for="ui-dot"></output>
      </div>
      <div class="ui-row">
        <label for="ui-grain">Grain</label>
        <input type="range" id="ui-grain" min="0" max="100" />
        <output for="ui-grain"></output>
      </div>
      <div class="ui-row">
        <label for="ui-misregister">Misregistration</label>
        <input type="range" id="ui-misregister" min="0" max="100" />
        <output for="ui-misregister"></output>
      </div>
      <label class="ui-row"><input type="checkbox" id="ui-spin" /> Spin</label>
    </fieldset>`,
  );

  const settings = [
    { key: 'dotPitch', input: find('#ui-dot'), scale: 1, unit: ' px' },
    { key: 'grain', input: find('#ui-grain'), scale: 100, unit: '%' },
    { key: 'misregister', input: find('#ui-misregister'), scale: 100, unit: '%' },
  ] as const;
  for (const { key, input, scale } of settings) {
    input.addEventListener('input', () =>
      panel.onChange({ ...panel.state, settings: { ...panel.state.settings, [key]: input.valueAsNumber / scale } }),
    );
  }
  const spin = find('#ui-spin');
  spin.addEventListener('change', () =>
    panel.onChange({ ...panel.state, settings: { ...panel.state.settings, spin: spin.checked } }),
  );

  return () => {
    for (const { key, input, scale, unit } of settings) {
      const value = Math.round(panel.state.settings[key] * scale * 10) / 10;
      input.value = String(value);
      input.nextElementSibling!.textContent = value + unit;
    }
    spin.checked = panel.state.settings.spin;
  };
}
