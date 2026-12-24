import './inks.css';
import { suggest } from '../color/suggest';
import { addSection, type Panel, printed } from './panel';
import { addSwatch, formatColour } from './state';

/** A strong colour gets every suggestion; greys, black and white get fewer. */
const NAMES = suggest({ c: 0, m: 1, y: 1, k: 0 }).map(({ name }) => name);

export function mountSuggestions(root: HTMLElement, panel: Panel) {
  const { find } = addSection(
    root,
    `
    <section aria-labelledby="ui-suggestions-title">
      <h2 id="ui-suggestions-title">Suggestions</h2>
      <label class="ui-row"><input type="checkbox" id="ui-show-suggestions" /> Show in the cube</label>
      <ul class="ui-suggestions">
        ${NAMES.map(
          (name) => `
            <li class="ui-row">
              <button type="button" data-load><span class="ui-chip"></span>${name}</button>
              <button type="button" data-save aria-label="Save ${name} as a swatch">Save</button>
            </li>`,
        ).join('')}
      </ul>
      <p class="ui-hint" id="ui-suggestion-status" role="status"></p>
    </section>`,
  );

  const show = find('#ui-show-suggestions');
  show.addEventListener('change', () => panel.onChange({ ...panel.state, showSuggestions: show.checked }));

  const list = find('ul');
  const status = find('#ui-suggestion-status');
  let suggestions = suggest(panel.state.current);
  // Every row stays in place and is hidden when unused, so a refresh never drops the focused button.
  const rows = NAMES.map((name, i) => {
    const item = list.children[i] as HTMLElement;
    const colour = () => suggestions.find((suggestion) => suggestion.name === name)?.cmyk;
    item.querySelector('[data-load]')!.addEventListener('click', () =>
      panel.onChange({ ...panel.state, current: colour()! }),
    );
    item.querySelector('[data-save]')!.addEventListener('click', () => {
      const cmyk = colour()!;
      const { saved } = addSwatch({ ...panel.state, current: cmyk });
      panel.onChange({ ...panel.state, saved });
      status.textContent = `Saved ${name} as swatch ${formatColour(cmyk).hex}`;
    });
    return { item, colour, chip: item.querySelector<HTMLElement>('.ui-chip')! };
  });

  return () => {
    show.checked = panel.state.showSuggestions;
    suggestions = suggest(panel.state.current);
    const focused = rows.find(({ item }) => item.contains(document.activeElement));
    for (const { item, colour, chip } of rows) {
      const cmyk = colour();
      item.hidden = !cmyk;
      if (cmyk) chip.style.backgroundColor = printed(cmyk, panel.state);
    }
    // Loading "Lighter" again and again ends at white, which has no "Lighter".
    if (focused?.item.hidden) list.querySelector<HTMLElement>('li:not([hidden]) button')!.focus();
  };
}
