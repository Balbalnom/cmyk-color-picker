import { formatPalette, type Palette, parsePalette } from '../palette';
import type { AppState } from '../types';
import './palette.css';
import { addSection, type Panel } from './panel';
import { DEFAULT_STATE } from './state';

type Scope = 'palette' | 'saved' | 'both';
type Format = Parameters<typeof formatPalette>[2];

/** Compares ids: a palette loaded from storage is a copy, and an imported one can also be named DB16. */
export const isBuiltIn = ({ swatches }: Palette) => swatches[0]?.id === DEFAULT_STATE.palette.swatches[0].id;

export function paletteToExport({ palette, saved }: AppState, scope: Scope): Palette {
  if (scope === 'palette') return palette;
  if (scope === 'saved') return { name: 'Saved swatches', swatches: saved };
  return { name: `${palette.name} and saved swatches`, swatches: [...palette.swatches, ...saved] };
}

/** What to know before exporting; empty when there is nothing to say. */
export function exportNote({ name, swatches }: Palette, format: Format): string {
  if (!swatches.length) return 'There are no saved swatches to export yet.';
  if (format === 'css') return 'CSS cannot be imported here again. Use JSON or a hex list for that.';
  // Reading it back, not counting: repeated colours do not count towards the limit.
  return 'error' in parsePalette(formatPalette(name, swatches, format))
    ? 'This export has more than 64 colours, so it cannot be imported here again.'
    : '';
}

export function mountPalette(root: HTMLElement, panel: Panel) {
  // The file field has no accept list: phones grey out .gpl and .hex files when there is one.
  const { find } = addSection(
    root,
    `
    <section class="ui-palette" aria-labelledby="ui-palette-title">
      <h2 id="ui-palette-title">Palette</h2>
      <p id="ui-palette-current"></p>
      <button type="button" id="ui-palette-reset">Back to DB16</button>
      <h3>Import</h3>
      <label for="ui-palette-text">Paste a hex list, GIMP .gpl or JSON, or choose a file</label>
      <textarea id="ui-palette-text" rows="3" aria-describedby="ui-palette-status" autocomplete="off" autocapitalize="off" spellcheck="false"></textarea>
      <div class="ui-row">
        <button type="button" id="ui-palette-paste">Import text</button>
        <button type="button" id="ui-palette-choose">Import file…</button>
        <input type="file" id="ui-palette-file" hidden />
      </div>
      <p class="ui-hint" id="ui-palette-status" role="status"></p>
      <h3>Export</h3>
      <div class="ui-row">
        <label for="ui-palette-scope">Colours</label>
        <select id="ui-palette-scope">
          <option value="palette">This palette</option>
          <option value="saved">Saved swatches</option>
          <option value="both">Both</option>
        </select>
      </div>
      <div class="ui-row">
        <label for="ui-palette-format">Format</label>
        <select id="ui-palette-format">
          <option value="css">CSS variables</option>
          <option value="json">JSON</option>
          <option value="hex">Hex list</option>
        </select>
      </div>
      <p class="ui-hint" id="ui-palette-note" role="status"></p>
      <div class="ui-row">
        <button type="button" id="ui-palette-copy" aria-label="Copy export">Copy</button>
        <button type="button" id="ui-palette-download" aria-label="Download export">Download</button>
      </div>
      <p class="ui-hint" id="ui-palette-copied" role="status"></p>
    </section>`,
  );

  const text = find<HTMLTextAreaElement>('#ui-palette-text');
  const file = find('#ui-palette-file');
  const choose = find('#ui-palette-choose');
  const reset = find('#ui-palette-reset');
  const status = find('#ui-palette-status');

  function showStatus(message: string, failed = false) {
    status.textContent = message;
    status.classList.toggle('ui-palette-error', failed);
    text.ariaInvalid = 'false';
  }

  function load(palette: Palette) {
    showStatus(`Loaded ${palette.name}.`);
    panel.onChange({ ...panel.state, palette });
  }

  find('#ui-palette-paste').addEventListener('click', () => {
    const result = text.value.trim() ? parsePalette(text.value) : { error: 'Paste at least one colour first.' };
    if ('error' in result) {
      showStatus(result.error, true);
      text.ariaInvalid = 'true';
      return;
    }
    text.value = '';
    load(result);
  });

  choose.addEventListener('click', () => file.click());
  file.addEventListener('change', async () => {
    const [chosen] = file.files!;
    // Lets the same file be chosen again after it is fixed.
    file.value = '';
    const contents = await chosen.text().catch(() => null);
    const result =
      contents === null
        ? { error: 'This file could not be read. Choose it again, or paste its text.' }
        : parsePalette(contents, chosen.name);
    if ('error' in result) showStatus(result.error, true);
    else load(result);
  });

  reset.addEventListener('click', () => {
    load(DEFAULT_STATE.palette);
    choose.focus();
  });

  const scope = find<HTMLSelectElement>('#ui-palette-scope');
  const format = find<HTMLSelectElement>('#ui-palette-format');
  const note = find('#ui-palette-note');
  const copy = find<HTMLButtonElement>('#ui-palette-copy');
  const download = find<HTMLButtonElement>('#ui-palette-download');
  const copied = find('#ui-palette-copied');

  function chosenExport() {
    const palette = paletteToExport(panel.state, scope.value as Scope);
    return { ...palette, format: format.value as Format };
  }

  copy.addEventListener('click', async () => {
    const { name, swatches, format } = chosenExport();
    try {
      await navigator.clipboard.writeText(formatPalette(name, swatches, format));
      copied.textContent = `Copied ${name}.`;
    } catch {
      copied.textContent = 'Copy was blocked. Download the file instead.';
    }
  });

  download.addEventListener('click', () => {
    const { name, swatches, format } = chosenExport();
    const link = document.createElement('a');
    // Not text/plain: some browsers then add .txt to the file name.
    link.href = `data:application/octet-stream,${encodeURIComponent(formatPalette(name, swatches, format))}`;
    link.download = `${name}.${format}`;
    link.click();
  });

  function refreshExport() {
    const { format, ...palette } = chosenExport();
    const message = exportNote(palette, format);
    // Setting the same text again would make screen readers repeat it on every slider step.
    if (note.textContent !== message) note.textContent = message;
    copy.disabled = download.disabled = !palette.swatches.length;
  }
  scope.addEventListener('change', refreshExport);
  format.addEventListener('change', refreshExport);

  return () => {
    const { palette } = panel.state;
    const count = palette.swatches.length;
    find('#ui-palette-current').textContent = `${palette.name}, ${count} ${count === 1 ? 'colour' : 'colours'}`;
    reset.hidden = isBuiltIn(palette);
    refreshExport();
  };
}
