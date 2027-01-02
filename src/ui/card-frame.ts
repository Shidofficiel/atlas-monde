import { el } from "../dom.ts";

export type CardFrame = {
  /** La fiche, à poser dans la page. */
  element: HTMLElement;
  /**
   * Zone annoncée aux lecteurs d'écran, toujours présente : la fiche elle-même
   * apparaît et se remplit d'un coup, ce que les lecteurs d'écran n'annoncent pas.
   */
  status: HTMLElement;
  announce: (message: string) => void;
  /** En-tête de la fiche, à gauche du bouton Fermer : de la place pour des commandes. */
  toolbar: HTMLElement;
  /** Là où se rend le contenu de la fiche. */
  body: HTMLElement;
  setOpen: (open: boolean) => void;
};

/** Cadre de la fiche : fermé au départ, avec un bouton Fermer et la touche Échap. */
export function createCardFrame(options: { onClose: () => void }): CardFrame {
  const element = el("aside", undefined, {
    class: "card",
    "aria-label": "Fiche du pays",
  });
  element.hidden = true;
  const status = el("p", undefined, {
    role: "status",
    "aria-live": "polite",
    class: "visually-hidden",
  });
  const close = el("button", "Fermer", { type: "button", class: "card-close" });
  close.addEventListener("click", options.onClose);
  const toolbar = el("div", undefined, { class: "card-toolbar" });
  const header = el("div", undefined, { class: "card-header" });
  header.append(toolbar, close);
  const body = el("div", undefined, { class: "card-body" });
  element.append(header, body);
  element.addEventListener("keydown", (event) => {
    if (event.key === "Escape") options.onClose();
  });

  return {
    element,
    status,
    announce: (message) => {
      status.textContent = message;
    },
    toolbar,
    body,
    setOpen: (open) => {
      element.hidden = !open;
    },
  };
}
