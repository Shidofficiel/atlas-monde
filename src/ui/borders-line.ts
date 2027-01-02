import { el } from "../dom.ts";

const SUMMARY = "Frontières : vue Natural Earth, certaines sont contestées.";
const FULL_TEXT =
  "Frontières : la carte suit la vue par défaut de Natural Earth. Certaines frontières sont contestées (Cachemire, Crimée, Sahara occidental, Taïwan, etc.) et leur tracé ne reflète aucune position officielle.";
const DETAILS_ID = "borders-details";

/** Ligne toujours visible sur les frontières ; un bouton ouvre le texte complet. */
export function createBordersLine(): HTMLElement {
  const line = el("div", undefined, { role: "note", class: "borders-line" });
  const button = el("button", "En savoir plus", {
    type: "button",
    "aria-expanded": "false",
    "aria-controls": DETAILS_ID,
  });
  const details = el("p", FULL_TEXT, { id: DETAILS_ID, class: "popover" });
  details.hidden = true;
  line.append(SUMMARY, " ", button, details);

  let open = false;
  const closeOnOutsideClick = (event: Event): void => {
    if (event.target instanceof Node && !line.contains(event.target)) {
      setOpen(false);
    }
  };
  function setOpen(next: boolean): void {
    open = next;
    details.hidden = !open;
    button.setAttribute("aria-expanded", String(open));
    const listen = open ? "addEventListener" : "removeEventListener";
    document[listen]("click", closeOnOutsideClick);
  }

  line.addEventListener("focusout", (event) => {
    const next = event.relatedTarget;
    if (open && next instanceof Node && !line.contains(next)) setOpen(false);
  });
  button.addEventListener("click", () => setOpen(!open));
  line.addEventListener("keydown", (event) => {
    if (event.key !== "Escape" || !open) return;
    setOpen(false);
    button.focus();
  });
  return line;
}
