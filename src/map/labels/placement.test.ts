import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { zoomIdentity } from "d3-zoom";
import { describe, expect, it } from "vitest";
import { parseCountries } from "../../geo/countries.ts";
import { createProjection } from "../projection.ts";
import type { Bounds } from "../view.ts";
import {
  type LabelRequest,
  type LabelView,
  labelView,
  type PlacedLabel,
  placeLabels,
} from "./placement.ts";
import { type LabelSite, labelSite } from "./site.ts";

const countries = parseCountries(
  JSON.parse(readFileSync(resolve("public/geo/world-50m.topo.json"), "utf8")),
);
const projection = createProjection(countries);
const sites = countries.flatMap((c) => labelSite(c, projection) ?? []);

const WITH_PROFILE = [
  "FRA",
  "CHE",
  "USA",
  "BRA",
  "CHN",
  "IND",
  "JPN",
  "SAU",
  "ZAF",
  "MAR",
];
const requests: LabelRequest[] = sites.map((site) => ({
  site,
  hasProfile: WITH_PROFILE.includes(site.iso3),
}));

const DESKTOP = { width: 1280, height: 800 };
const wholeWorld = labelView(zoomIdentity, DESKTOP);

/** Vue zoomée ×k et centrée sur le point de la carte où se trouve ce pays. */
function zoomedOn(iso3: string, k: number, viewport = DESKTOP): LabelView {
  const [x, y] = siteOf(iso3).anchor;
  const transform = zoomIdentity.translate(480, 250).scale(k).translate(-x, -y);
  return labelView(transform, viewport);
}

function siteOf(iso3: string): LabelSite {
  const site = sites.find((s) => s.iso3 === iso3);
  if (!site) throw new Error(`${iso3} sans étiquette`);
  return site;
}

/** Boîte d'un nom placé, en unités de la carte avant zoom, d'après la taille du texte à l'écran. */
function boxOf(label: PlacedLabel, view: LabelView): Bounds {
  const unit = view.unit / view.transform.k;
  const halfWidth = (label.text.length * label.fontPx * 0.6 * unit) / 2;
  const halfHeight = (label.fontPx * 1.2 * unit) / 2;
  return {
    x0: label.x - halfWidth,
    y0: label.y - halfHeight,
    x1: label.x + halfWidth,
    y1: label.y + halfHeight,
  };
}

const overlap = (a: Bounds, b: Bounds): boolean =>
  a.x0 < b.x1 && b.x0 < a.x1 && a.y0 < b.y1 && b.y0 < a.y1;

/** Site d'essai : une boîte de 100 x 40 unités, ancre au centre. */
function fakeSite(iso3: string, x: number, width = 100): LabelSite {
  return {
    iso3,
    text: iso3,
    anchor: [x, 100],
    bounds: { x0: x - width / 2, y0: 80, x1: x + width / 2, y1: 120 },
    area: width * 40,
  };
}

describe("placeLabels", () => {
  it("écrit le nom des 10 pays avec fiche à la vue de départ", () => {
    const names = new Set(placeLabels(requests, wholeWorld).map((l) => l.iso3));
    for (const iso3 of WITH_PROFILE) expect(names, iso3).toContain(iso3);
  });

  it("ne fait se chevaucher aucune paire de noms", () => {
    for (const view of [
      wholeWorld,
      zoomedOn("FRA", 4),
      zoomedOn("JPN", 8),
      labelView(zoomIdentity, { width: 390, height: 844 }),
    ]) {
      const boxes = placeLabels(requests, view).map((l) => boxOf(l, view));
      boxes.forEach((box, i) => {
        for (const other of boxes.slice(i + 1)) {
          expect(overlap(box, other)).toBe(false);
        }
      });
    }
  });

  it("écrit plus de noms quand on zoome sur l'Europe", () => {
    const far = placeLabels(requests, wholeWorld).length;
    const near = placeLabels(requests, zoomedOn("FRA", 4)).length;
    expect(near).toBeGreaterThan(far);
  });

  it("passe les pays avec fiche avant les plus grands", () => {
    const view = labelView(zoomIdentity, DESKTOP);
    const small = { site: fakeSite("AAA", 200, 40), hasProfile: true };
    const big = { site: fakeSite("BBB", 210, 300), hasProfile: false };
    const names = placeLabels([big, small], view).map((l) => l.iso3);
    expect(names).toEqual(["AAA"]);
  });

  it("cache le nom d'un pays sans fiche qui est trop petit pour lui", () => {
    const tiny = { site: fakeSite("TINY", 300, 6), hasProfile: false };
    expect(placeLabels([tiny], wholeWorld)).toEqual([]);
    const zoomed = labelView(
      zoomIdentity.translate(-2000, -300).scale(8),
      DESKTOP,
    );
    expect(placeLabels([tiny], zoomed)).toHaveLength(1);
  });

  it("pose à côté le nom d'un petit pays avec fiche qui toucherait un voisin", () => {
    const big = { site: fakeSite("BIG", 300, 200), hasProfile: true };
    const tiny = { site: fakeSite("TNY", 300, 4), hasProfile: true };
    const [first, second] = placeLabels([big, tiny], wholeWorld);
    expect(first?.iso3).toBe("BIG");
    expect(second?.iso3).toBe("TNY");
    const boxes = [first, second].map((l) => l && boxOf(l, wholeWorld));
    expect(boxes[0] && boxes[1] && overlap(boxes[0], boxes[1])).toBe(false);
  });

  it("ne déplace pas hors de son pays le nom d'un grand pays qui en touche un autre", () => {
    const first = { site: fakeSite("AAA", 300, 200), hasProfile: true };
    const second = { site: fakeSite("BBB", 310, 200), hasProfile: true };
    const names = placeLabels([first, second], wholeWorld).map((l) => l.iso3);
    expect(names).toEqual(["AAA"]);
  });

  it("n'écrit pas ce qui est hors de la fenêtre", () => {
    const view = zoomedOn("JPN", 8);
    const names = placeLabels(requests, view).map((l) => l.iso3);
    expect(names).toContain("JPN");
    expect(names).not.toContain("FRA");
  });

  it("garde la taille du texte à l'écran, quel que soit le zoom", () => {
    const sizes = [wholeWorld, zoomedOn("FRA", 4)].map(
      (view) =>
        placeLabels(requests, view).find((l) => l.iso3 === "FRA")?.fontPx,
    );
    expect(sizes).toEqual([13, 13]);
  });

  it("écrit les pays sans fiche plus petit", () => {
    const labels = placeLabels(requests, zoomedOn("FRA", 4));
    const other = labels.find((l) => !l.hasProfile);
    expect(other?.fontPx).toBe(11);
  });

  it("sur petit écran, ne nomme que les pays avec fiche et les très grands", () => {
    const phone = { width: 390, height: 844 };
    const labels = placeLabels(requests, labelView(zoomIdentity, phone));
    const others = labels.filter((l) => !l.hasProfile);
    expect(others.length).toBeLessThan(
      placeLabels(requests, labelView(zoomIdentity, DESKTOP)).filter(
        (l) => !l.hasProfile,
      ).length,
    );
    expect(labels.every((l) => l.fontPx === 11)).toBe(true);
  });

  it("recalcule les noms des 240 entités en 8 ms ou moins", () => {
    for (let warmUp = 0; warmUp < 5; warmUp++)
      placeLabels(requests, wholeWorld);
    const durations = Array.from({ length: 10 }, () => {
      const start = performance.now();
      placeLabels(requests, wholeWorld);
      return performance.now() - start;
    });
    expect(Math.min(...durations)).toBeLessThanOrEqual(8);
  });
});
