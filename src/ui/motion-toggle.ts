import { el } from "../dom.ts";
import {
  deviceReducesMotion,
  isMinimalMotion,
  setMinimalMotion,
} from "../motion.ts";

const LABEL = "Animations réduites";
const CHOOSE_TITLE = "Réduire les animations";
const DEVICE_TITLE =
  "Les animations sont déjà réduites : c'est le réglage de votre appareil";

/**
 * Bouton « animations réduites » : le zoom devient instantané et les flèches
 * n'avancent plus. Quand l'appareil demande déjà moins de mouvement, le bouton est
 * enfoncé et grisé : ce réglage-là, le lecteur le change sur son appareil.
 */
export function createMotionToggle(): HTMLButtonElement {
  const button = el("button", "⏸", {
    type: "button",
    class: "motion-toggle",
    "aria-label": LABEL,
  });
  const render = (): void => {
    const byDevice = deviceReducesMotion();
    button.disabled = byDevice;
    button.title = byDevice ? DEVICE_TITLE : CHOOSE_TITLE;
    button.setAttribute("aria-pressed", String(byDevice || isMinimalMotion()));
  };
  button.addEventListener("click", () => {
    setMinimalMotion(!isMinimalMotion());
    render();
  });
  render();
  return button;
}
