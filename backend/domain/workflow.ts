import type { components } from "../../contracts/crva";
import { text } from "./text";

type Crva = components["schemas"]["Crva"];

type Schema = components["schemas"];
export function assessmentMode(crva: Pick<Crva, "mode" | "aiConsent">) {
  return crva.mode === "clima" && crva.aiConsent ? "clima" : "manual";
}

export type Step = NonNullable<Crva["resumeStep"]>;
export type Screen = Step | "sources" | "review" | "dash" | "report" | "report-public" | "report-reviewer" | "gcom" | "submitted";
export type Taxonomy = Schema["Taxonomy"];
export type City = Schema["CityProfile"];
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
  city: City;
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
  return { ...inputs, taxonomy, clima, value: <T>(key: string, fallback: T) => (inputs.answers[key]?.value ?? fallback) as T };
}

type WithAreas = { taxonomy: Pick<Taxonomy, "areas"> };

/** The city's own area: the `{area}` in answer keys such as `a1.{area}.description`. */
export function cityArea({ taxonomy }: WithAreas): string {
  return taxonomy.areas.find((area) => area.scope === "city")?.id ?? "city";
}

export function areaKey(form: WithAreas, step: Step, field: string): string {
  return `${step}.${cityArea(form)}.${field}`;
}

export const termsKey = (form: WithAreas) => areaKey(form, "a1", "ipcc_terms");
export const factorKey = (form: WithAreas) => areaKey(form, "d1", "factors");
export const riskKey = (form: WithAreas) => areaKey(form, "e1", "key_risks");

export const parts = [
  { id: "A", steps: ["a1", "a21", "a22", "a23", "a24", "a25"] }, { id: "B", steps: ["b11", "b12", "b21", "b22"] },
  { id: "C", steps: ["c11", "c12", "c13", "c21", "c22", "c23"] }, { id: "D", steps: ["d1"] },
  { id: "E", steps: ["e1", "e2"] },
] as const satisfies readonly { id: string; steps: readonly Step[] }[];

export const partTitle = (id: (typeof parts)[number]["id"]) => text(`part-${id}`);
export const stepName = (step: Step) => text(`step-${step}`);
export const steps = parts.flatMap<Step>((part) => part.steps);
export const optionalSteps = new Set<Step>(["a21", "a23", "b11", "b21", "c13", "c23"]);
export const required = (step: Step) => !optionalSteps.has(step);
export const isStep = (value: string): value is Step => (steps as string[]).includes(value);
export function isScreen(value: string): value is Screen {
  return isStep(value) || ["sources", "review", "dash", "report", "report-reviewer", "report-public", "gcom", "submitted"].includes(value);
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
      origin: citation?.kind === "provided" ? "city" : "aiDraft", confirmed: false, edited: false,
      sourceLink: citation?.documentId ?? citation?.label,
    };
  }
  return drafts;
}
