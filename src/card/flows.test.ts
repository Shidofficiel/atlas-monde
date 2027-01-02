import { readFileSync } from "node:fs";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { buildFlowModel, type Flow } from "../flows/model.ts";
import { countryProfile } from "../schema/profile.ts";
import { visibleText } from "../testing.ts";
import { createFlowsPanel, type FlowsPanel } from "./flows.ts";

const profile = (iso3: string) =>
  countryProfile.parse(
    JSON.parse(readFileSync(`public/data/countries/${iso3}.json`, "utf8")),
  );
const model = (
  iso3: string,
  flow: Flow = "sells",
  hasShape: (code: string) => boolean = () => true,
) => buildFlowModel(profile(iso3), flow, hasShape);

const text = (node: Element | null) =>
  visibleText(node)
    .replace(/\s+/g, " ")
    .replace(/\u00a0/g, " ")
    .trim();

const onFlowChange = vi.fn();
const onHighlight = vi.fn();
let panel: FlowsPanel;

beforeEach(() => {
  onFlowChange.mockClear();
  onHighlight.mockClear();
  panel = createFlowsPanel({ onFlowChange, onHighlight });
  document.body.replaceChildren(panel.element);
});

const toggle = (flow: Flow) =>
  panel.element.querySelector<HTMLButtonElement>(`button[data-flow="${flow}"]`);

describe("panneau des échanges", () => {
  it("est masqué sans modèle", () => {
    panel.update(null);
    expect(panel.element.hidden).toBe(true);
  });

  it("propose Ventes et Achats, avec l'actif marqué", () => {
    panel.update(model("FRA"));
    expect(panel.element.hidden).toBe(false);
    expect(toggle("sells")?.textContent).toContain("Ventes");
    expect(toggle("buys")?.textContent).toContain("Achats");
    expect(toggle("sells")?.getAttribute("aria-pressed")).toBe("true");
    expect(toggle("buys")?.getAttribute("aria-pressed")).toBe("false");
    panel.update(model("FRA", "buys"));
    expect(toggle("buys")?.getAttribute("aria-pressed")).toBe("true");
  });

  it("cliquer sur l'autre sens prévient l'application, cliquer sur l'actif ne fait rien", () => {
    panel.update(model("FRA"));
    toggle("sells")?.click();
    expect(onFlowChange).not.toHaveBeenCalled();
    toggle("buys")?.click();
    expect(onFlowChange).toHaveBeenCalledExactlyOnceWith("buys");
  });

  it("le bouton actif garde le focus quand le modèle change", () => {
    panel.update(model("FRA"));
    toggle("buys")?.focus();
    panel.update(model("FRA", "buys"));
    expect(document.activeElement).toBe(toggle("buys"));
  });

  it("liste les 5 partenaires dans l'ordre, avec leur part", () => {
    panel.update(model("FRA"));
    const rows = [...panel.element.querySelectorAll("li[data-partner]")];
    expect(rows.map((r) => r.getAttribute("data-partner"))).toEqual([
      "DEU",
      "USA",
      "ITA",
      "ESP",
      "BEL",
    ]);
    expect([...(rows[0]?.children ?? [])].map((c) => text(c))).toEqual([
      "Allemagne",
      "13,4 %",
    ]);
  });

  it("survoler une ligne allume la flèche correspondante", () => {
    panel.update(model("FRA"));
    const row = panel.element.querySelector("li[data-partner='ITA']");
    row?.dispatchEvent(new PointerEvent("pointerenter"));
    expect(onHighlight).toHaveBeenLastCalledWith("ITA");
    row?.dispatchEvent(new PointerEvent("pointerleave"));
    expect(onHighlight).toHaveBeenLastCalledWith(null);
  });

  it("dit d'où viennent les chiffres : déclarés par le pays, source, année, fiabilité", () => {
    panel.update(model("FRA"));
    const line = panel.element.querySelector("[data-provenance]");
    expect(text(line)).toBe(
      "Chiffres déclarés par ce pays à UN Comtrade, année 2025. Fiabilité : moyenne (1 source).",
    );
    expect(line?.getAttribute("data-confidence")).toBe("moyenne");
  });

  it("SAU : « Other Asia, nes » (49,6 %) est une pastille « Hors carte », avec sa note", () => {
    panel.update(model("SAU"));
    const chip = panel.element.querySelector("[data-reason='unlocated']");
    expect(text(chip)).toContain("Other Asia, nes");
    expect(text(chip)).toContain("49,6 %");
    expect(text(chip)).toContain("Taïwan");
    expect(
      panel.element.querySelector("li[data-partner='ARE']"),
    ).not.toBeNull();
    expect(panel.element.querySelector("li[data-partner='490']")).toBeNull();
  });

  it("un pays sans forme sur la carte est annoncé tel quel, sans flèche", () => {
    panel.update(model("FRA", "sells", (code) => code !== "ITA"));
    const chip = panel.element.querySelector("[data-reason='no-shape']");
    expect(text(chip)).toBe("Italie (pas de forme sur la carte) : 7,9 %");
    expect(panel.element.querySelector("li[data-partner='ITA']")).toBeNull();
  });

  it("n'affiche pas de rubrique « Hors carte » quand il n'y a rien à dire", () => {
    const clean = {
      ...model("FRA"),
      offMap: [],
    };
    panel.update(clean);
    expect(panel.element.querySelector("[data-offmap]")).toBeNull();
  });

  it("aucun mot difficile hors d'un terme (« nes »)", () => {
    panel.update(model("SAU"));
    const copy = panel.element.cloneNode(true) as Element;
    for (const term of copy.querySelectorAll(".term")) term.remove();
    expect(copy.textContent).not.toMatch(/\bnes\b/);
  });
});
