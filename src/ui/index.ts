import './style.css';
import { cmykToScreenRgb, rgbToHex } from '../color';
import type { AppState, CMYK, Swatch } from '../types';
import { addSwatch, deleteSwatch, formatColour, renameSwatch, setChannel, setHex, toPercent } from './state';

export { loadState, saveState } from './state';

const CHANNELS = [
  ['c', 'Cyan'],
  ['m', 'Magenta'],
  ['y', 'Yellow'],
  ['k', 'Black'],
] as const;

const HEX_HINT = 'Use 3 or 6 digits, like #30346d.';

// Static markup only. Swatch names are user text and are set through value and ariaLabel.
const TEMPLATE = `
  <fieldset class="ui-colour">
    <legend>Colour</legend>
    ${CHANNELS.map(
      ([channel, name]) => `
        <div class="ui-row">
          <label for="ui-${channel}">${name}</label>
          <input type="range" min="0" max="100" data-range="${channel}" aria-label="${name} slider" />
          <input type="number" min="0" max="100" inputmode="numeric" id="ui-${channel}" />
          <span aria-hidden="true">%</span>
        </div>`,
    ).join('')}
    <div class="ui-row">
      <label for="ui-hex">Hex</label>
      <input type="text" id="ui-hex" aria-describedby="ui-hex-hint" autocomplete="off" autocapitalize="off" spellcheck="false" />
    </div>
    <p class="ui-hint" id="ui-hex-hint" aria-live="polite"></p>
  </fieldset>
  <section aria-labelledby="ui-value-title">
    <h2 id="ui-value-title">Colour value</h2>
    ${(['hex', 'rgb', 'cmyk'] as const)
      .map(
        (format) => `
        <div class="ui-row">
          <output data-value="${format}"></output>
          <button type="button" data-copy="${format}" aria-label="Copy ${format}">Copy</button>
        </div>`,
      )
      .join('')}
    <p class="ui-hint" id="ui-copy-status" role="status"></p>
    <div class="ui-row">
      <span class="ui-chip" id="ui-printed"></span>
      <span>As printed: these inks on grey paper, so it differs from the value above.</span>
    </div>
  </section>
  <section aria-labelledby="ui-saved-title">
    <h2 id="ui-saved-title">Saved swatches</h2>
    <button type="button" id="ui-save">Save swatch</button>
    <ul id="ui-saved"></ul>
  </section>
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
  </fieldset>`;

/** update() runs after every change, including the panel's own, so it must never call onChange. */
export function mountControls(
  root: HTMLElement,
  state: AppState,
  onChange: (next: AppState) => void,
): { update(state: AppState): void } {
  root.innerHTML = TEMPLATE;
  const find = <T extends HTMLElement = HTMLInputElement>(selector: string) => root.querySelector<T>(selector)!;

  const channels = CHANNELS.map(([channel]) => ({
    channel,
    range: find(`[data-range=${channel}]`),
    number: find(`#ui-${channel}`),
  }));
  for (const { channel, range, number } of channels) {
    for (const input of [range, number]) {
      input.addEventListener('input', () => {
        // Empty or half-typed: keep the last colour.
        if (input.value !== '') onChange(setChannel(state, channel, input.valueAsNumber));
      });
    }
  }

  const hex = find('#ui-hex');
  const hexHint = find('#ui-hex-hint');
  function showHexError(invalid: boolean) {
    hex.ariaInvalid = String(invalid);
    hexHint.textContent = invalid ? `Not a hex colour. ${HEX_HINT}` : HEX_HINT;
  }
  hex.addEventListener('input', () => {
    const next = setHex(state, hex.value);
    showHexError(!next);
    if (next) onChange(next);
  });

  // Leaving a field replaces whatever was typed with the colour in use.
  find('.ui-colour').addEventListener('focusout', () => {
    showHexError(false);
    refresh();
  });

  const copyStatus = find('#ui-copy-status');
  for (const format of ['hex', 'rgb', 'cmyk'] as const) {
    find(`[data-copy=${format}]`).addEventListener('click', async () => {
      const text = formatColour(state.current)[format];
      try {
        await navigator.clipboard.writeText(text);
        copyStatus.textContent = `Copied ${text}`;
      } catch {
        copyStatus.textContent = 'Copy was blocked. Select the text instead.';
      }
    });
  }

  const save = find('#ui-save');
  save.addEventListener('click', () => onChange(addSwatch(state)));

  const list = find('#ui-saved');
  const rows = new Map<string, ReturnType<typeof createRow>>();
  function createRow({ id, cmyk }: Swatch) {
    const item = document.createElement('li');
    item.className = 'ui-row';
    item.innerHTML = `
      <button type="button" class="ui-chip"></button>
      <input type="text" aria-label="Swatch name" autocomplete="off" />
      <button type="button">Delete</button>`;
    const [load, name, remove] = item.children as unknown as [HTMLButtonElement, HTMLInputElement, HTMLButtonElement];
    load.style.backgroundColor = printed(cmyk);
    load.addEventListener('click', () => onChange({ ...state, current: cmyk }));
    name.addEventListener('input', () => onChange(renameSwatch(state, id, name.value)));
    remove.addEventListener('click', () => {
      onChange(deleteSwatch(state, id));
      save.focus();
    });
    list.append(item);
    return { item, load, name, remove };
  }

  const settings = [
    { key: 'dotPitch', input: find('#ui-dot'), scale: 1, unit: ' px' },
    { key: 'grain', input: find('#ui-grain'), scale: 100, unit: '%' },
    { key: 'misregister', input: find('#ui-misregister'), scale: 100, unit: '%' },
  ] as const;
  for (const { key, input, scale } of settings) {
    input.addEventListener('input', () =>
      onChange({ ...state, settings: { ...state.settings, [key]: input.valueAsNumber / scale } }),
    );
  }
  const spin = find('#ui-spin');
  spin.addEventListener('change', () =>
    onChange({ ...state, settings: { ...state.settings, spin: spin.checked } }),
  );

  function refresh() {
    for (const { channel, range, number } of channels) {
      const percent = String(toPercent(state.current[channel]));
      range.value = percent;
      setText(number, percent);
    }
    const values = formatColour(state.current);
    setText(hex, values.hex);
    for (const format of ['hex', 'rgb', 'cmyk'] as const) {
      find(`[data-value=${format}]`).textContent = values[format];
    }
    find('#ui-printed').style.backgroundColor = printed(state.current);

    for (const [id, { item }] of rows) {
      if (state.saved.some((swatch) => swatch.id === id)) continue;
      item.remove();
      rows.delete(id);
    }
    for (const swatch of state.saved) {
      const row = rows.get(swatch.id) ?? createRow(swatch);
      rows.set(swatch.id, row);
      setText(row.name, swatch.name);
      row.load.ariaLabel = `Load ${swatch.name}`;
      row.remove.ariaLabel = `Delete ${swatch.name}`;
    }

    for (const { key, input, scale, unit } of settings) {
      const value = Math.round(state.settings[key] * scale * 10) / 10;
      input.value = String(value);
      input.nextElementSibling!.textContent = value + unit;
    }
    spin.checked = state.settings.spin;
  }

  showHexError(false);
  refresh();
  return {
    update(next) {
      state = next;
      refresh();
    },
  };
}

const printed = (cmyk: CMYK) => rgbToHex(cmykToScreenRgb(cmyk));

/** Leaves the field alone while the user is typing in it. */
function setText(input: HTMLInputElement, value: string) {
  if (input !== document.activeElement) input.value = value;
}
