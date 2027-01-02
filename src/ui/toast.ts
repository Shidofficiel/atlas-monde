import { el } from "../dom.ts";

const DEFAULT_DURATION_MS = 4000;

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
  let timer: ReturnType<typeof setTimeout> | undefined;

  const clear = (): void => {
    element.textContent = "";
    element.classList.remove("visible");
  };

  return {
    element,
    show(message) {
      clearTimeout(timer);
      element.textContent = message;
      element.classList.add("visible");
      timer = setTimeout(clear, durationMs);
    },
  };
}
