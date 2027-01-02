import {
  cpSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, describe, expect, it, vi } from "vitest";
import { absentFact, validProfile, withPath } from "../src/schema/fixtures.ts";
import { sourcesRegistry } from "../src/schema/registry.ts";
import { loadRegistry, type Registry } from "./validate/registry.ts";
import { validateAll, validateProfile } from "./validate.ts";

const registry: Registry = loadRegistry(".");
const run = (p: unknown) => validateProfile(p, registry);
const errorsOf = (path: string, replacement: unknown) =>
  run(withPath(validProfile(), path, replacement));

describe("validateProfile : faits absents", () => {
  const PATH = "economy.sectorShares";

  it("accepte un fait absent complet, même sans refYear", () => {
    expect(errorsOf(PATH, absentFact())).toEqual([]);
  });

  it("accepte un fait absent à la place d'un total et de ses classements", () => {
    const reason = "les deux sources se contredisent trop (écart de 109 %)";
    const fact = absentFact({ sourceId: "comtrade", reason });
    for (const key of ["exportsGoods", "topExports", "exportPartners"])
      expect(errorsOf(`economy.${key}`, fact)).toEqual([]);
  });

  it.each(["reason", "queryUrl", "retrievedAt", "sourceId"])(
    "refuse un fait absent sans %s",
    (key) => {
      const errors = errorsOf(PATH, { ...absentFact(), [key]: undefined });
      expect(errors.join("\n")).toMatch(
        new RegExp(`economy\\.sectorShares.*${key}`),
      );
    },
  );

  it("refuse une source absente du registre", () => {
    expect(
      errorsOf(PATH, absentFact({ sourceId: "inconnue" })).join("\n"),
    ).toMatch(/economy\.sectorShares\.sourceId inconnu/);
  });

  it("refuse une date de récupération trop ancienne ou postérieure", () => {
    expect(
      errorsOf(PATH, absentFact({ retrievedAt: "2026-11-14" })).join("\n"),
    ).toMatch(/30 j/);
    expect(
      errorsOf(PATH, absentFact({ retrievedAt: "2026-12-16" })).join("\n"),
    ).toMatch(/postérieur/);
  });

  it("refuse une dernière année connue postérieure à generatedAt", () => {
    expect(errorsOf(PATH, absentFact({ lastYear: 2027 })).join("\n")).toMatch(
      /lastYear.*postérieur/,
    );
  });

  it("refuse un fait absent à la place du PIB, de la population ou du régime", () => {
    for (const path of ["economy.gdp", "economy.population", "politics.regime"])
      expect(errorsOf(path, absentFact()).join("\n")).toMatch(
        new RegExp(path.replace(".", "\\.")),
      );
  });
});

