import {
  mkdirSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, describe, expect, it, vi } from "vitest";
import { genericFetch, USER_AGENT } from "./common.ts";
import {
  fetchWikidataCountry,
  parseWikidata,
  refreshWikidata,
  selectCurrent,
  sparqlQuery,
  type WikidataStatement,
  wikidataQueryUrl,
} from "./wikidata.ts";

type Cell = { value: string };
type Fixture = {
  results: {
    bindings: {
      country: Cell;
      prop: Cell;
      labelFr?: Cell | undefined;
      labelMul?: Cell | undefined;
    }[];
  };
};
const fixture = (name: string): Fixture =>
  JSON.parse(readFileSync(join(import.meta.dirname, "fixtures", name), "utf8"));

const json = (body: unknown, status = 200): Response =>
  new Response(JSON.stringify(body), { status });

const dirs: string[] = [];
afterEach(() => {
  for (const d of dirs.splice(0)) rmSync(d, { recursive: true, force: true });
});

const st = (over: Partial<WikidataStatement>): WikidataStatement => ({
  qid: "Q1",
  label: "x",
  labelLang: "fr",
  rank: "normal",
  ...over,
});

describe("requête SPARQL", () => {
  it("cherche le pays par son ISO3 (P298) et lit P122, P35, P6 avec P580 et P582", () => {
    const q = sparqlQuery("FRA");
    expect(q).toContain('wdt:P298 "FRA"');
    for (const p of ["P122", "P35", "P6", "P580", "P582"])
      expect(q).toContain(p);
  });

  it("l'URL enregistrée est en https et rejoue exactement la requête", () => {
    const url = new URL(wikidataQueryUrl("FRA"));
    expect(url.origin + url.pathname).toBe("https://query.wikidata.org/sparql");
    expect(url.searchParams.get("query")).toBe(sparqlQuery("FRA"));
    expect(url.searchParams.get("format")).toBe("json");
  });
});

describe("selectCurrent", () => {
  it("exclut toute déclaration avec date de fin (P582), même de rang préféré", () => {
    const out = selectCurrent(
      [
        st({ qid: "Q1", rank: "preferred", end: "2017-05-14T00:00:00Z" }),
        st({ qid: "Q2", rank: "normal" }),
      ],
      "2027-01-02",
    );
    expect(out.map((s) => s.qid)).toEqual(["Q2"]);
  });

  it("ne garde que le rang préféré quand il existe, sinon le rang normal", () => {
    const rows = [
      st({ qid: "Q1", rank: "normal" }),
      st({ qid: "Q2", rank: "preferred" }),
      st({ qid: "Q3", rank: "normal" }),
    ];
    expect(selectCurrent(rows, "2027-01-02").map((s) => s.qid)).toEqual(["Q2"]);
    expect(
      selectCurrent(
        rows.filter((r) => r.rank === "normal"),
        "2027-01-02",
      )
        .map((s) => s.qid)
        .sort(),
    ).toEqual(["Q1", "Q3"]);
  });

  it("écarte le rang déprécié et une déclaration qui commence après la date", () => {
    const out = selectCurrent(
      [
        st({ qid: "Q1", rank: "deprecated" }),
        st({ qid: "Q2", start: "2027-06-01T00:00:00Z" }),
        st({ qid: "Q3", start: "-0658-01-28T00:00:00Z" }),
      ],
      "2027-01-02",
    );
    expect(out.map((s) => s.qid)).toEqual(["Q3"]);
  });

  it("dédoublonne un même élément déclaré deux fois", () => {
    const out = selectCurrent(
      [st({ qid: "Q1", rank: "normal" }), st({ qid: "Q1", rank: "preferred" })],
      "2027-01-02",
    );
    expect(out).toHaveLength(1);
  });
});

