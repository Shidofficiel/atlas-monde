import { describe, expect, it, vi } from "vitest";
import { createStore } from "./store.ts";

type State = { selected: string | null; zoomed: boolean };

function setup() {
  const store = createStore<State>({ selected: null, zoomed: false });
  const listener = vi.fn();
  store.subscribe(listener);
  return { store, listener };
}

describe("createStore", () => {
  it("expose l'état initial", () => {
    expect(setup().store.get()).toEqual({ selected: null, zoomed: false });
  });

  it("notifie les abonnés une seule fois par set, avec le nouvel état", () => {
    const { store, listener } = setup();
    store.set({ selected: "FRA", zoomed: true });
    expect(listener).toHaveBeenCalledTimes(1);
    expect(listener).toHaveBeenCalledWith({ selected: "FRA", zoomed: true });
    expect(store.get().selected).toBe("FRA");
  });

  it("ne notifie pas quand la valeur est identique", () => {
    const { store, listener } = setup();
    store.set({ selected: "FRA" });
    store.set({ selected: "FRA" });
    store.set({});
    expect(listener).toHaveBeenCalledTimes(1);
  });

  it("conserve les clés absentes du patch", () => {
    const { store } = setup();
    store.set({ selected: "FRA" });
    store.set({ zoomed: true });
    expect(store.get()).toEqual({ selected: "FRA", zoomed: true });
  });

  it("arrête de notifier après le désabonnement", () => {
    const { store } = setup();
    const other = vi.fn();
    const unsubscribe = store.subscribe(other);
    unsubscribe();
    store.set({ selected: "FRA" });
    expect(other).not.toHaveBeenCalled();
  });
});
