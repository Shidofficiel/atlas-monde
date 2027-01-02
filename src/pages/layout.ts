import type { SourcesRegistry } from "../schema/registry.ts";
import "../style.css";

type Source = SourcesRegistry["sources"][number];

export function el<K extends keyof HTMLElementTagNameMap>(
  tag: K,
  text?: string,
  attrs: Record<string, string> = {},
): HTMLElementTagNameMap[K] {
  const node = document.createElement(tag);
  if (text !== undefined) node.textContent = text;
  for (const [k, v] of Object.entries(attrs)) node.setAttribute(k, v);
  return node;
}

export function link(text: string, href: string): HTMLAnchorElement {
  const external = href.startsWith("https://");
  return el("a", text, external ? { href, rel: "noopener" } : { href });
}

/** Liens relatifs : ils restent valides sous le `base` de Vite (GitHub Pages). */
export function nav(): HTMLElement {
  const node = el("nav", undefined, { "aria-label": "Pages du site" });
  node.append(
    link("Carte", "./"),
    " · ",
    link("Méthodologie", "methodologie.html"),
    " · ",
    link("Crédits", "credits.html"),
  );
  return node;
}

export function shell(root: HTMLElement, title: string): HTMLElement {
  document.title = `${title} · Atlas Monde`;
  root.replaceChildren();
  const main = el("main", undefined, { class: "page" });
  main.append(nav(), el("h1", title));
  root.append(main);
  return main;
}

export function section(
  main: HTMLElement,
  heading: string,
  ...content: Node[]
): HTMLElement {
  const node = el("section");
  node.append(el("h2", heading), ...content);
  main.append(node);
  return node;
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
