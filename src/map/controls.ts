import { el } from "../dom.ts";
import type { MapZoom } from "./zoom.ts";

const ZOOM_STEP = 2;

/** Boutons de zoom, utilisables au clavier, suivis des boutons `extra` (réglages de l'utilisateur). */
export function createZoomControls(
  zoom: MapZoom,
  extra: readonly HTMLElement[] = [],
): HTMLElement {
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
  toolbar.append(...extra);
  return toolbar;
}
