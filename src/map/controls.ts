import { el } from "../dom.ts";
import type { MapZoom } from "./zoom.ts";

const ZOOM_STEP = 2;

/** Boutons de zoom, utilisables au clavier. */
export function createZoomControls(zoom: MapZoom): HTMLElement {
  const toolbar = el("div", undefined, { class: "map-controls" });
  const buttons: [symbol: string, label: string, action: () => void][] = [
    ["+", "Zoom avant", () => zoom.zoomBy(ZOOM_STEP)],
    ["−", "Zoom arrière", () => zoom.zoomBy(1 / ZOOM_STEP)],
    ["⟲", "Réinitialiser le zoom", zoom.reset],
  ];
  for (const [symbol, label, action] of buttons) {
    const button = el("button", symbol, {
      type: "button",
      "aria-label": label,
    });
    button.addEventListener("click", action);
    toolbar.append(button);
  }
  return toolbar;
}
