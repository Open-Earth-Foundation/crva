import taxonomy from "../../../backend/app/mock/fixtures/riverton/taxonomy.json";
import type { AssessmentForm, Step, Taxonomy } from "@domain/workflow";
import { testForm } from "../form";

export function makeForm(step: Step, overrides: Partial<AssessmentForm> = {}) {
  return testForm({ step, taxonomy: taxonomy as Taxonomy, ...overrides });
}
