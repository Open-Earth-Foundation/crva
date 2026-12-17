import type { components } from "../../contracts/crva";

type Crva = components["schemas"]["Crva"];

type Schema = components["schemas"];
export function assessmentMode(crva: Pick<Crva, "mode" | "aiConsent">) {
  return crva.mode === "clima" && crva.aiConsent ? "clima" : "manual";
}

export const RIVERTON_POPULATION = 342_000;
export const termsKey = "a1.riverton_city.ipcc_terms";
export type Step = NonNullable<Crva["resumeStep"]>;
export type Screen =
  | Step
  | "sources"
  | "review"
  | "dash"
  | "report"
  | "report-public"
  | "report-reviewer"
  | "gcom"
  | "submitted";
export type Taxonomy = Schema["Taxonomy"];
export type SourceDocument = Schema["Document"];
export type SourceCoverage = Schema["SourceCoverage"];
export type Suggestion = Schema["SuggestionItem"];
export type Answer = Schema["Answer"];
export type Level = Schema["LevelSet"];
export type Terms = Schema["TermsSave"];
export type Factor = Schema["AdaptiveFactor"];
export type Risk = Schema["KeyRisk"];
export type Version = Schema["CrvaVersion"];
export type VersionBundle = Schema["CrvaVersionBundle"];

export interface Inputs {
  answers: Record<string, Answer>;
  levels: Record<string, Level>;
  terms: Terms;
  adaptiveFactors: Factor[];
  keyRisks: Risk[];
  priorityRiskIds: string[];
}

export interface AssessmentData extends Inputs {
  cityId: string;
  crva: Crva;
  clima: boolean;
  taxonomy: Taxonomy;
  suggestions: Suggestion[];
  documents: SourceDocument[];
  coverage: SourceCoverage;
  versions: Version[];
}

export interface AssessmentForm extends AssessmentData {
  step: Step;
  value: <T>(key: string, fallback: T) => T;
  set: (key: string, value: unknown) => void;
  confirm: (key: string) => void;
  setSource: (key: string, reference: string) => void;
  setLevel: (key: string, value: Level) => void;
  setTerms: (value: Terms) => void;
  setFactors: (value: Factor[]) => void;
  setRisks: (value: Risk[]) => void;
  setPriorities: (value: string[]) => void;
  impactKey?: string;
  go: (screen: Screen, impactKey?: string) => void;
}

export type AssessmentState = Inputs & Pick<AssessmentForm, "value" | "taxonomy" | "clima">;

export function assessmentState(inputs: Inputs, taxonomy: Taxonomy, clima: boolean): AssessmentState {
  return {
    ...inputs,
    taxonomy,
    clima,
    value: <T>(key: string, fallback: T) => (inputs.answers[key]?.value ?? fallback) as T,
  };
}

export const parts = [
  { id: "A", title: "City context", steps: ["a1", "a21", "a22", "a23", "a24", "a25"] },
  { id: "B", title: "Climate hazards", steps: ["b11", "b12", "b21", "b22"] },
  { id: "C", title: "Climate impacts", steps: ["c11", "c12", "c13", "c21", "c22", "c23"] },
  { id: "D", title: "Ability to adapt", steps: ["d1"] },
  { id: "E", title: "Priority risks", steps: ["e1", "e2"] },
] as const satisfies readonly { id: string; title: string; steps: readonly Step[] }[];

export const stepNames: Record<Step, string> = {
  a1: "Baseline",
  a21: "Location",
  a22: "Population",
  a23: "Socio-economic",
  a24: "Sectors & services",
  a25: "Vulnerable groups",
  b11: "Temperature & rain",
  b12: "Hazards today",
  b21: "Future climate",
  b22: "Future hazards",
  c11: "Today · groups",
  c12: "Today · sectors",
  c13: "Most affected areas",
  c21: "2050 · groups",
  c22: "2050 · sectors",
  c23: "Most affected areas 2050",
  d1: "Enabling & inhibiting factors",
  e1: "Key risks",
  e2: "Priority risks",
};
export const steps = parts.flatMap<Step>((part) => part.steps);
export const optionalSteps = new Set<Step>(["a21", "a23", "b11", "b21", "c13", "c23"]);
export const required = (step: Step) => !optionalSteps.has(step);
export const isStep = (value: string): value is Step => Object.hasOwn(stepNames, value);
export function isScreen(value: string): value is Screen {
  return (
    isStep(value) ||
    ["sources", "review", "dash", "report", "report-reviewer", "report-public", "gcom", "submitted"].includes(
      value,
    )
  );
}

export function adjacent(step: Step) {
  const index = steps.indexOf(step);
  return {
    previous: steps.slice(0, index).reverse().find(required) ?? "sources",
    next: steps.slice(index + 1).find(required) ?? "review",
  } as const;
}

/** Fold repeated list items into a single proposed answer. Evidence can explain a
 * rating, but never supplies a value for it. */
export function proposedAnswers(suggestions: Suggestion[]) {
  const drafts: Record<string, Answer> = {};
  for (const { key, kind, value, citation, noEvidence } of suggestions) {
    if (kind === "evidence" || noEvidence || value == null) continue;
    const items = drafts[key]?.value;
    drafts[key] = {
      value: kind === "listItem" ? [...(Array.isArray(items) ? items : []), value] : value,
      origin: citation?.kind === "provided" ? "city" : "aiDraft",
      confirmed: false,
      edited: false,
      sourceLink: citation?.label,
    };
  }
  return drafts;
}
