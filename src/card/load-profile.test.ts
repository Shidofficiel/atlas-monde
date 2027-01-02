import { describe, expect, it, vi } from "vitest";
import { fakeProfile, jsonResponse } from "../testing.ts";
import { loadProfile } from "./load-profile.ts";

describe("loadProfile", () => {
  it("charge et valide la fiche au bon chemin", async () => {
    const profile = fakeProfile({ iso3: "XYZ" });
    const fetchFn = vi.fn().mockResolvedValue(jsonResponse(profile));
    const loaded = await loadProfile("XYZ", fetchFn, "/base/");
    expect(loaded.iso3).toBe("XYZ");
    expect(fetchFn).toHaveBeenCalledWith("/base/data/countries/XYZ.json");
  });

  it("rejette sur 404", async () => {
    const fetchFn = vi.fn().mockResolvedValue(jsonResponse({}, 404));
    await expect(loadProfile("XYZ", fetchFn, "/")).rejects.toThrow("404");
  });

  it("rejette un JSON qui ne respecte pas le schéma", async () => {
    const fetchFn = vi.fn().mockResolvedValue(jsonResponse({ iso3: "XYZ" }));
    await expect(loadProfile("XYZ", fetchFn, "/")).rejects.toThrow();
  });

  it("rejette une fiche d'un autre pays", async () => {
    const fetchFn = vi
      .fn()
      .mockResolvedValue(jsonResponse(fakeProfile({ iso3: "ABC" })));
    await expect(loadProfile("XYZ", fetchFn, "/")).rejects.toThrow("ABC");
  });
});

describe("loadProfile : version du format", () => {
  const withVersion = (version: unknown) =>
    vi.fn().mockResolvedValue(
      jsonResponse({
        ...fakeProfile({ iso3: "XYZ" }),
        schemaVersion: version,
      }),
    );

  it.each([3, 1, "2", null])(
    "rejette la version %j : fiche indisponible",
    async (version) => {
      await expect(
        loadProfile("XYZ", withVersion(version), "/"),
      ).rejects.toThrow(/fiche indisponible/);
    },
  );

  it("rejette une fiche sans version, sans la lire à moitié", async () => {
    const { schemaVersion: _version, ...legacy } = fakeProfile({ iso3: "XYZ" });
    const fetchFn = vi.fn().mockResolvedValue(jsonResponse(legacy));
    await expect(loadProfile("XYZ", fetchFn, "/")).rejects.toThrow(
      /fiche indisponible.*sans version/,
    );
  });
});
