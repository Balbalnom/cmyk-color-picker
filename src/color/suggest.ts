import { cmykToRgb, rgbToCmyk, rgbToHex } from '.';
import type { CMYK, RGB } from '../types';

/** l and c are about 0–1; h is in degrees, 0–360. */
type OKLCH = { l: number; c: number; h: number };

export type Suggestion = { name: string; cmyk: CMYK };

/** Share of the way to white or black. A fixed step would leave black looking black. */
const LIGHTNESS_STEP = 0.25;
/** Below this chroma a colour looks grey and its hue means nothing. */
const GREY_CHROMA = 0.002;

const TURNS = [
  ['Opposite', 180],
  ['Neighbour −30°', -30],
  ['Neighbour +30°', 30],
  ['Third −120°', -120],
  ['Third +120°', 120],
] as const;

// OKLab matrices from https://bottosson.github.io/posts/oklab/.
export function rgbToOklch(rgb: RGB): OKLCH {
  const [r, g, b] = [rgb.r, rgb.g, rgb.b].map((v) => {
    const s = v / 255;
    return s <= 0.04045 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
  });
  const l = Math.cbrt(0.4122214708 * r + 0.5363325363 * g + 0.0514459929 * b);
  const m = Math.cbrt(0.2119034982 * r + 0.6806995451 * g + 0.1073969566 * b);
  const s = Math.cbrt(0.0883024619 * r + 0.2817188376 * g + 0.6299787005 * b);
  const labA = 1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s;
  const labB = 0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s;
  return {
    l: 0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s,
    c: Math.hypot(labA, labB),
    h: ((Math.atan2(labB, labA) * 180) / Math.PI + 360) % 360,
  };
}

/** Linear channels, outside 0–1 when the screen cannot show the colour. */
function oklchToLinear({ l: lightness, c, h }: OKLCH): number[] {
  const a = c * Math.cos((h * Math.PI) / 180);
  const b = c * Math.sin((h * Math.PI) / 180);
  const l = (lightness + 0.3963377774 * a + 0.2158037573 * b) ** 3;
  const m = (lightness - 0.1055613458 * a - 0.0638541728 * b) ** 3;
  const s = (lightness - 0.0894841775 * a - 1.291485548 * b) ** 3;
  return [
    4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s,
    -1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s,
    -0.0041960863 * l - 0.7034186147 * m + 1.707614701 * s,
  ];
}

/** Lowers chroma until the colour fits, because clipping channels would shift the hue. */
function oklchToCmyk({ l, c, h }: OKLCH): CMYK {
  let fits = 0;
  let tooStrong = c;
  for (let i = 0; i < 20; i++) {
    const middle = (fits + tooStrong) / 2;
    if (oklchToLinear({ l, c: middle, h }).every((v) => v >= 0 && v <= 1)) fits = middle;
    else tooStrong = middle;
  }
  const [r, g, b] = oklchToLinear({ l, c: fits, h }).map((v) => {
    // Black and white can still miss the range by a rounding error.
    const linear = Math.min(1, Math.max(0, v));
    return 255 * (linear <= 0.0031308 ? linear * 12.92 : 1.055 * linear ** (1 / 2.4) - 0.055);
  });
  return rgbToCmyk({ r, g, b });
}

/** Leaves out colours that match the input once rounded to 8 bits. */
export function suggest(cmyk: CMYK): Suggestion[] {
  const rgb = cmykToRgb(cmyk);
  const { l, c, h } = rgbToOklch(rgb);
  const suggestions = [
    { name: 'Lighter', cmyk: oklchToCmyk({ l: l + (1 - l) * LIGHTNESS_STEP, c, h }) },
    { name: 'Darker', cmyk: oklchToCmyk({ l: l * (1 - LIGHTNESS_STEP), c, h }) },
  ];
  if (c > GREY_CHROMA) {
    suggestions.push(...TURNS.map(([name, turn]) => ({ name, cmyk: oklchToCmyk({ l, c, h: h + turn }) })));
  }
  return suggestions.filter((s) => rgbToHex(cmykToRgb(s.cmyk)) !== rgbToHex(rgb));
}
