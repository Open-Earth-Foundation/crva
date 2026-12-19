import { render } from "@testing-library/react";
import { useState, type ComponentType } from "react";
import { vi } from "vitest";
import { userAnswer } from "@domain/answers";
import { reassessRiskChanges } from "@domain/priorities-model";
import { proposedAnswers, type AssessmentForm, type Taxonomy } from "@domain/workflow";

export const emptyTaxonomy: Taxonomy = {
  areas: [], essentialSources: [], factorCategories: [], hazards: [], languages: [], levels: [], licences: [],
  scenarios: [], timescales: [], featureEffects: [], featureTypes: [], ipccTerms: [], groupOptions: [], keySectors: [],
};

export function testForm(options: Partial<AssessmentForm> = {}): AssessmentForm {
  const { step = "e2", clima = false, cityId = "riverton" } = options;
  const form: AssessmentForm = {
    step, cityId, clima, taxonomy: emptyTaxonomy, suggestions: [], documents: [], versions: [],
    crva: {
      id: "crva-1", cityId, title: "Riverton CRVA 2026", mode: clima ? "clima" : "manual", aiConsent: clima,
      status: options.versions?.length ? "generated" : "draft", resumeStep: step,
      partProgress: {}, createdAt: "2026-12-15T12:00:00Z",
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
