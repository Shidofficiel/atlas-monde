import { describe, expect, it } from "vitest";
import { fakeProfile } from "../panel/testing.ts";
import { specialtyText } from "./specialty.ts";

describe("specialtyText", () => {
  it("remplit le gabarit avec les premières exportations et le secteur dominant", () => {
    const text = specialtyText(fakeProfile()).replace(/\s/g, " ");
    expect(text).toBe(
      "Premières exportations : Machines (HS84, 50 %), Véhicules (HS87, 30 %) ; les services représentent 79 % du PIB.",
    );
  });

  it("accorde le verbe avec le secteur dominant", () => {
    const industry = fakeProfile({
      "economy.sectorShares.industry.value": 60,
      "economy.sectorShares.services.value": 10,
    });
    expect(specialtyText(industry).replace(/\s/g, " ")).toContain(
      "l'industrie représente 60 %",
    );
    const agri = fakeProfile({
      "economy.sectorShares.agri.value": 90,
      "economy.sectorShares.services.value": 5,
    });
    expect(specialtyText(agri).replace(/\s/g, " ")).toContain(
      "l'agriculture représente 90 %",
    );
  });
});
