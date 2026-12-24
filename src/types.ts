/** Channels 0–255. */
export type RGB = { r: number; g: number; b: number };

/** Channels 0–1. */
export type CMYK = { c: number; m: number; y: number; k: number };

export type Swatch = { id: string; name: string; cmyk: CMYK };

export type InkSet = { c: RGB; m: RGB; y: RGB; k: RGB; paper: RGB };

/** dotPitch is in CSS pixels; grain and misregister are 0–1. */
export type PrintSettings = { dotPitch: number; grain: number; misregister: number; spin: boolean };

export type AppState = { current: CMYK; saved: Swatch[]; settings: PrintSettings };

export type Scene = { swatches: Swatch[]; current: CMYK; settings: PrintSettings };

export type Stage = {
  setScene(scene: Scene): void;
  onPick(cb: (id: string) => void): void;
  dispose(): void;
};
