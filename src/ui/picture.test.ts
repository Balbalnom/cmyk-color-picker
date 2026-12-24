import { afterEach, expect, test, vi } from 'vitest';
import { readPicture } from './picture';

afterEach(() => vi.unstubAllGlobals());

/** Stands in for the browser's decoder: the file holds a picture of this size. */
function stubDecoder(width: number, height: number) {
  const full = { width, height, close: vi.fn() };
  vi.stubGlobal('createImageBitmap', async (_source: unknown, { resizeWidth, resizeHeight }: ImageBitmapOptions) =>
    resizeWidth ? { width: resizeWidth, height: resizeHeight } : full,
  );
  return full;
}

test('a picture of up to 4096 pixels is kept as it is', async () => {
  const full = stubDecoder(4096, 3072);
  expect((await readPicture(new Blob())).image).toBe(full);
});

test('a larger one is shrunk in proportion, says so, and frees the original', async () => {
  const full = stubDecoder(8000, 6000);
  const { image, message } = await readPicture(new Blob());
  expect(image).toEqual({ width: 4096, height: 3072 });
  expect(message).toContain('shrunk from 8000 × 6000 to 4096 × 3072');
  expect(full.close).toHaveBeenCalled();
});

test('a very thin one keeps at least one pixel', async () => {
  stubDecoder(1, 10000);
  expect((await readPicture(new Blob())).image).toEqual({ width: 1, height: 4096 });
});
