import { el } from "../dom.ts";
import { entryOf, type TermId } from "../text/glossary.ts";

export type TermOptions = {
  /** Remplace le mot du lexique, par exemple « En savoir plus ». */
  label?: string;
  /** De quel côté du mot la bulle s'ouvre. */
  placement?: "above" | "below";
};

const VIEWPORT_MARGIN = 8;
let bubbleCount = 0;

type BubbleContent = {
  /** Le texte du bouton. */
  label: string;
  definition: string;
  /** Lien « En savoir plus » (https) à la fin de la bulle. */
  moreUrl?: string;
  /** `inline` : la bulle s'ouvre dans le texte (elle le pousse) au lieu de flotter. */
  placement?: NonNullable<TermOptions["placement"]> | "inline";
  /** Classe du bouton, pour le style. */
  buttonClass: string;
  /** Le survol ouvre la bulle. Faux pour une bulle dans le texte : elle ferait sauter la page. */
  openOnHover: boolean;
  /** Nom accessible du bouton, quand son texte seul ne suffit pas (« ? »). */
  ariaLabel?: string;
};

/**
 * Un mot difficile, cliquable, qui ouvre sa définition dans une bulle.
 * - Souris : la bulle apparaît au survol ; un clic l'épingle.
 * - Clavier : elle apparaît au focus ; Entrée l'épingle, Échap la ferme.
 * - Toucher : un appui l'ouvre, un appui ailleurs la ferme.
 * La définition est reliée au bouton par `aria-describedby`, même bulle fermée : les lecteurs
 * d'écran la lisent avec le bouton, donc la bulle n'est pas aussi une zone `status` (double annonce).
 */
export function createTerm(id: TermId, options: TermOptions = {}): HTMLElement {
  const { label, definition, moreUrl } = entryOf(id);
  return createBubble({
    label: options.label ?? label,
    definition,
    ...(moreUrl === undefined ? {} : { moreUrl }),
    ...(options.placement === undefined
      ? {}
      : { placement: options.placement }),
    buttonClass: "term-button",
    openOnHover: true,
  });
}

/**
 * Une petite pastille « ? » qui ouvre un texte à la demande, dans le texte (même bulle qu'un terme :
 * clavier, toucher, Échap ; pas d'ouverture au survol). Pour une note propre à la fiche, qui ne peut pas être dans le lexique.
 */
export function createInfoButton(ariaLabel: string, text: string): HTMLElement {
  return createBubble({
    label: "?",
    definition: text,
    ariaLabel,
    placement: "inline",
    buttonClass: "info-button",
    openOnHover: false,
  });
}

function createBubble(content: BubbleContent): HTMLElement {
  const { label, definition, moreUrl, ariaLabel, buttonClass } = content;
  const bubbleId = `term-bubble-${++bubbleCount}`;

  const button = el("button", label, {
    type: "button",
    class: buttonClass,
    "aria-expanded": "false",
    "aria-describedby": bubbleId,
    ...(ariaLabel === undefined ? {} : { "aria-label": ariaLabel }),
  });
  const bubble = el("span", definition, {
    id: bubbleId,
    class: `term-bubble term-bubble-${content.placement ?? "below"}`,
  });
  bubble.hidden = true;
  if (moreUrl) {
    bubble.append(
      " ",
      el("a", "En savoir plus", {
        href: moreUrl,
        target: "_blank",
        rel: "noopener noreferrer",
      }),
    );
  }
  const term = el("span", undefined, { class: "term" });
  term.append(button, bubble);

  let open = false;
  let pinned = false;
  let returningFocus = false;

  const closeOnOutsideClick = (event: Event): void => {
    if (event.target instanceof Node && !term.contains(event.target)) hide();
  };
  // En capture, pour passer avant la fiche, qui se ferme aussi sur Échap.
  const closeOnEscape = (event: KeyboardEvent): void => {
    if (event.key !== "Escape") return;
    event.stopPropagation();
    const { activeElement } = document;
    const focusIsElsewhere =
      activeElement !== document.body && !term.contains(activeElement);
    hide();
    if (focusIsElsewhere) return;
    // Rendre le focus au bouton ne doit pas rouvrir la bulle.
    returningFocus = true;
    button.focus();
    returningFocus = false;
  };
  function show(): void {
    if (open) return;
    open = true;
    bubble.hidden = false;
    button.setAttribute("aria-expanded", "true");
    keepInViewport(bubble);
    document.addEventListener("click", closeOnOutsideClick);
    document.addEventListener("keydown", closeOnEscape, true);
  }
  function hide(): void {
    open = false;
    pinned = false;
    bubble.hidden = true;
    button.setAttribute("aria-expanded", "false");
    document.removeEventListener("click", closeOnOutsideClick);
    document.removeEventListener("keydown", closeOnEscape, true);
  }

  button.addEventListener("click", () => {
    if (open && pinned) {
      hide();
      return;
    }
    show();
    pinned = true;
  });
  if (content.openOnHover) {
    term.addEventListener("mouseenter", show);
    term.addEventListener("mouseleave", () => {
      if (!pinned) hide();
    });
  }
  term.addEventListener("focusin", () => {
    if (!returningFocus) show();
  });
  term.addEventListener("focusout", (event) => {
    const next = event.relatedTarget;
    if (!(next instanceof Node && term.contains(next))) hide();
  });
  return term;
}

/** Décale la bulle si elle dépasse de la fenêtre (mot près d'un bord de l'écran). */
function keepInViewport(bubble: HTMLElement): void {
  bubble.style.translate = "";
  const { left, right } = bubble.getBoundingClientRect();
  const overflowRight = right - (window.innerWidth - VIEWPORT_MARGIN);
  const overflowLeft = VIEWPORT_MARGIN - left;
  if (overflowRight > 0) bubble.style.translate = `${-overflowRight}px 0`;
  else if (overflowLeft > 0) bubble.style.translate = `${overflowLeft}px 0`;
}
