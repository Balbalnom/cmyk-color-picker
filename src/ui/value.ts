import { addSection, type Panel, printed } from './panel';
import { formatColour } from './state';

const FORMATS = ['hex', 'rgb', 'cmyk'] as const;

export function mountValue(root: HTMLElement, panel: Panel) {
  const { find } = addSection(
    root,
    `
    <section aria-labelledby="ui-value-title">
      <h2 id="ui-value-title">Colour value</h2>
      ${FORMATS.map(
        (format) => `
          <div class="ui-row">
            <output data-value="${format}"></output>
            <button type="button" data-copy="${format}" aria-label="Copy ${format}">Copy</button>
          </div>`,
      ).join('')}
      <p class="ui-hint" id="ui-copy-status" role="status"></p>
      <div class="ui-row">
        <span class="ui-chip" id="ui-printed"></span>
        <span>As printed: all four inks and the paper of the chosen preset, so it differs from the value above.</span>
      </div>
    </section>`,
  );

  const copyStatus = find('#ui-copy-status');
  for (const format of FORMATS) {
    find(`[data-copy=${format}]`).addEventListener('click', async () => {
      const text = formatColour(panel.state.current)[format];
      try {
        await navigator.clipboard.writeText(text);
        copyStatus.textContent = `Copied ${text}`;
      } catch {
        copyStatus.textContent = 'Copy was blocked. Select the text instead.';
      }
    });
  }

  return () => {
    const values = formatColour(panel.state.current);
    for (const format of FORMATS) find(`[data-value=${format}]`).textContent = values[format];
    find('#ui-printed').style.backgroundColor = printed(panel.state.current, panel.state);
  };
}