describe("validateProfile", () => {
  it("accepte une fiche valide", () => {
    expect(run(validProfile())).toEqual([]);
  });

  it("refuse une fiche sans section politique", () => {
    expect(errorsOf("politics", undefined).join("\n")).toMatch(/politics/);
  });

  it.each(["regime", "constitutionalForm", "headOfState", "headOfGovernment"])(
    "refuse une fiche sans politics.%s",
    (key) => {
      expect(errorsOf(`politics.${key}`, undefined).join("\n")).toMatch(
        new RegExp(`politics\\.${key}`),
      );
    },
  );

  it("refuse un fait sans refYear", () => {
    expect(errorsOf("economy.gdp.refYear", undefined).join("\n")).toMatch(
      /economy\.gdp\.refYear/,
    );
  });

  it("refuse un fait sans sourceId", () => {
    expect(errorsOf("economy.gdp.sourceId", undefined).join("\n")).toMatch(
      /economy\.gdp\.sourceId/,
    );
  });

  it("refuse un sourceId absent du registre", () => {
    expect(errorsOf("economy.gdp.sourceId", "inconnue").join("\n")).toMatch(
      /sourceId inconnu/,
    );
  });

  it("refuse un sourceId de recoupement absent du registre", () => {
    expect(
      errorsOf("economy.gdp.crossCheck.sourceId", "inconnue").join("\n"),
    ).toMatch(/sourceId inconnu/);
  });

  it("refuse une clé inconnue", () => {
    expect(errorsOf("economy.gdp.commentaire", "libre").join("\n")).toMatch(
      /commentaire/,
    );
    expect(errorsOf("extra", 1).join("\n")).toMatch(/extra/);
  });

  it("refuse une URL http", () => {
    const errs = errorsOf("economy.gdp.humanUrl", "http://example.org/x");
    expect(errs.join("\n")).toMatch(/economy\.gdp\.humanUrl.*https/);
  });

  it("refuse un refYear trop ancien (économie : année - 3)", () => {
    expect(errorsOf("economy.topExports.refYear", 2023)).toEqual([]);
    expect(errorsOf("economy.topExports.refYear", 2022).join("\n")).toMatch(
      /trop ancien/,
    );
  });

  it("refuse un refYear trop ancien (régime : année - 2)", () => {
    expect(errorsOf("politics.regime.refYear", 2024)).toEqual([]);
    expect(errorsOf("politics.regime.refYear", 2023).join("\n")).toMatch(
      /trop ancien/,
    );
  });

  it("refuse un refYear postérieur à generatedAt", () => {
    expect(errorsOf("economy.gdp.refYear", 2027).join("\n")).toMatch(
      /postérieur/,
    );
  });

  it("calcule la fraîcheur par rapport à generatedAt, pas à la date du jour", () => {
    expect(run(validProfile(2020))).toEqual([]);
    expect(run(validProfile(2040))).toEqual([]);
  });

  it("refuse divergent sans note", () => {
    const errs = run(
      withPath(
        withPath(validProfile(), "economy.gdp.crossCheck.status", "divergent"),
        "economy.gdp.crossCheck.deltaPct",
        9,
      ),
    );
    expect(errs.join("\n")).toMatch(/note/);
  });

  it("accepte divergent avec note et confiance faible", () => {
    let p = withPath(
      validProfile(),
      "economy.gdp.crossCheck.status",
      "divergent",
    );
    p = withPath(p, "economy.gdp.crossCheck.value", 3_600_000_000_000);
    p = withPath(p, "economy.gdp.crossCheck.deltaPct", 20);
    p = withPath(
      p,
      "economy.gdp.crossCheck.note",
      "Le FMI utilise une estimation révisée.",
    );
    p = withPath(p, "economy.gdp.confidence", "faible");
    expect(run(p)).toEqual([]);
  });

  it("refuse retrievedAt de plus de 30 j avant generatedAt", () => {
    expect(errorsOf("economy.gdp.retrievedAt", "2026-11-15")).toEqual([]);
    expect(
      errorsOf("economy.gdp.retrievedAt", "2026-11-14").join("\n"),
    ).toMatch(/30 j/);
  });

  it("refuse retrievedAt postérieur à generatedAt", () => {
    expect(
      errorsOf("economy.gdp.retrievedAt", "2026-12-16").join("\n"),
    ).toMatch(/postérieur/);
  });

  it("refuse un recoupement dont la tolérance ne suit pas la configuration", () => {
    expect(
      errorsOf("economy.gdp.crossCheck.tolerancePct", 50).join("\n"),
    ).toMatch(/tolérance/);
  });

  it("refuse un statut incohérent avec l'écart", () => {
    const divergentAtSmallGap = withPath(
      validProfile(),
      "economy.gdp.crossCheck",
      {
        ...(validProfile() as { economy: { gdp: { crossCheck: object } } })
          .economy.gdp.crossCheck,
        status: "divergent",
        note: "x",
      },
    );
    expect(run(divergentAtSmallGap).join("\n")).toMatch(/statut/);
    const okAtLargeGap = withPath(
      withPath(
        validProfile(),
        "economy.gdp.crossCheck.value",
        3_600_000_000_000,
      ),
      "economy.gdp.crossCheck.deltaPct",
      20,
    );
    expect(run(okAtLargeGap).join("\n")).toMatch(/statut/);
  });

  it("refuse un écart qui ne correspond pas aux valeurs", () => {
    expect(
      errorsOf("economy.gdp.crossCheck.deltaPct", 0.001).join("\n"),
    ).toMatch(/écart/);
  });

  it("refuse un recoupement sur une autre année", () => {
    expect(errorsOf("economy.gdp.crossCheck.refYear", 2023).join("\n")).toMatch(
      /même année/,
    );
  });

  it("refuse une confiance incohérente avec le recoupement", () => {
    expect(errorsOf("economy.gdp.confidence", "faible").join("\n")).toMatch(
      /confidence/,
    );
    expect(
      errorsOf("economy.importsGoods.confidence", "élevée").join("\n"),
    ).toMatch(/confidence/);
  });

  it("refuse un recoupement dont les sources ne suivent pas la configuration", () => {
    expect(errorsOf("economy.gdp.sourceId", "comtrade").join("\n")).toMatch(
      /source primaire/,
    );
    expect(
      errorsOf("economy.gdp.crossCheck.sourceId", "comtrade").join("\n"),
    ).toMatch(/source de recoupement/);
  });
});

