import { describe, expect, it } from "vitest";
import { loadNames } from "../build/io.ts";
import { type Country, loadCountries } from "../countries.ts";
import { loadEligibility } from "../eligibility/schema.ts";
import { planAdd } from "./plan.ts";

const file = loadEligibility(".");
const names = loadNames(".");
const registry = loadCountries(".");

describe("planAdd", () => {
  it("adds eligible countries once, skips the ones that have a fiche", () => {
    const plan = planAdd(["AUT", "FRA", "AUT", "ALB"], registry, file, names);
    expect(plan).toEqual({
      toAdd: ["AUT", "ALB"],
      alreadyPublished: ["FRA"],
      problems: [],
    });
  });

  it("names the sourced reason of a withheld country and proposes the registry line", () => {
    const { problems, toAdd } = planAdd(["AFG"], registry, file, names);
    expect(toAdd).toEqual([]);
    expect(problems).toHaveLength(1);
    expect(problems[0]).toContain(
      "AFG : pas de fiche possible. Pas de chiffres du commerce publiés",
    );
    expect(problems[0]).toContain(
      `Source : UN Comtrade, vérifié le ${file.withheld.AFG?.checkedAt}`,
    );
    expect(problems[0]).toContain('"status":"withheld"');
  });

  it("does not propose a registry line the registry already has", () => {
    const listed: Country[] = [
      ...registry,
      { iso3: "AFG", status: "withheld", reason: "trade-not-reported" },
    ];
    expect(planAdd(["AFG"], listed, file, names).problems[0]).not.toContain(
      "data/countries.json",
    );
  });

  it("lets an eligible country that the registry withheld become published", () => {
    const listed: Country[] = [
      ...registry,
      { iso3: "AUT", status: "withheld", reason: "trade-too-old" },
    ];
    expect(planAdd(["AUT"], listed, file, names).toAdd).toEqual(["AUT"]);
  });

  it("refuses a country missing from the map or from the eligibility file", () => {
    const partial = {
      ...file,
      eligible: file.eligible.filter((c) => c !== "AUT"),
    };
    expect(planAdd(["AUT"], registry, partial, names).problems[0]).toContain(
      "mise run eligibility",
    );
    expect(planAdd(["XXX"], registry, file, names).problems[0]).toContain(
      "absent de la carte",
    );
  });
});
