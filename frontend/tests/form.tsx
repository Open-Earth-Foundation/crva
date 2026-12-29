import { fireEvent, render, screen } from "@testing-library/react";
import { useState, type ComponentType } from "react";
import { vi } from "vitest";
import { userAnswer } from "@domain/answers";
import { reassessRiskChanges } from "@domain/priorities-model";
import { proposedAnswers, type AssessmentForm, type City, type Risk, type Taxonomy } from "@domain/workflow";

export const emptyTaxonomy: Taxonomy = {
  areas: [{ id: "riverton_city", label: "Riverton (city)", scope: "city" }], essentialSources: [], factorCategories: [], hazards: [], languages: [], levels: [], licences: [],
  scenarios: [], timescales: [], featureEffects: [], featureTypes: [], ipccTerms: [], groupOptions: [], keySectors: [],
};

/** The sample city, as the service returns it. */
export const city: City = {
  name: "Riverton",
  boundary: "The assessment covers the City of Riverton (187 km²), using the official administrative boundary.",
  population: { value: 342000, year: 2022 },
  providedSources: [
    { n: 1, title: "City boundary", publisher: "National mapping agency", year: 2024 },
    { n: 2, title: "Population census", publisher: "National Statistics Office", year: 2022 },
  ],
};
/** What the service returns for a city it has no data about. */
export const unknownCity: City = { name: null, boundary: null, population: null, providedSources: [] };

export const testRisk = (id: string, patch: Partial<Risk> = {}): Risk => ({
  id, name: id, hazardId: "heat", groupIds: ["older"], sectorIds: [], basisCells: [], cascading: false,
  linkedRiskIds: [], expertNote: null, previousAssessments: [], ...patch,
});

export function testForm(options: Partial<AssessmentForm> = {}): AssessmentForm {
  const { step = "e2", clima = false, cityId = "riverton" } = options;
  const form: AssessmentForm = {
    step, cityId, city, clima, taxonomy: emptyTaxonomy, suggestions: [], documents: [], versions: [],
    crva: {
      id: "crva-1", cityId, title: "Riverton CRVA 2026", mode: clima ? "clima" : "manual", aiConsent: clima,
      status: options.versions?.length ? "generated" : "draft", resumeStep: step,
      partProgress: {}, changedSinceVersion: [], createdAt: "2026-12-15T12:00:00Z",
    },
    coverage: { total: 13, covered: 0, rows: [], validation: "idle" },
    answers: {}, levels: {}, adaptiveFactors: [], keyRisks: [], priorityRiskIds: [], terms: { mappings: [], confirmed: false },
    set: vi.fn((key, value) => { form.answers[key] = userAnswer(value, form.answers[key]); }),
    setLevel: vi.fn((key, level) => { form.levels[key] = level; }),
    setFactors: vi.fn((factors) => { form.adaptiveFactors = factors; }),
    setRisks: vi.fn((risks) => { form.keyRisks = risks; }),
    setPriorities: vi.fn((ids) => { form.priorityRiskIds = ids; }),
    setSource: vi.fn(), setTerms: vi.fn((terms) => { form.terms = terms; }), confirm: vi.fn(), go: vi.fn(),
    ...options,
    value: <T,>(key: string, fallback: T) => {
      const draft = form.clima && !Object.hasOwn(form.answers, key) ? proposedAnswers(form.suggestions)[key] : undefined;
      return ((form.answers[key] ?? draft)?.value ?? fallback) as T;
    },
  };
  return form;
}

export function renderForm(Step: ComponentType<{ form: AssessmentForm }>, initial: AssessmentForm) {
  let latest = initial;
  function Harness() {
    const [state, update] = useState(initial);
    const patch = (change: Partial<AssessmentForm>) => update(prev => ({ ...prev, ...change }));
    const answer = (key: string, value: unknown, sourceLink?: string) =>
      update(prev => {
        const old = prev.answers[key];
        const next = sourceLink === undefined ? userAnswer(value, old) : { ...(old ?? userAnswer(null)), sourceLink };
        return { ...prev, answers: { ...prev.answers, [key]: next } };
      });
    latest = testForm({
      ...state,
      set: answer, setSource: (key, source) => answer(key, null, source),
      setTerms: terms => patch({ terms }), setFactors: adaptiveFactors => patch({ adaptiveFactors }),
      setPriorities: priorityRiskIds => patch({ priorityRiskIds }),
      setRisks: risks => update(prev => ({ ...prev, ...reassessRiskChanges(prev, risks) })),
      setLevel: (key, level) => update(prev => ({ ...prev, levels: { ...prev.levels, [key]: level } })),
    });
    return <Step form={latest} />;
  }
  render(<Harness />);
  return () => latest;
}

/** Types one character at a time after whatever the field shows, as a keyboard does. */
export function typeKeys(label: string, text: string) {
  for (const key of text) {
    const field = screen.getByLabelText<HTMLInputElement>(label);
    fireEvent.change(field, { target: { value: field.value + key } });
  }
}

/** Choose an option of a GDS Select the way a user does: open it, point at the option, click it.
 * Base UI ignores a click on an option the pointer has not moved over, as when a press opens the list. */
export async function choose(field: HTMLElement, option: string | RegExp) {
  fireEvent.click(field);
  const target = await screen.findByRole("option", { name: option });
  fireEvent.pointerMove(target);
  fireEvent.mouseMove(target);
  fireEvent.click(target);
}
