import type { Swatch } from '../types';
import { FINISH_LABELS, paintChip } from './finish';
import { addSection, type Panel, printed } from './panel';
import { addSwatch, deleteSwatch, renameSwatch } from './state';

export function mountSaved(root: HTMLElement, panel: Panel) {
  const { find } = addSection(
    root,
    `
    <section aria-labelledby="ui-saved-title">
      <h2 id="ui-saved-title">Saved swatches</h2>
      <button type="button" id="ui-save">Save swatch</button>
      <ul id="ui-saved"></ul>
    </section>`,
  );

  const save = find('#ui-save');
  save.addEventListener('click', () => panel.onChange(addSwatch(panel.state)));

  const list = find('#ui-saved');
  const rows = new Map<string, ReturnType<typeof createRow>>();
  function createRow({ id, cmyk, finish = 'matt' }: Swatch) {
    const item = document.createElement('li');
    item.className = 'ui-row';
    item.innerHTML = `
      <button type="button" class="ui-chip"></button>
      <input type="text" aria-label="Swatch name" autocomplete="off" />
      <button type="button">Delete</button>`;
    const [load, name, remove] = item.children as unknown as [HTMLButtonElement, HTMLInputElement, HTMLButtonElement];
    load.addEventListener('click', () => panel.onChange({ ...panel.state, current: cmyk, finish }));
    name.addEventListener('input', () => panel.onChange(renameSwatch(panel.state, id, name.value)));
    remove.addEventListener('click', () => {
      panel.onChange(deleteSwatch(panel.state, id));
      save.focus();
    });
    list.append(item);
    return { item, load, name, remove };
  }

  return () => {
    for (const [id, { item }] of rows) {
      if (panel.state.saved.some((swatch) => swatch.id === id)) continue;
      item.remove();
      rows.delete(id);
    }
    for (const swatch of panel.state.saved) {
      const row = rows.get(swatch.id) ?? createRow(swatch);
      rows.set(swatch.id, row);
      // A field keeps the focus while the user is in another tab, and the name may be changed there.
      if (row.name !== document.activeElement || !document.hasFocus()) row.name.value = swatch.name;
      const { finish = 'matt' } = swatch;
      paintChip(row.load, printed(swatch.cmyk, panel.state), finish);
      row.load.ariaLabel = `Load ${swatch.name}, ${FINISH_LABELS[finish].toLowerCase()}`;
      row.remove.ariaLabel = `Delete ${swatch.name}`;
    }
  };
}
