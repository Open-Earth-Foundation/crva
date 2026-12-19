import { testForm, emptyTaxonomy } from "../form";
import { type Answer, type AssessmentForm, type Risk, type Taxonomy, type Version } from "@domain/workflow";

export const answer = (value: unknown): Answer => ({ value, confirmed: true, edited: false, origin: "user" });
const taxonomy: Taxonomy = {
  ...emptyTaxonomy, hazards: [{ id: "heat", label: "Extreme Heat" }, { id: "flood", label: "River Flood" }],
  groupOptions: [{ id: "older", label: "Older people" }],
  keySectors: [{ id: "infrastructure", label: "Infrastructure", subSectors: [{ id: "energy", label: "Energy" }] }],
  levels: ["very_low", "low", "medium", "high", "very_high", "dont_know"].map((id) => ({
    id, label: id.replaceAll("_", " "), description: "",
  })),
  factorCategories: [{ id: "government", label: "Governmental" }],
};
const risk = (id: string, name: string, patch: Partial<Risk> = {}): Risk => ({
  id, name, hazardId: "heat", groupIds: ["older"], sectorIds: [], basisCells: [], cascading: false,
  linkedRiskIds: [], expertNote: null, ...patch,
});
export const currentVersion: Version = { version: 2, createdAt: "2026-12-15T12:00:00Z", readyAt: null, unconfirmed: [] };

export function makeForm(patch: Partial<AssessmentForm> = {}): AssessmentForm {
  return testForm({
    taxonomy,
    answers: {
      "b12.riverton_city.hazards": answer(["heat", "flood"]),
      "a25.riverton_city.vulnerable_groups": answer(["older"]),
      "a24.riverton_city.key_sectors": answer([{ keySector: "infrastructure", subSectors: ["energy"] }]),
      "a22.riverton_city.gender": answer({ women: 52, men: 48, year: 2022 }),
      "a22.riverton_city.age_profile": answer({ year: 2022, bands: [{ band: "0–14", percent: 18 }, { band: "65+", percent: 22 }] }),
      "a22.riverton_city.life_expectancy": answer({ women: 82, men: 76, average: 79 }),
      "e1.older-risk.description": answer("Older residents are more exposed to extreme temperatures."),
      "e2.older-risk.why_it_matters": answer("Protect older residents."),
    },
    levels: {
      "b12.heat.likelihood": { value: "high", reason: "Hot summers", confidence: "high" },
      "b22.medium.heat.likelihood": { value: "very_high", reason: "More very hot days", confidence: "medium" },
      "b12.flood.likelihood": { value: "dont_know" },
      "c11.heat.older.impact": { value: "medium", reason: "Hospital visits", confidence: "low" },
      "c21.medium.heat.older.impact": { value: "high", reason: "More hospital visits" },
      "c12.heat.energy.impact": { value: "low" }, "c22.medium.heat.energy.impact": { value: "very_high" },
      "c12.flood.energy.impact": { value: "N/A", naReason: "Outside the flood zone" },
      "e1.older-risk.today": { value: "low", reason: "The city’s own risk judgement" },
      "e1.older-risk.in_2050": { value: "high" }, "e1.power-risk.today": { value: "medium" },
      "e1.power-risk.in_2050": { value: "very_high" },
    },
    documents: [], coverage: { total: 13, covered: 2, rows: [], validation: "completed" },
    keyRisks: [
      risk("older-risk", "Heat illness among older residents"),
      risk("power-risk", "Heat power cuts", { groupIds: [], sectorIds: ["energy"] }),
      risk("flood-risk", "Flooded substations", { hazardId: "flood", groupIds: [], sectorIds: ["energy"] }),
    ],
    priorityRiskIds: ["older-risk"], adaptiveFactors: [], terms: { confirmed: false, mappings: [] },
    suggestions: [],
    versions: [currentVersion, { ...currentVersion, version: 1, createdAt: "2026-12-01T12:00:00Z" }], ...patch,
  });
}
