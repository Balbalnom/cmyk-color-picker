import { addSection, type Panel, setText } from './panel';
import { formatColour, setChannel, setHex, toPercent } from './state';

const CHANNELS = [
  ['c', 'Cyan'],
  ['m', 'Magenta'],
  ['y', 'Yellow'],
  ['k', 'Black'],
] as const;

const HEX_HINT = 'Use 3 or 6 digits, like #30346d.';

export function mountColour(root: HTMLElement, panel: Panel) {
  const { section, find } = addSection(
    root,
    `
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
    </fieldset>`,
  );

  const channels = CHANNELS.map(([channel]) => ({
    channel,
    range: find(`[data-range=${channel}]`),
    number: find(`#ui-${channel}`),
  }));
  for (const { channel, range, number } of channels) {
    for (const input of [range, number]) {
      input.addEventListener('input', () => {
        // Empty or half-typed: keep the last colour.
        if (input.value !== '') panel.onChange(setChannel(panel.state, channel, input.valueAsNumber));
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
    const next = setHex(panel.state, hex.value);
    showHexError(!next);
    if (next) panel.onChange(next);
  });

  // Leaving a field replaces whatever was typed with the colour in use.
  section.addEventListener('focusout', () => {
    showHexError(false);
    refresh();
  });

  function refresh() {
    for (const { channel, range, number } of channels) {
      const percent = String(toPercent(panel.state.current[channel]));
      range.value = percent;
      setText(number, percent);
    }
    setText(hex, formatColour(panel.state.current).hex);
  }

  showHexError(false);
  return refresh;
}
