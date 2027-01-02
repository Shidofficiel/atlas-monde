import { afterEach, describe, expect, it, vi } from "vitest";
import { parseHash, watchHash, writeHash } from "./hash.ts";

afterEach(() => {
  history.replaceState(null, "", "/");
});

describe("parseHash", () => {
  it("lit un code ISO3, en majuscules ou non", () => {
    expect(parseHash("#FRA")).toBe("FRA");
    expect(parseHash("#jpn")).toBe("JPN");
  });

  it.each(["", "#", "#XX", "#FRANCE", "#12A", "#FRA/x", "#<script>", "FRA"])(
    "ignore %j",
    (hash) => {
      expect(parseHash(hash)).toBeNull();
    },
  );
});

describe("writeHash", () => {
  it("ajoute une entrée d'historique avec le code, puis l'enlève à la fermeture", () => {
    writeHash("FRA");
    expect(location.hash).toBe("#FRA");
    writeHash(null);
    expect(location.hash).toBe("");
    expect(location.href).not.toContain("#");
  });

  it("n'ajoute rien si le hash est déjà le bon", () => {
    writeHash("FRA");
    const length = history.length;
    writeHash("FRA");
    expect(history.length).toBe(length);
  });

  it("avec replace, corrige l'entrée courante sans en ajouter", () => {
    writeHash("FRA");
    const length = history.length;
    writeHash("JPN", { replace: true });
    expect(location.hash).toBe("#JPN");
    expect(history.length).toBe(length);
    writeHash(null, { replace: true });
    expect(location.hash).toBe("");
    expect(history.length).toBe(length);
  });

  it("laisse un hash invalide tranquille quand rien n'est à fermer", () => {
    history.replaceState(null, "", "/#pas-valide");
    writeHash(null);
    expect(location.hash).toBe("#pas-valide");
  });
});

describe("watchHash", () => {
  const changeHash = (hash: string): void => {
    history.replaceState(null, "", `/${hash}`);
    window.dispatchEvent(new Event("hashchange"));
  };

  it("prévient avec le code, et avec null quand le hash est vide", () => {
    const listener = vi.fn();
    const stop = watchHash(listener);
    changeHash("#JPN");
    changeHash("");
    expect(listener.mock.calls).toEqual([["JPN"], [null]]);
    stop();
  });

  it("ignore un hash invalide et s'arrête après la désinscription", () => {
    const listener = vi.fn();
    const stop = watchHash(listener);
    changeHash("#nimporte-quoi");
    expect(listener).not.toHaveBeenCalled();
    stop();
    changeHash("#FRA");
    expect(listener).not.toHaveBeenCalled();
  });
});
