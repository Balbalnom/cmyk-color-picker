import { addSection, type Panel } from './panel';

const FILE_NAME = 'cmyk-print.png';

export function mountPicture(root: HTMLElement, panel: Panel) {
  const { find } = addSection(
    root,
    `
    <section aria-labelledby="ui-picture-title">
      <h2 id="ui-picture-title">Picture</h2>
      <button type="button" id="ui-save-picture">Save picture</button>
      <p class="ui-hint" id="ui-picture-status" role="status"></p>
    </section>`,
  );

  const status = find('#ui-picture-status');
  find('#ui-save-picture').addEventListener('click', async () => {
    status.textContent = 'Saving the picture…';
    try {
      const url = URL.createObjectURL(await panel.actions.savePicture());
      const link = document.createElement('a');
      link.href = url;
      link.download = FILE_NAME;
      link.click();
      // Some browsers read the file only after the click has returned.
      setTimeout(() => URL.revokeObjectURL(url), 60_000);
      status.textContent = `Downloading ${FILE_NAME}`;
    } catch (error) {
      status.textContent = (error as Error).message;
    }
  });

  return () => {};
}
