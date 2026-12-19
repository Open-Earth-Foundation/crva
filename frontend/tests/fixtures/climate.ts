import { testForm, emptyTaxonomy } from "../form";
import { type Answer, type AssessmentForm, type Taxonomy } from "@domain/workflow";

const taxonomy = {
  ...emptyTaxonomy,
  hazards: [{ id: "extreme_heat", label: "Extreme Heat" }, { id: "river_flood", label: "River Flood" }],
  groupOptions: [{ id: "older_people", label: "Older people" }],
  keySectors: [
    {
      id: "critical_infrastructure", label: "Critical Infrastructure & Services",
      subSectors: [{ id: "energy", label: "Energy Infrastructure & Systems" }],
    },
  ],
  levels: [
    { id: "dont_know", label: "Don’t know", description: "More evidence is needed." },
    { id: "low", label: "Low", description: "Small effects." },
    { id: "high", label: "High", description: "Serious harm." },
  ],
  scenarios: [
    { id: "low", label: "Low · SSP1-2.6" }, { id: "medium", label: "Medium · SSP2-4.5" },
    { id: "high", label: "High · SSP5-8.5" },
  ],
  timescales: [{ id: "dont_know", label: "Don’t know" }, { id: "2030s", label: "2030s" }, { id: "2040s", label: "2040s" }],
} as Taxonomy;
export const answer = (value: unknown): Answer => ({ value, origin: "city", confirmed: true, edited: true });
export const inputs: Record<string, Answer> = {
  "b12.riverton_city.hazards": answer(["extreme_heat", "river_flood"]),
  "a25.riverton_city.vulnerable_groups": answer(["older_people"]),
  "a24.riverton_city.key_sectors": answer([{ keySector: "critical_infrastructure", subSectors: ["energy"] }]),
};

export function makeForm(overrides: Partial<AssessmentForm> = {}): AssessmentForm {
  return testForm({ step: "c11", cityId: "city-1", taxonomy, answers: { ...inputs }, ...overrides });
}
