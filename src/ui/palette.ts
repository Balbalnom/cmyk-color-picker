import './palette.css';
import type { Panel } from './panel';

/** Empty for now. The section goes in with addSection; the returned function refreshes it from panel.state. */
export function mountPalette(_root: HTMLElement, _panel: Panel) {
  return () => {};
}
