import type { GeoProjection } from "d3-geo";
import { svgEl } from "../../dom.ts";
import type { Country } from "../../geo/countries.ts";
import {
  type LabelRequest,
  type LabelView,
  type PlacedLabel,
  placeLabels,
} from "../labels/placement.ts";
import { labelSite } from "../labels/site.ts";
import type { Layer, LayerState } from "./layer.ts";

export type LabelsLayer = Layer & {
  /** Choisit et place les noms pour cette vue : à la fin d'un zoom ou d'un changement de taille. */
  relayout: (view: LabelView) => void;
  /** Efface les noms pendant un zoom (ils grossiraient avec la carte), les rend à la fin. */
  setMoving: (moving: boolean) => void;
};

/** Les noms des pays, écrits sur la carte. Purement décoratifs : les pays portent déjà leur `aria-label`. */
export function createLabelsLayer(
  countries: readonly Country[],
  projection: GeoProjection,
): LabelsLayer {
  const sites = countries.flatMap((c) => labelSite(c, projection) ?? []);
  const texts = new Map<string, SVGTextElement>();
  const group = svgEl("g", { class: "country-labels", "aria-hidden": "true" });
  let coverage: LayerState["coverage"] = null;
  let view: LabelView | undefined;

  function relayout(next: LabelView): void {
    view = next;
    const requests: LabelRequest[] = sites.map((site) => ({
      site,
      hasProfile: coverage?.has(site.iso3) ?? false,
    }));
    // Taille du texte à l'écran : la carte est zoomée de k, le texte se rétrécit d'autant.
    group.style.setProperty("--unit", String(next.unit / next.transform.k));
    group.replaceChildren(
      ...placeLabels(requests, next).map((label) => textFor(label)),
    );
  }

  function textFor(label: PlacedLabel): SVGTextElement {
    let text = texts.get(label.iso3);
    if (text === undefined) {
      text = svgEl("text", { class: "country-label" });
      text.textContent = label.text;
      texts.set(label.iso3, text);
    }
    text.setAttribute("x", label.x.toFixed(2));
    text.setAttribute("y", label.y.toFixed(2));
    text.setAttribute("data-has-profile", String(label.hasProfile));
    text.style.setProperty("--font-px", String(label.fontPx));
    return text;
  }

  return {
    mount: (parent) => parent.append(group),
    update(state) {
      if (state.coverage === coverage) return;
      coverage = state.coverage;
      if (view !== undefined) relayout(view);
    },
    relayout,
    setMoving: (moving) => group.toggleAttribute("data-moving", moving),
  };
}
