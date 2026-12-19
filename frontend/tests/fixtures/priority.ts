import { testForm, emptyTaxonomy } from "../form";
import type { Answer, AssessmentForm, Risk, Taxonomy } from "@domain/workflow";

const taxonomy = {
  ...emptyTaxonomy,
  hazards: [
    { id: "extreme_heat", label: "Extreme Heat" }, { id: "river_flood", label: "River Flood" },
    { id: "pluvial_flood", label: "Pluvial / Surface Flood" },
  ],
  groupOptions: [
    { id: "older_people", label: "Older people" }, { id: "people_in_poverty", label: "People in poverty" },
    { id: "informal_workers", label: "Informal workers" },
  ],
  keySectors: [
    {
      id: "critical_infrastructure", label: "Critical infrastructure",
      subSectors: [{ id: "energy", label: "Energy" }, { id: "transport", label: "Transport" }],
    },
  ],
  factorCategories: [
    { id: "service", label: "Services" }, { id: "physical_environmental", label: "Physical & environmental" },
    { id: "governmental", label: "Government" }, { id: "socio_economic", label: "Social & economic" },
  ],
  levels: [
    { id: "low", label: "Low", description: "Small effects." },
    { id: "medium", label: "Medium", description: "Local disruption." },
    { id: "high", label: "High", description: "Serious harm." },
  ],
} as Taxonomy;
export const answer = (value: unknown): Answer => ({ value, origin: "user", confirmed: true, edited: true });
export const risks: Risk[] = Array.from({ length: 5 }, (_, i) => ({
  id: `risk_${i + 1}`, name: `Risk ${i + 1}`, hazardId: "extreme_heat", groupIds: ["older_people"], sectorIds: [],
  basisCells: [], cascading: false, linkedRiskIds: [],
}));

export function makeForm(overrides: Partial<AssessmentForm> = {}) {
  return testForm({
    taxonomy, keyRisks: risks,
    answers: {
      "b12.riverton_city.hazards": answer(["extreme_heat", "river_flood"]),
      "a25.riverton_city.vulnerable_groups": answer(["older_people"]),
      "a24.riverton_city.key_sectors": answer([{ keySector: "critical_infrastructure", subSectors: ["energy"] }]),
    },
    ...overrides,
  });
}