describe("registre", () => {
  const sources = JSON.parse(readFileSync("data/sources.json", "utf8"));

  it("V-Dem : attribution CC BY-SA 4.0 (éditeur, classification, modifications)", () => {
    const vdem = sources.sources.find(
      (s: { id: string }) => s.id === "owid-vdem",
    );
    expect(vdem.license).toBe("CC BY-SA 4.0");
    expect(vdem.licenseUrl).toBe(
      "https://creativecommons.org/licenses/by-sa/4.0/deed.fr",
    );
    expect(vdem.attribution).toMatch(/V-Dem/);
    expect(vdem.attribution).toMatch(/Our World in Data/);
    expect(vdem.attribution).toMatch(/CC BY-SA 4\.0/);
    expect(vdem.attribution).toMatch(/Modifications/);
  });

  it("une source CC BY sans attribution est refusée", () => {
    const bad = {
      sources: [
        {
          id: "x",
          name: "x",
          publisher: "x",
          license: "CC BY-SA 4.0",
          methodologyUrl: "https://example.org/",
        },
      ],
    };
    expect(sourcesRegistry.safeParse(bad).success).toBe(false);
  });

  it("contient les sources du plan", () => {
    expect([...registry.sourceIds].sort()).toEqual(
      [
        "andina",
        "cia-world-leaders",
        "comtrade",
        "constitute",
        "imf",
        "kuwait-times",
        "owid-vdem",
        "spa",
        "thailand-gov",
        "wikidata",
        "worldbank",
      ].sort(),
    );
  });
});

describe("validateAll", () => {
  const roots: string[] = [];
  afterEach(() => {
    for (const r of roots.splice(0))
      rmSync(r, { recursive: true, force: true });
    vi.restoreAllMocks();
  });

  function sandbox(files: Record<string, unknown>): string {
    const root = mkdtempSync(join(tmpdir(), "validate-"));
    roots.push(root);
    cpSync("data", join(root, "data"), { recursive: true });
    mkdirSync(join(root, "public/geo"), { recursive: true });
    cpSync(
      "public/geo/world-50m.topo.json",
      join(root, "public/geo/world-50m.topo.json"),
    );
    mkdirSync(join(root, "public/data/countries"), { recursive: true });
    for (const [name, content] of Object.entries(files)) {
      writeFileSync(
        join(root, "public/data/countries", name),
        JSON.stringify(content),
      );
    }
    return root;
  }

  it("passe sur le dépôt courant", () => {
    vi.spyOn(console, "log").mockImplementation(() => {});
    expect(validateAll(".")).toEqual([]);
  });

  it("signale un pays de la carte absent de data/eligibility.json", () => {
    vi.spyOn(console, "log").mockImplementation(() => {});
    const root = sandbox({});
    const path = join(root, "data/eligibility.json");
    const file = JSON.parse(readFileSync(path, "utf8"));
    delete file.withheld.RUS;
    writeFileSync(path, JSON.stringify(file));
    expect(validateAll(root).join("\n")).toMatch(
      /RUS : absent de data\/eligibility.json/,
    );
  });

  it("valide chaque fiche et ignore index.json", () => {
    vi.spyOn(console, "log").mockImplementation(() => {});
    const root = sandbox({
      "FRA.json": validProfile(),
      "index.json": { countries: [] },
    });
    expect(validateAll(root)).toEqual([]);
  });

  it("signale une fiche invalide avec son nom de fichier", () => {
    vi.spyOn(console, "log").mockImplementation(() => {});
    const root = sandbox({
      "FRA.json": withPath(validProfile(), "economy.gdp.refYear", undefined),
    });
    expect(validateAll(root).join("\n")).toMatch(
      /^FRA\.json : economy\.gdp\.refYear/,
    );
  });

  it("signale un JSON malformé avec son nom de fichier", () => {
    vi.spyOn(console, "log").mockImplementation(() => {});
    const root = sandbox({});
    writeFileSync(join(root, "public/data/countries/FRA.json"), "{oups");
    expect(validateAll(root)).toEqual(["FRA.json : JSON invalide"]);
  });

  it("refuse un iso3 qui ne correspond pas au nom du fichier", () => {
    vi.spyOn(console, "log").mockImplementation(() => {});
    const root = sandbox({ "CHE.json": validProfile() });
    expect(validateAll(root).join("\n")).toMatch(
      /ne correspond pas au nom du fichier/,
    );
  });
});
