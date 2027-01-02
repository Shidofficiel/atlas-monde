import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";
import config from "../../data/crosscheck.config.json" with { type: "json" };
import registry from "../../data/sources.json" with { type: "json" };
import { sourcesRegistry } from "../schema/registry.ts";
import { entryOf, TERM_IDS } from "../text/glossary.ts";
import { renderCredits } from "./credits.ts";
import { renderMethodologie } from "./methodologie.ts";

const MAX_SENTENCE_WORDS = 30;

/** Le texte d'un bloc sans les bulles des termes (cachées) ni ses sous-listes. */
function ownText(block: Element): string {
  const copy = block.cloneNode(true) as Element;
  for (const part of copy.querySelectorAll(".term-bubble, ul")) part.remove();
  return copy.textContent ?? "";
}

function mount(render: (root: HTMLElement) => void): HTMLElement {
  document.body.innerHTML = '<div id="app"></div>';
  const root = document.querySelector<HTMLElement>("#app");
  if (!root) throw new Error("#app manquant");
  render(root);
  return root;
}

describe("page des crédits", () => {
  const root = mount((r) => renderCredits(r, sourcesRegistry.parse(registry)));

  it("liste chaque source du registre avec son éditeur et sa licence", () => {
    for (const s of registry.sources) {
      const item = root.querySelector(`[data-source-id="${s.id}"]`);
      expect(item, s.id).not.toBeNull();
      expect(item?.textContent).toContain(s.name);
      expect(item?.textContent).toContain(s.publisher);
      expect(item?.textContent).toContain(s.license);
      expect(
        item?.querySelector(`a[href="${s.methodologyUrl}"]`),
      ).not.toBeNull();
    }
    expect(root.querySelectorAll("[data-source-id]")).toHaveLength(
      registry.sources.length,
    );
  });

  it("reprend l'attribution exigée par la licence et le lien de licence", () => {
    for (const s of registry.sources) {
      const item = root.querySelector(`[data-source-id="${s.id}"]`);
      if ("attribution" in s)
        expect(item?.textContent).toContain(s.attribution);
      if ("licenseUrl" in s) {
        expect(item?.querySelector(`a[href="${s.licenseUrl}"]`)).not.toBeNull();
      }
    }
  });

  it("indique les licences du code (MIT) et des données (CC BY-SA 4.0)", () => {
    const text = root.textContent ?? "";
    expect(text).toContain("MIT");
    expect(text).toContain("CC BY-SA 4.0");
    expect(text).toContain("Natural Earth");
  });

  it("n'utilise que des liens https et renvoie vers la carte et la méthodologie", () => {
    for (const a of root.querySelectorAll<HTMLAnchorElement>("a")) {
      const href = a.getAttribute("href") ?? "";
      expect(href.startsWith("https://") || !href.includes(":"), href).toBe(
        true,
      );
    }
    expect(root.querySelector('a[href="./"]')).not.toBeNull();
    expect(root.querySelector('a[href="methodologie.html"]')).not.toBeNull();
  });
});

describe("page méthodologie", () => {
  const root = mount((r) =>
    renderMethodologie(r, sourcesRegistry.parse(registry)),
  );
  const text = root.textContent ?? "";

  it("liste chaque source du registre", () => {
    for (const s of registry.sources) {
      expect(
        root.querySelector(`[data-source-id="${s.id}"]`),
        s.id,
      ).not.toBeNull();
      expect(text).toContain(s.publisher);
    }
  });

  it("décrit les règles de fact-check avec les seuils réels", () => {
    for (const word of [
      "provenance",
      "fraîcheur",
      "recoupement",
      "élevée",
      "moyenne",
      "faible",
      "divergent",
    ]) {
      expect(text, word).toContain(word);
    }
    for (const i of Object.values(config.indicators)) {
      expect(text).toContain(`${i.tolerancePct} %`);
    }
  });

  it("dit honnêtement les limites du fact-check", () => {
    expect(text).toContain("compilations indépendantes");
    expect(text).toContain("pas des origines indépendantes");
    expect(text).toContain("pas la vérité absolue");
  });

  it("avertit sur les frontières contestées et les exclusions Comtrade", () => {
    expect(text).toContain("Natural Earth");
    expect(text).toContain("contestées");
    expect(text).toContain("Other Asia, nes");
    expect(text).toContain("Taïwan");
  });

  it("signale l'écart possible entre la série OWID et le codage V-Dem", () => {
    expect(text).toContain("V-Dem");
    expect(text).toContain("Our World in Data");
    expect(text).toContain("autocratie fermée");
    expect(text).toContain("autocratie électorale");
  });

  it("donne les licences du code et des données et renvoie vers la carte", () => {
    expect(text).toContain("MIT");
    expect(text).toContain("CC BY-SA 4.0");
    expect(root.querySelector('a[href="./"]')).not.toBeNull();
    expect(root.querySelector('a[href="credits.html"]')).not.toBeNull();
  });
});

