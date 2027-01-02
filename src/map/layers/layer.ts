import type { Withheld } from "../../schema/withheld.ts";

/** Ce que les couches de la carte lisent de l'état de l'application. */
export type LayerState = {
  selected: string | null;
  /** ISO3 des pays qui ont une fiche ; `null` quand la couverture est inconnue. */
  coverage: ReadonlySet<string> | null;
  /** Les pays vérifiés et retenus : leur raison complète le nom accessible. */
  withheld: Withheld;
};

/** Une couche se monte une fois dans le groupe zoomable, puis se redessine depuis l'état. */
export type Layer = {
  mount: (parent: SVGGElement) => void;
  update: (state: LayerState) => void;
};
