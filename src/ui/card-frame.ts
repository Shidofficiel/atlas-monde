import { el } from "../dom.ts";

export type CardFrame = {
  /** La zone annoncée aux lecteurs d'écran, à poser dans la page. */
  element: HTMLElement;
  /** Là où se rend le contenu de la fiche. */
  body: HTMLElement;
  setOpen: (open: boolean) => void;
};

/** Cadre de la fiche : fermé au départ, avec un bouton Fermer et la touche Échap. */
export function createCardFrame(options: { onClose: () => void }): CardFrame {
  const element = el("aside", undefined, {
    class: "card",
    "aria-live": "polite",
    "aria-label": "Fiche du pays",
  });
  element.hidden = true;
  const close = el("button", "Fermer", { type: "button", class: "card-close" });
  close.addEventListener("click", options.onClose);
  const body = el("div", undefined, { class: "card-body" });
  element.append(close, body);
  element.addEventListener("keydown", (event) => {
    if (event.key === "Escape") options.onClose();
  });

  return {
    element,
    body,
    setOpen: (open) => {
      element.hidden = !open;
    },
  };
}
