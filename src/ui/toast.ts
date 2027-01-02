import { el } from "../dom.ts";

const DEFAULT_DURATION_MS = 4000;
/** Pause entre le vidage de la zone et le nouveau texte : sans elle, un même message n'est pas réannoncé. */
const ANNOUNCE_GAP_MS = 60;

export type Toast = {
  element: HTMLElement;
  show: (message: string) => void;
};

/**
 * Message bref en bas de l'écran, annoncé aux lecteurs d'écran.
 * La zone reste dans la page (vide entre deux messages) pour que l'annonce soit fiable.
 */
export function createToast(durationMs = DEFAULT_DURATION_MS): Toast {
  const element = el("p", undefined, { role: "status", class: "toast" });
  let announceTimer: ReturnType<typeof setTimeout> | undefined;
  let hideTimer: ReturnType<typeof setTimeout> | undefined;

  const clear = (): void => {
    element.textContent = "";
    element.classList.remove("visible");
  };

  return {
    element,
    show(message) {
      clearTimeout(announceTimer);
      clearTimeout(hideTimer);
      clear();
      announceTimer = setTimeout(() => {
        element.textContent = message;
        element.classList.add("visible");
        hideTimer = setTimeout(clear, durationMs);
      }, ANNOUNCE_GAP_MS);
    },
  };
}
