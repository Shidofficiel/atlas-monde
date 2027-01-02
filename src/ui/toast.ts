import { el } from "../dom.ts";

const DEFAULT_DURATION_MS = 4000;
/** Pause entre le vidage de la zone et le nouveau texte : sans elle, un même message n'est pas réannoncé. */
const ANNOUNCE_GAP_MS = 60;
/** Délai après qu'on a quitté le message (pointeur ou focus) : le temps de reprendre sa lecture. */
const LEAVE_GRACE_MS = 2000;

export type Toast = {
  element: HTMLElement;
  /** Affiche un message, qui disparaît au bout de `durationMs` (tant qu'on le survole, il reste). */
  show: (
    content: string | readonly (string | Node)[],
    durationMs?: number,
  ) => void;
};

/**
 * Message bref en bas de l'écran, annoncé aux lecteurs d'écran.
 * La zone reste dans la page (vide entre deux messages) pour que l'annonce soit fiable.
 * Il peut porter un lien ou un terme : il reste ouvert tant que le pointeur ou le focus y est.
 */
export function createToast(defaultDurationMs = DEFAULT_DURATION_MS): Toast {
  const element = el("p", undefined, { role: "status", class: "toast" });
  let announceTimer: ReturnType<typeof setTimeout> | undefined;
  let hideTimer: ReturnType<typeof setTimeout> | undefined;

  const clear = (): void => {
    element.replaceChildren();
    element.classList.remove("visible");
  };
  const hideIn = (delayMs: number): void => {
    clearTimeout(hideTimer);
    hideTimer = setTimeout(clear, delayMs);
  };
  const hold = (): void => clearTimeout(hideTimer);
  const release = (): void => {
    // Le pointeur part mais le focus reste dedans : on ne ferme pas sous le clavier.
    if (element.contains(document.activeElement)) return;
    if (element.classList.contains("visible")) hideIn(LEAVE_GRACE_MS);
  };
  element.addEventListener("mouseenter", hold);
  element.addEventListener("focusin", hold);
  element.addEventListener("mouseleave", release);
  element.addEventListener("focusout", release);

  return {
    element,
    show(content, durationMs = defaultDurationMs) {
      clearTimeout(announceTimer);
      clearTimeout(hideTimer);
      clear();
      announceTimer = setTimeout(() => {
        element.replaceChildren(
          ...(typeof content === "string" ? [content] : content),
        );
        element.classList.add("visible");
        hideIn(durationMs);
      }, ANNOUNCE_GAP_MS);
    },
  };
}
