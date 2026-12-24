import { addSection, type Panel } from './panel';

const FILE_NAME = 'cmyk-print.png';
/** The longest side that is kept, in pixels: more than any stage shows. */
const MAX_SIDE = 4096;

/** Decodes a file, the right way up, and says what the user should know about it. Rejects what is not a picture. */
export async function readPicture(file: Blob) {
  const full = await createImageBitmap(file, { imageOrientation: 'from-image', premultiplyAlpha: 'premultiply' });
  const { width, height } = full;
  const scale = MAX_SIDE / Math.max(width, height);
  if (scale >= 1) return { image: full, message: 'Click the picture to pick a colour.' };
  const image = await createImageBitmap(full, {
    resizeWidth: Math.max(1, Math.round(width * scale)),
    resizeHeight: Math.max(1, Math.round(height * scale)),
    resizeQuality: 'high',
    premultiplyAlpha: 'premultiply',
  });
  full.close();
  return {
    image,
    message: `The picture was very large, so it was shrunk from ${width} × ${height} to ${image.width} × ${image.height} pixels.`,
  };
}

export function mountPicture(root: HTMLElement, panel: Panel) {
  const { find } = addSection(
    root,
    `
    <section aria-labelledby="ui-picture-title">
      <h2 id="ui-picture-title">Picture</h2>
      <div class="ui-row">
        <button type="button" id="ui-open-picture" aria-describedby="ui-picture-hint">Open picture…</button>
        <button type="button" id="ui-close-picture" hidden>Close picture</button>
        <input type="file" id="ui-picture-file" accept="image/*" hidden />
      </div>
      <p id="ui-picture-hint">Or drop one on the print, or paste it. It stays in this browser.</p>
      <button type="button" id="ui-save-picture">Save picture</button>
      <p class="ui-hint" id="ui-picture-status" role="status"></p>
    </section>`,
  );

  const status = find('#ui-picture-status');
  const choose = find('#ui-open-picture');
  const close = find('#ui-close-picture');
  const file = find('#ui-picture-file');

  /** Goes up with every open and close, so that a slow file cannot replace a later choice. */
  let latest = 0;
  async function open(chosen: File) {
    const request = ++latest;
    status.textContent = 'Opening the picture…';
    const result = await readPicture(chosen).catch(() => null);
    if (request !== latest) {
      result?.image.close();
      return;
    }
    if (!result) {
      status.textContent = 'This file cannot be opened as a picture. Try a PNG or JPEG file.';
      return;
    }
    panel.actions.openImage(result.image);
    close.hidden = false;
    status.textContent = result.message;
  }

  choose.addEventListener('click', () => file.click());
  file.addEventListener('change', () => {
    open(file.files![0]);
    // Lets the same file be chosen again.
    file.value = '';
  });

  close.addEventListener('click', () => {
    latest++;
    panel.actions.closeImage();
    status.textContent = '';
    choose.focus();
    close.hidden = true;
  });

  // On the whole page, because a file dropped anywhere else would make the browser leave it.
  for (const type of ['dragover', 'drop'] as const) {
    addEventListener(type, (e) => {
      const { types, files } = e.dataTransfer!;
      if (!types.includes('Files')) return;
      e.preventDefault();
      const onStage = (e.target as Element).id === 'stage';
      e.dataTransfer!.dropEffect = onStage ? 'copy' : 'none';
      if (type === 'drop' && onStage) open(files[0]);
    });
  }

  addEventListener('paste', (e) => {
    const { files, types } = e.clipboardData!;
    // Copied table cells and the like come as text with a picture of it. A field gets the text.
    const inField = (e.target as Element).matches('textarea, [type=text], [type=number]');
    if (!files.length || (inField && types.includes('text/plain'))) return;
    e.preventDefault();
    open(files[0]);
  });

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