describe("Lexique de la page méthodologie", () => {
  const root = mount((r) =>
    renderMethodologie(r, sourcesRegistry.parse(registry)),
  );
  const lexicon = root.querySelector("#lexique");

  it("montre chaque terme du glossaire avec sa définition, dans l'ordre", () => {
    expect(lexicon).not.toBeNull();
    const entries = [...(lexicon?.querySelectorAll("dt") ?? [])];
    expect(entries.map((dt) => dt.textContent)).toEqual(
      TERM_IDS.map((id) => entryOf(id).label),
    );
    for (const id of TERM_IDS) {
      const dd = lexicon?.querySelector(`#lexique-${id} + dd`);
      expect(dd?.textContent, id).toContain(entryOf(id).definition);
    }
  });

  it("donne un lien https d'explication quand le glossaire en a un", () => {
    for (const id of TERM_IDS) {
      const { moreUrl } = entryOf(id);
      if (!moreUrl) continue;
      const dd = lexicon?.querySelector(`#lexique-${id} + dd`);
      expect(dd?.querySelector(`a[href="${moreUrl}"]`), id).not.toBeNull();
    }
  });

  it("a un titre et des ancres propres à chaque terme", () => {
    expect(lexicon?.querySelector("h2")?.textContent).toBe("Lexique");
    const ids = [...(lexicon?.querySelectorAll("dt") ?? [])].map((dt) => dt.id);
    expect(new Set(ids).size).toBe(TERM_IDS.length);
  });
});

describe("textes à jour de la page méthodologie", () => {
  const root = mount((r) =>
    renderMethodologie(r, sourcesRegistry.parse(registry)),
  );
  const text = root.textContent ?? "";

  it("décrit la fiche courte, ses détails repliés et le gabarit de la spécialité", () => {
    expect(text).not.toContain("phrase de spécialité");
    expect(text).toContain("Voir les détails et les sources");
    expect(text).toContain("Ses trois premiers produits vendus");
  });

  it("explique le résumé des échanges et dit « produits » plutôt que « biens »", () => {
    const section = root.querySelector("#fleches")?.textContent ?? "";
    expect(section).toContain("Le résumé en haut de la fiche");
    expect(section).toContain("pas les services");
    expect(text).not.toMatch(
      /ventes de biens|achats de biens|commerce de biens/,
    );
  });

  it("dit ce que montrent les flèches du commerce, et ce qu'elles ne montrent pas", () => {
    const section = root.querySelector("#fleches")?.textContent ?? "";
    expect(section).toContain("5 premiers");
    expect(section).toContain("déclar");
    expect(section).toContain("Hors carte");
    expect(section).toContain("Other Asia, nes");
    expect(section).toContain("Taïwan");
    expect(section).toContain("pas ce que le partenaire déclare");
  });

  it("explique ce qui se passe quand un chiffre manque ou que les sources se contredisent trop", () => {
    const section = root.querySelector("#manques")?.textContent ?? "";
    expect(section).toContain("Donnée récente indisponible");
    expect(section).toContain("Dernière année connue");
    expect(section).toContain("50 %");
    expect(section).toContain("Monaco");
  });

  it("explique la correction éditoriale du Premier ministre saoudien", () => {
    const politics = root.querySelector("#politique")?.textContent ?? "";
    expect(politics).toContain("Arabie saoudite");
    expect(politics).toContain("Premier ministre");
    expect(politics).toContain("Agence de presse saoudienne");
  });

  it("garde des phrases courtes, hors listes de noms de sources", () => {
    const tooLong: string[] = [];
    for (const p of root.querySelectorAll("p, li")) {
      if (p.closest(".sources, #lexique")) continue;
      for (const sentence of ownText(p).split(/(?<=[.!?])\s+/)) {
        if (sentence.split(/\s+/).length > MAX_SENTENCE_WORDS) {
          tooLong.push(sentence);
        }
      }
    }
    expect(tooLong).toEqual([]);
  });

  it("explique les mots difficiles avec un terme cliquable", () => {
    expect(root.querySelectorAll("button.term-button").length).toBeGreaterThan(
      0,
    );
  });

  it("a une navigation qui marque la page en cours", () => {
    expect(root.querySelector('nav a[aria-current="page"]')?.textContent).toBe(
      "Méthodologie",
    );
  });
});

describe("pages Vite multi-pages", () => {
  it.each(["methodologie.html", "credits.html", "index.html"])(
    "%s est en français et charge un module",
    (file) => {
      const html = readFileSync(resolve(file), "utf8");
      expect(html).toContain('<html lang="fr">');
      expect(html).toMatch(/<script type="module" src="\/src\/[\w./-]+\.ts">/);
    },
  );
});
