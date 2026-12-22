import { describe, expect, it } from "vitest";
import { applySuggestions, userAnswer } from "@domain/answers";
import { publicReportForm } from "@domain/report-model";
import { dashboardSupporting } from "@domain/results-model";
import { areaKey, cityArea, factorKey, riskKey, termsKey, type Suggestion, type Taxonomy } from "@domain/workflow";
import { emptyTaxonomy, testForm, testRisk, unknownCity } from "./form";

// Answer keys carry the assessed city's own area. Nothing may fall back to the sample city's.
const lisbon: Taxonomy = {
  ...emptyTaxonomy,
  areas: [
    { id: "lisbon_city", label: "Lisbon (city)", scope: "city" },
    { id: "lisbon_metro", label: "Lisbon metropolitan area", scope: "wider" },
  ],
};
const form = () =>
  testForm({ cityId: "lisbon", city: { ...unknownCity, name: "Lisbon" }, taxonomy: lisbon });
const suggestion = (key: string, value: unknown, kind: Suggestion["kind"] = "field"): Suggestion =>
  ({ key, kind, value, noEvidence: false, citation: null });

describe("a city other than the sample city", () => {
  it("builds answer keys from its own area", () => {
    const area = { taxonomy: lisbon };
    expect(cityArea(area)).toBe("lisbon_city");
    expect(termsKey(area)).toBe("a1.lisbon_city.ipcc_terms");
    expect(factorKey(area)).toBe("d1.lisbon_city.factors");
    expect(riskKey(area)).toBe("e1.lisbon_city.key_risks");
    expect(areaKey(area, "a25", "vulnerable_groups")).toBe("a25.lisbon_city.vulnerable_groups");
  });

  it("uses the generic city area when the service has no areas for the city", () => {
    const area = { taxonomy: { areas: [{ id: "city", label: "City", scope: "city" as const }] } };
    expect(riskKey(area)).toBe("e1.city.key_risks");
  });

  it("takes proposed key risks from its own area and ignores the sample city's", () => {
    const empty = form();
    const draft = applySuggestions(
      empty,
      [
        suggestion("e1.lisbon_city.key_risks", { id: "heat-older" }, "listItem"),
        suggestion("e1.riverton_city.key_risks", { id: "riverton-flood" }, "listItem"),
      ],
      empty,
    );
    expect(draft.keyRisks.map((risk) => risk.id)).toEqual(["heat-older"]);
    expect(draft.answers["e1.lisbon_city.key_risks"]?.value).toEqual([{ id: "heat-older" }]);
  });

  it("publishes its confirmed hazards, groups and key risks, and nothing keyed to the sample city", () => {
    const report = form();
    report.taxonomy = { ...lisbon, groupOptions: [{ id: "older", label: "Older people" }] } as Taxonomy;
    report.keyRisks = [testRisk("heat-older")];
    report.answers = {
      "b12.lisbon_city.hazards": userAnswer(["heat"]),
      "a25.lisbon_city.vulnerable_groups": userAnswer(["older"]),
      "e1.lisbon_city.key_risks": userAnswer(report.keyRisks),
      "b12.riverton_city.hazards": userAnswer(["flood"]),
    };
    const published = publicReportForm(report);
    expect(Object.keys(published.answers).sort()).toEqual([
      "a25.lisbon_city.vulnerable_groups",
      "b12.lisbon_city.hazards",
    ]);
    expect(published.keyRisks.map((risk) => risk.id)).toEqual(["heat-older"]);
  });

  it("shows its supporting data on the results dashboard", () => {
    const results = form();
    results.answers = { "a21.lisbon_city.location": userAnswer("On the Tagus estuary") };
    const location = dashboardSupporting(results).find((section) => section.step === "a21");
    expect(location?.keys).toEqual(["a21.lisbon_city.location", "a21.lisbon_city.natural_features"]);
    expect(location?.added).toBe(true);
  });
});
