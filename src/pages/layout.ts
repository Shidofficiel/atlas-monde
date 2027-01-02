import { el } from "../dom.ts";
import type { SourcesRegistry } from "../schema/registry.ts";
import "../styles/base.css";
import "../styles/pages.css";
import "../styles/term.css";
import "../styles/tokens.css";

type Source = SourcesRegistry["sources"][number];

export function link(text: string, href: string): HTMLAnchorElement {
  const external = href.startsWith("https://");
  return el("a", text, external ? { href, rel: "noopener" } : { href });
}

export type PageId = "methodologie" | "credits";

const PAGE_LINKS: readonly { id: PageId; text: string; href: string }[] = [
  { id: "methodologie", text: "Méthodologie", href: "methodologie.html" },
  { id: "credits", text: "Crédits", href: "credits.html" },
];

/** Barre du haut des pages de texte. Liens relatifs : ils restent valides sous le `base` de Vite. */
function pageBar(current: PageId): HTMLElement {
  const nav = el("nav", undefined, { "aria-label": "Pages du site" });
  nav.append(link("Carte", "./"));
  for (const { id, text, href } of PAGE_LINKS) {
    const anchor = link(text, href);
    if (id === current) anchor.setAttribute("aria-current", "page");
    nav.append(anchor);
  }
  const bar = el("header", undefined, { class: "page-bar" });
  bar.append(el("span", "Atlas Monde", { class: "page-bar-title" }), nav);
  return bar;
}

export function shell(
  root: HTMLElement,
  current: PageId,
  title: string,
  intro: string,
): HTMLElement {
  document.title = `${title} · Atlas Monde`;
  root.replaceChildren();
  const main = el("main", undefined, { class: "page" });
  main.append(el("h1", title), el("p", intro, { class: "lead" }));
  root.append(pageBar(current), main);
  return main;
}

export function section(
  main: HTMLElement,
  id: string,
  heading: string,
  ...content: Node[]
): HTMLElement {
  const node = el("section", undefined, { id });
  node.append(el("h2", heading), ...content);
  main.append(node);
  return node;
}

/** « Sur cette page » : un lien vers chaque section, pour aller vite sur mobile. */
export function addContents(main: HTMLElement): void {
  const nav = el("nav", undefined, {
    class: "contents",
    "aria-label": "Sur cette page",
  });
  for (const node of main.querySelectorAll("section[id]")) {
    const heading = node.querySelector("h2")?.textContent ?? node.id;
    nav.append(link(heading, `#${node.id}`));
  }
  main.querySelector(".lead")?.after(nav);
}

export function para(...parts: (string | Node)[]): HTMLParagraphElement {
  const p = el("p");
  p.append(...parts);
  return p;
}

export function list(items: (string | Node)[][]): HTMLUListElement {
  const ul = el("ul");
  for (const parts of items) {
    const li = el("li");
    li.append(...parts);
    ul.append(li);
  }
  return ul;
}

export function sourceItem(s: Source, detailed: boolean): HTMLElement {
  const item = el("li", undefined, { "data-source-id": s.id });
  item.append(
    el("strong", s.name),
    ` : ${s.publisher}. Licence : `,
    s.licenseUrl ? link(s.license, s.licenseUrl) : s.license,
    ". ",
    link("Méthodologie de la source", s.methodologyUrl),
    ".",
  );
  if (detailed && s.attribution) {
    item.append(el("br"), el("small", s.attribution));
  }
  return item;
}

export function sourceList(
  registry: SourcesRegistry,
  detailed: boolean,
): HTMLUListElement {
  const ul = el("ul", undefined, { class: "sources" });
  for (const s of registry.sources) ul.append(sourceItem(s, detailed));
  return ul;
}
