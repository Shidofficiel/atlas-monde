import { el } from "../dom.ts";

const PAGES: readonly [label: string, href: string][] = [
  ["Méthodologie", "methodologie.html"],
  ["Crédits", "credits.html"],
];

/** Barre flottante : titre à gauche, recherche au centre, liens vers les autres pages à droite. */
export function createTopbar(search: HTMLElement): HTMLElement {
  const nav = el("nav", undefined, { "aria-label": "Pages du site" });
  for (const [label, href] of PAGES) nav.append(el("a", label, { href }));
  const bar = el("header", undefined, { class: "topbar" });
  bar.append(el("h1", "Atlas Monde"), search, nav);
  return bar;
}
