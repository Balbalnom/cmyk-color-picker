// Stub: draws nothing until the render module is built.
import type { Stage } from '../types';

export function createStage(canvas: HTMLCanvasElement): Stage {
  return {
    setScene() {},
    onPick() {},
    dispose() {},
  };
}
