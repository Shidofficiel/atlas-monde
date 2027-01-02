import { svgEl } from "../dom.ts";

export const HATCH_ID = "hatch";
const TILE = 6;
const HATCH_ANGLE = 45;

export type Hatch = {
  /** À poser dans le SVG ; les pays sans fiche s'en remplissent (`fill: url(#hatch)`). */
  defs: SVGDefsElement;
  /** Garde les hachures à la même taille à l'écran quand la carte est zoomée. */
  setZoom: (k: number) => void;
};

/** Motif de hachures à 45° : le sans-fiche ne se repère pas à la couleur seule. */
export function createHatch(): Hatch {
  const pattern = svgEl("pattern", {
    id: HATCH_ID,
    width: String(TILE),
    height: String(TILE),
    patternUnits: "userSpaceOnUse",
  });
  pattern.append(
    svgEl("rect", {
      class: "hatch-base",
      width: String(TILE),
      height: String(TILE),
    }),
    svgEl("line", {
      class: "hatch-line",
      x1: String(TILE / 2),
      x2: String(TILE / 2),
      y2: String(TILE),
    }),
  );
  const defs = svgEl("defs");
  defs.append(pattern);

  const setZoom = (k: number): void => {
    pattern.setAttribute(
      "patternTransform",
      `rotate(${HATCH_ANGLE}) scale(${1 / k})`,
    );
  };
  setZoom(1);
  return { defs, setZoom };
}
