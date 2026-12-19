import { testForm, emptyTaxonomy } from "../form";
import { type AssessmentForm, type Step } from "@domain/workflow";

const taxonomy: AssessmentForm["taxonomy"] = {
  ...emptyTaxonomy, featureTypes: [{ id: "river", label: "River" }],
  featureEffects: [{ id: "both", label: "Both" }],
  ipccTerms: [{ id: "hazard", label: "Hazard" }, { id: "river_flood", label: "River Flood" }, { id: "risk", label: "Risk" }],
  groupOptions: [{ id: "older_people", label: "Older people (65+)" }, { id: "people_in_poverty", label: "People in poverty" }],
  keySectors: [
    {
      id: "critical_infrastructure", label: "Critical Infrastructure & Services",
      subSectors: [{ id: "energy", label: "Energy Infrastructure & Systems" }, { id: "transport", label: "Transport Infrastructure" }],
    },
    { id: "public_social_services", label: "Essential Public & Social Services", subSectors: [{ id: "healthcare", label: "Healthcare" }] },
  ],
};

export function makeForm(step: Step, overrides: Partial<AssessmentForm> = {}): AssessmentForm {
  return testForm({ step, taxonomy, ...overrides });
}