describe("parseWikidata (réponses enregistrées)", () => {
  it("France : rang préféré, sans déclaration terminée, libellés français", () => {
    const snap = parseWikidata(
      fixture("wikidata-fra.json"),
      "FRA",
      "2027-01-02",
    );
    expect(snap.countryQid).toBe("Q142");
    // P122 : une forme préférée masque « État unitaire » et « décentralisation » (rang normal).
    expect(snap.constitutionalForm.map((s) => s.label)).toEqual([
      "régime semi-présidentiel",
    ]);
    // P35/P6 : une vingtaine de titulaires passés (P582) sont exclus.
    expect(snap.headOfState.map((s) => s.qid)).toEqual(["Q3052772"]);
    expect(snap.headOfGovernment.map((s) => s.label)).toEqual([
      "Sébastien Lecornu",
    ]);
  });

  it("France : un nom sans libellé fr mais avec libellé « mul » garde ce libellé", () => {
    const snap = parseWikidata(
      fixture("wikidata-fra.json"),
      "FRA",
      "2027-01-02",
    );
    expect(snap.headOfState[0]).toMatchObject({
      label: "Emmanuel Macron",
      labelLang: "mul",
    });
    expect(snap.headOfGovernment[0]?.labelLang).toBe("fr");
  });

  it("Suisse : rang normal, organe collectif conservé tel quel", () => {
    const snap = parseWikidata(
      fixture("wikidata-che.json"),
      "CHE",
      "2027-01-02",
    );
    expect(snap.constitutionalForm.map((s) => s.label)).toEqual([
      "régime directorial",
      "république fédérale",
    ]);
    expect(snap.headOfState.map((s) => s.label)).toEqual(["Conseil fédéral"]);
    expect(snap.headOfGovernment.map((s) => s.label)).toEqual([
      "Conseil fédéral",
    ]);
  });

  it("refuse un élément sans libellé fr ni mul (jamais d'anglais ni d'identifiant)", () => {
    const body = fixture("wikidata-che.json");
    for (const b of body.results.bindings) {
      delete b.labelFr;
      delete b.labelMul;
    }
    expect(() => parseWikidata(body, "CHE", "2027-01-02")).toThrow(
      /libellé français/,
    );
  });

  it("garde une propriété sans valeur courante vide (le build exige alors une surcharge citée)", () => {
    const body = fixture("wikidata-che.json");
    body.results.bindings = body.results.bindings.filter(
      (b) => b.prop.value !== "P6",
    );
    const parsed = parseWikidata(body, "CHE", "2027-01-02");
    expect(parsed.headOfGovernment).toEqual([]);
    expect(parsed.headOfState.length).toBeGreaterThan(0);
  });

  it("refuse une réponse vide (ISO3 inconnu) ou plusieurs pays", () => {
    expect(() =>
      parseWikidata(
        { head: { vars: [] }, results: { bindings: [] } },
        "XXX",
        "2027-01-02",
      ),
    ).toThrow(/XXX/);
    const body = fixture("wikidata-che.json");
    const first = body.results.bindings[0];
    if (!first) throw new Error("fixture vide");
    first.country.value = "http://www.wikidata.org/entity/Q1";
    expect(() => parseWikidata(body, "CHE", "2027-01-02")).toThrow(/plusieurs/);
  });

  it("refuse une forme inattendue", () => {
    expect(() => parseWikidata({ foo: 1 }, "FRA", "2027-01-02")).toThrow();
  });
});

describe("fetchWikidataCountry et refreshWikidata", () => {
  it("enregistre la requête exacte et la date de récupération", async () => {
    const fetchFn = vi.fn(async () => json(fixture("wikidata-che.json")));
    const snap = await fetchWikidataCountry(fetchFn, "CHE", "2027-01-02");
    expect(fetchFn).toHaveBeenCalledWith(wikidataQueryUrl("CHE"));
    expect(snap).toMatchObject({
      sourceId: "wikidata",
      iso3: "CHE",
      retrievedAt: "2027-01-02",
      queryUrl: wikidataQueryUrl("CHE"),
      countryQid: "Q39",
    });
  });

  it("refuse une réponse HTTP en erreur", async () => {
    const fetchFn = vi.fn(async () => json({}, 429));
    await expect(
      fetchWikidataCountry(fetchFn, "CHE", "2027-01-02"),
    ).rejects.toThrow(/429/);
  });

  it("n'écrase aucun snapshot si un pays échoue", async () => {
    const dir = mkdtempSync(join(tmpdir(), "wd-"));
    dirs.push(dir);
    mkdirSync(dir, { recursive: true });
    writeFileSync(join(dir, "CHE.json"), "ancien");
    const fetchFn = vi.fn(async (url: string) =>
      url.includes("%22CHE%22")
        ? json(fixture("wikidata-che.json"))
        : json({}, 500),
    );
    await expect(
      refreshWikidata(fetchFn, ["CHE", "FRA"], "2027-01-02", dir, 0),
    ).rejects.toThrow(/500/);
    expect(readFileSync(join(dir, "CHE.json"), "utf8")).toBe("ancien");
  });

  it("écrit un snapshot par pays", async () => {
    const dir = mkdtempSync(join(tmpdir(), "wd-"));
    dirs.push(dir);
    const fetchFn = vi.fn(async () => json(fixture("wikidata-che.json")));
    await refreshWikidata(fetchFn, ["CHE"], "2027-01-02", dir, 0);
    const written = JSON.parse(readFileSync(join(dir, "CHE.json"), "utf8"));
    expect(written.headOfState[0].label).toBe("Conseil fédéral");
  });
});

describe("User-Agent", () => {
  it("genericFetch envoie le User-Agent générique", async () => {
    const spy = vi
      .spyOn(globalThis, "fetch")
      .mockResolvedValue(new Response("{}"));
    await genericFetch("https://example.org/");
    expect(spy).toHaveBeenCalledWith("https://example.org/", {
      headers: { "User-Agent": USER_AGENT },
    });
    spy.mockRestore();
  });

  it("est générique : aucun nom, e-mail ou identifiant personnel", () => {
    expect(USER_AGENT).toMatch(/^atlas-monde-data-fetch\/\d/);
    expect(USER_AGENT).not.toMatch(/@|https?:/);
  });
});
