import { readFileSync } from "node:fs";
import { beforeEach, describe, expect, it } from "vitest";
import { buildFlowModel, type Flow } from "../flows/model.ts";
import { type CountryProfile, countryProfile } from "../schema/profile.ts";
import { present, visibleText } from "../testing.ts";
import { createTradeRecap, type TradeRecap } from "./recap.ts";

const profile = (iso3: string): CountryProfile =>
  countryProfile.parse(
    JSON.parse(readFileSync(`public/data/countries/${iso3}.json`, "utf8")),
  );
const model = (p: CountryProfile, flow: Flow = "sells") =>
  buildFlowModel(p, flow, () => true);

const text = (node: Element | null) =>
  visibleText(node)
    .replace(/\s+/g, " ")
    .replace(/\u00a0/g, " ")
    .trim();
const line = (recap: TradeRecap, name: string) =>
  text(recap.element.querySelector(`[data-recap-line="${name}"]`));

let recap: TradeRecap;
beforeEach(() => {
  recap = createTradeRecap();
  document.body.replaceChildren(recap.element);
});

describe("résumé des échanges", () => {
  it("est masqué sans fiche ou sans flèches", () => {
    const fra = profile("FRA");
    recap.update(null, null);
    expect(recap.element.hidden).toBe(true);
    recap.update(fra, null);
    expect(recap.element.hidden).toBe(true);
    recap.update(null, model(fra));
    expect(recap.element.hidden).toBe(true);
  });

  it("est masqué si la fiche n'est pas celle du pays des flèches", () => {
    recap.update(profile("FRA"), model(profile("SAU")));
    expect(recap.element.hidden).toBe(true);
  });

  it("ventes : le total, l'année, les 3 premiers clients, la part couverte", () => {
    const fra = profile("FRA");
    recap.update(fra, model(fra));
    expect(recap.element.hidden).toBe(false);
    expect(recap.element.getAttribute("data-flow")).toBe("sells");
    expect(line(recap, "amount")).toBe(
      "En 2025, ce pays a vendu à l'étranger pour environ 689 milliards de dollars US de produits (les services, comme le tourisme, ne sont pas comptés). Ce total est celui du groupe « France, Monaco », tel que l'ONU le déclare : il peut compter d'autres territoires que ce pays.",
    );
    expect(line(recap, "partners")).toBe(
      "Ses trois premiers clients : Allemagne (13,4 %), États-Unis (8,1 %), Italie (7,9 %).",
    );
    expect(line(recap, "arrows")).toBe(
      "Les 5 flèches montrent où vont ces produits. Elles couvrent 44,4 % ; le reste n'est pas dessiné.",
    );
  });

  it("achats : le total des importations et les 3 premiers fournisseurs", () => {
    const fra = profile("FRA");
    recap.update(fra, model(fra, "buys"));
    expect(recap.element.getAttribute("data-flow")).toBe("buys");
    expect(line(recap, "amount")).toBe(
      "En 2025, ce pays a acheté à l'étranger pour environ 799 milliards de dollars US de produits (les services, comme le tourisme, ne sont pas comptés). Ce total est celui du groupe « France, Monaco », tel que l'ONU le déclare : il peut compter d'autres territoires que ce pays.",
    );
    expect(line(recap, "partners")).toBe(
      "Ses trois premiers fournisseurs : Allemagne (12,4 %), République populaire de Chine (10,6 %), États-Unis (7,9 %).",
    );
    expect(line(recap, "arrows")).toMatch(
      /^Les 5 flèches montrent d'où viennent ces produits\. Elles couvrent /,
    );
  });

  it("annonce la part rangée dans des zones sans pays précis (Arabie saoudite)", () => {
    const sau = profile("SAU");
    recap.update(sau, model(sau));
    expect(line(recap, "arrows")).toContain(
      "Elles couvrent 16,3 % ; le reste n'est pas dessiné (dont 68,9 % rangé dans des zones sans pays précis).",
    );
  });

  it("ne parle pas de zones sans pays précis quand la part est minime (France)", () => {
    const fra = profile("FRA");
    recap.update(fra, model(fra));
    expect(line(recap, "arrows")).not.toContain("zones sans pays précis");
  });

  it("garde l'avertissement quand les sources du total se contredisent (Maroc)", () => {
    const mar = profile("MAR");
    recap.update(mar, model(mar));
    expect(line(recap, "amount")).toContain("En 2024");
    expect(text(recap.element.querySelector("[data-flag='faible']"))).toContain(
      "prudence",
    );
  });

  it("dit la fiabilité du total et celle des partenaires, sans les confondre (France)", () => {
    const fra = profile("FRA");
    recap.update(fra, model(fra));
    expect(line(recap, "source")).toContain(
      "Fiabilité du total : bonne (2 sources d'accord) ; des partenaires : moyenne (1 source).",
    );
  });

  it("avertit aussi pour la liste des partenaires quand ses sources se contredisent (Afrique du Sud, achats)", () => {
    const zaf = profile("ZAF");
    expect(present(zaf.economy.importPartners).confidence).toBe("faible");
    recap.update(zaf, model(zaf, "buys"));
    const warnings = [
      ...recap.element.querySelectorAll("[data-flag='faible']"),
    ];
    expect(warnings.map((w) => text(w))).toEqual([
      expect.stringContaining("ce total"),
      expect.stringContaining("liste des partenaires"),
    ]);
  });

  it("donne la source et l'année du total, et ouvre les détails sur demande", () => {
    const fra = profile("FRA");
    const host = document.createElement("div");
    const details = document.createElement("details");
    details.setAttribute("data-details", "");
    details.append(document.createElement("summary"));
    host.append(recap.element, details);
    document.body.replaceChildren(host);
    recap.update(fra, model(fra));
    expect(line(recap, "source")).toContain("Source : UN Comtrade, 2025");
    const open = recap.element.querySelector("button");
    expect(open?.textContent).toMatch(/détails/);
    open?.click();
    expect(details.open).toBe(true);
  });

  it("ne montre aucune flèche inventée : sans flèche, le dit simplement", () => {
    const fra = profile("FRA");
    recap.update(
      fra,
      buildFlowModel(fra, "sells", () => false),
    );
    expect(line(recap, "arrows")).toBe(
      "Aucune flèche à dessiner pour ce pays.",
    );
  });
});

describe("sur les vraies fiches", () => {
  it.each([
    "BRA",
    "CHE",
    "CHN",
    "FRA",
    "IND",
    "JPN",
    "MAR",
    "SAU",
    "USA",
    "ZAF",
  ])(
    "%s : le total et les partenaires sont de la même année et de la même source",
    (iso3) => {
      const p = profile(iso3);
      for (const flow of ["sells", "buys"] as const) {
        const m = model(p, flow);
        recap.update(p, m);
        const total = present(
          flow === "sells" ? p.economy.exportsGoods : p.economy.importsGoods,
        );
        expect(total.refYear).toBe(m.source?.refYear);
        expect(total.sourceId).toBe(m.source?.id);
        expect(line(recap, "amount")).toContain(`En ${total.refYear},`);
        expect(line(recap, "partners")).not.toContain("NaN");
      }
    },
  );
});
