import { PAINT_SETS, paintPalette } from '../paints';
import type { AppState, CMYK, Finish, Swatch } from '../types';
import { FINISH_LABELS, paintChip } from './finish';
import './paints.css';
import { addSection, type Panel, printed } from './panel';

const PALETTES = PAINT_SETS.map(paintPalette);

/** Compares ids, like isBuiltIn: an imported palette can have the name of a set. -1 when it is not a set. */
export const findSet = ({ swatches }: AppState['palette']) =>
  PALETTES.findIndex((set) => set.swatches[0].id === swatches[0]?.id);

/** The swatch with the current color and finish. A palette can have the same color in two finishes. */
export function findChosen({ palette, current, finish }: AppState): number {
  const same = (cmyk: CMYK) => (['c', 'm', 'y', 'k'] as const).every((ink) => cmyk[ink] === current[ink]);
  return palette.swatches.findIndex((swatch) => (swatch.finish ?? 'matt') === finish && same(swatch.cmyk));
}

/** Where a key moves the focus in the chart. Undefined for other keys; past the edge it stays at `index`. */
export function nextChip(key: string, index: number, count: number, columns: number): number | undefined {
  const next = {
    ArrowLeft: index - 1,
    ArrowRight: index + 1,
    ArrowUp: index - columns,
    ArrowDown: index + columns,
    Home: 0,
    End: count - 1,
  }[key];
  return next === undefined || (next >= 0 && next < count) ? next : index;
}

const describe = ({ name, finish = 'matt' }: Swatch) => `${name}, ${FINISH_LABELS[finish].toLowerCase()}`;

export function mountPaints(root: HTMLElement, panel: Panel) {
  const { find } = addSection(
    root,
    `
    <section aria-labelledby="ui-paints-title">
      <h2 id="ui-paints-title">Paints</h2>
      <div class="ui-finish" role="radiogroup" aria-label="Finish of the current color">
        <span id="ui-finish-chip"></span>
        <div>
          ${Object.entries(FINISH_LABELS)
            .map(
              ([finish, label]) =>
                `<label class="ui-row"><input type="radio" name="ui-finish" value="${finish}" /> ${label}</label>`,
            )
            .join('')}
        </div>
      </div>
      <div class="ui-row">
        <label for="ui-paint-set">Paint set</label>
        <select id="ui-paint-set">
          <option value="-1" disabled></option>
          ${PALETTES.map(({ name }, i) => `<option value="${i}">${name}</option>`).join('')}
        </select>
      </div>
      <p class="ui-hint" id="ui-paint-name"></p>
      <div class="ui-chart" role="listbox" aria-label="Paint chart"></div>
    </section>`,
  );

  const finishes = find('.ui-finish');
  finishes.addEventListener('change', ({ target }) =>
    panel.onChange({ ...panel.state, finish: (target as HTMLInputElement).value as Finish }),
  );

  const set = find<HTMLSelectElement>('#ui-paint-set');
  set.addEventListener('change', () => panel.onChange({ ...panel.state, palette: PALETTES[Number(set.value)] }));

  const name = find('#ui-paint-name');
  const chart = find('.ui-chart');
  let chips: HTMLButtonElement[] = [];
  let shown = '';
  let chosen = -1;
  /** The one chip that Tab stops at. */
  let stop = 0;

  function moveStop(index: number) {
    chips[stop]?.setAttribute('tabindex', '-1');
    stop = index;
    chips[stop]?.setAttribute('tabindex', '0');
  }

  function showName() {
    const focused = chips.findIndex((chip) => chip === document.activeElement);
    const swatch = panel.state.palette.swatches[focused === -1 ? chosen : focused];
    name.textContent = swatch ? describe(swatch) : 'Choose a chip to load its color and finish.';
  }

  chart.addEventListener('focusin', ({ target }) => {
    moveStop(chips.indexOf(target as HTMLButtonElement));
    showName();
  });
  chart.addEventListener('focusout', showName);
  chart.addEventListener('keydown', (event) => {
    if (event.altKey || event.ctrlKey || event.metaKey) return;
    const columns = getComputedStyle(chart).gridTemplateColumns.split(' ').length;
    const next = nextChip(event.key, stop, chips.length, columns);
    if (next === undefined) return;
    event.preventDefault();
    chips[next].focus();
  });

  function createChip(swatch: Swatch) {
    const { id, cmyk, finish = 'matt' } = swatch;
    const chip = document.createElement('button');
    chip.type = 'button';
    chip.role = 'option';
    chip.tabIndex = -1;
    chip.title = chip.ariaLabel = describe(swatch);
    const color = document.createElement('span');
    paintChip(color, printed(cmyk, panel.state), finish);
    // Only paints have a code, and so a second line.
    chip.append(color, id.startsWith('paint-') ? id.slice('paint-'.length) : '');
    chip.addEventListener('click', () => panel.onChange({ ...panel.state, current: cmyk, finish }));
    return chip;
  }

  return () => {
    const { palette, current, finish, settings } = panel.state;
    paintChip(find('#ui-finish-chip'), printed(current, panel.state), finish);
    find(`[value=${finish}]`).checked = true;

    // The palette is a new object after every change, so its contents tell whether the chart is still right.
    const contents = JSON.stringify([palette, settings.preset]);
    if (contents !== shown) {
      shown = contents;
      const index = findSet(palette);
      set.options[0].textContent = index === -1 ? `None (${palette.name})` : 'None';
      set.value = String(index);
      const focused = chart.contains(document.activeElement);
      chips = palette.swatches.map(createChip);
      chart.replaceChildren(...chips);
      chosen = -1;
      moveStop(0);
      // Another tab can change the palette while a chip has the focus here.
      if (focused) chips[0]?.focus({ preventScroll: true });
    }

    const next = findChosen(panel.state);
    if (next !== chosen) {
      chips[chosen]?.setAttribute('aria-selected', 'false');
      chosen = next;
      chips[chosen]?.setAttribute('aria-selected', 'true');
      if (chosen !== -1) moveStop(chosen);
    }
    showName();
  };
}
