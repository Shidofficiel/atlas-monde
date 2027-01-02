/** Ce que les couches de la carte lisent de l'état de l'application. */
export type LayerState = { selected: string | null };

/** Une couche se monte une fois dans le groupe zoomable, puis se redessine depuis l'état. */
export type Layer = {
  mount: (parent: SVGGElement) => void;
  update: (state: LayerState) => void;
};
