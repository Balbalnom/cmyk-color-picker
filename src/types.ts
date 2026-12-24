/** Channels 0–255. */
export type RGB = { r: number; g: number; b: number };

/** Channels 0–1. */
export type CMYK = { c: number; m: number; y: number; k: number };

export type Finish = 'gloss' | 'matt' | 'metallic';

/** No finish means matt. */
export type Swatch = { id: string; name: string; cmyk: CMYK; finish?: Finish };

export type InkSet = { c: RGB; m: RGB; y: RGB; k: RGB; paper: RGB };

/** dotPitch is in CSS pixels; grain and misregister are 0–1. */
export type PrintSettings = {
  dotPitch: number;
  grain: number;
  misregister: number;
  spin: boolean;
  /** Which inks are printed. */
  layers: { c: boolean; m: boolean; y: boolean; k: boolean };
  /** Id of an ink and paper preset. An unknown id means the standard one. */
  preset: string;
};

export type AppState = {
  current: CMYK;
  /** The finish of the current color. */
  finish: Finish;
  saved: Swatch[];
  settings: PrintSettings;
  /** The built-in or imported palette, shown together with the saved swatches. */
  palette: { name: string; swatches: Swatch[] };
  showSuggestions: boolean;
};

export type Scene = {
  swatches: Swatch[];
  current: CMYK;
  settings: PrintSettings;
  inks: InkSet;
  suggestions: CMYK[];
};

export type Stage = {
  setScene(scene: Scene): void;
  onPick(cb: (cmyk: CMYK) => void): void;
  toPng(): Promise<Blob>;
  dispose(): void;
};
