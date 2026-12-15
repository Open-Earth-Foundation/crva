import { crvaClient, type Crva } from "./client";
import { calculateSourceCoverage } from "./sources";
import {
  isStep,
  proposedAnswers,
  steps,
  termsKey,
  type Answer,
  type AssessmentData,
  type Factor,
  type Inputs,
  type Level,
  type Risk,
  type Step,
  type Suggestion,
  type Taxonomy,
  type Terms,
} from "./workflow";

type Client = ReturnType<typeof crvaClient>;

export async function result<T>(request: Promise<{ data?: T; response: Response }>): Promise<T> {
  const { data, response } = await request;
  if (!response.ok || data === undefined) {
    throw new Error(`The CRVA service could not complete this request (${response.status}).`);
  }
  return data;
}

export async function loadAssessment(cityId: string, id: string, signal?: AbortSignal) {
  const api = crvaClient(cityId);
  const [crva, taxonomy] = await Promise.all([
    result(api.GET("/crva/{crva_id}", { params: { path: { crva_id: id } }, signal })),
    result(api.GET("/crva/taxonomy", { signal })),
  ]);
  return { crva, taxonomy };
}

export async function loadInputs(api: Client, id: string, signal?: AbortSignal): Promise<Inputs> {
  const options = { params: { path: { crva_id: id } }, signal };
  const [answers, levels, terms, adaptiveFactors, keyRisks, priorities] = await Promise.all([
    result(api.GET("/crva/{crva_id}/answers", options)),
    result(api.GET("/crva/{crva_id}/levels", options)),
    result(api.GET("/crva/{crva_id}/terms", options)),
    result(api.GET("/crva/{crva_id}/adaptive-factors", options)),
    result(api.GET("/crva/{crva_id}/key-risks", options)),
    result(api.GET("/crva/{crva_id}/priority-risks", options)),
  ]);
  return restoreDrafts({
    answers,
    levels,
    terms,
    adaptiveFactors,
    keyRisks,
    priorityRiskIds: priorities.ids,
  });
}

export async function loadWorkspace(cityId: string, crva: Crva, taxonomy: Taxonomy, signal?: AbortSignal) {
  const api = crvaClient(cityId);
  const path = { crva_id: crva.id };
  const options = { params: { path }, signal };
  const clima = crva.mode === "clima" && crva.aiConsent;
  const [saved, documents, rawCoverage, versions] = await Promise.all([
    loadInputs(api, crva.id, signal),
    result(api.GET("/crva/{crva_id}/documents", options)),
    result(api.GET("/crva/{crva_id}/source-coverage", options)),
    result(api.GET("/crva/{crva_id}/versions", options)),
  ]);
  const coverage = calculateSourceCoverage(documents, rawCoverage, taxonomy.essentialSources, crva.mode);
  const canSuggest =
    clima &&
    crva.status !== "ready_to_report" &&
    coverage.validation === "completed" &&
    documents.some((document) => document.latestRun?.status !== "failed");
  const byStep = canSuggest
    ? await Promise.all(
        steps.map((step) =>
          result(
            api.GET("/crva/{crva_id}/suggestions", {
              params: { path, query: { step } },
              signal,
            }),
          ),
        ),
      )
    : [];
  const suggestions = byStep.flatMap((group) => group.items);
  const data: AssessmentData = {
    cityId,
    crva,
    clima,
    taxonomy,
    suggestions,
    documents,
    coverage,
    versions,
    ...applySuggestions(saved, suggestions),
  };
  return { saved, data };
}

export const progressKey = "a1.riverton_city.part_progress";
export const factorKey = "d1.riverton_city.factors";
export const riskKey = "e1.riverton_city.key_risks";
const priorityDraft = "e2.riverton_city.priority_draft";
const levelDraftSuffix = ".level_draft";

/** A cleared list must stay empty, even when the service proposes the same items again. */
export function applySuggestions(saved: Inputs, suggestions: Suggestion[]): Inputs {
  if (!suggestions.length) return saved;
  const drafts = proposedAnswers(suggestions);
  const answers = { ...drafts, ...saved.answers };
  let { adaptiveFactors, keyRisks } = saved;
  if (!adaptiveFactors.length && !saved.answers[factorKey] && Array.isArray(drafts[factorKey]?.value)) {
    adaptiveFactors = drafts[factorKey].value.map(
      ({ description, ...factor }: Factor & { description?: string }) => {
        const key = `d1.${factor.id}.description`;
        if (description && !answers[key]) answers[key] = { ...drafts[factorKey], value: description };
        return { ...factor, hazardIds: factor.hazardIds ?? [] };
      },
    );
  }
  if (!keyRisks.length && !saved.answers[riskKey] && Array.isArray(drafts[riskKey]?.value)) {
    keyRisks = drafts[riskKey].value as Risk[];
  }
  if (drafts[factorKey] && !saved.answers[factorKey])
    answers[factorKey] = { ...drafts[factorKey], value: adaptiveFactors };
  if (drafts[riskKey] && !saved.answers[riskKey]) answers[riskKey] = { ...drafts[riskKey], value: keyRisks };
  let terms = saved.terms;
  const proposed = answers[termsKey];
  if (!terms.mappings.length && Array.isArray(proposed?.value)) {
    const mappings = proposed.value.flatMap((item): Terms["mappings"] => {
      if (!item || typeof item.term !== "string") return [];
      const source = suggestions.find(
        (s) => s.key === termsKey && (s.value as { term?: string } | null)?.term === item.term,
      );
      return [
        {
          term: item.term,
          ipccTerm: item.ipccTerm ?? null,
          kind: "riskConcept",
          status: item.ipccTerm ? "ok" : "choose",
          where: { documentId: source?.citation?.documentId ?? null, page: source?.citation?.page ?? null },
        },
      ];
    });
    if (mappings.length)
      terms = { mappings, confirmed: proposed.confirmed && mappings.every((m) => !!m.ipccTerm) };
  }
  return { ...saved, adaptiveFactors, keyRisks, terms, answers };
}

export function userAnswer(value: unknown, previous?: Answer): Answer {
  return {
    origin: previous?.origin ?? "user",
    confirmed: true,
    edited: !!previous && previous.origin !== "user",
    sourceLink: previous?.sourceLink,
    value,
  };
}

export function changeTerms(inputs: Inputs, terms: Terms): Inputs {
  const prior = inputs.answers[termsKey];
  if (!prior) return { ...inputs, terms };
  const value = terms.mappings.map(({ term, ipccTerm }) => ({ term, ipccTerm }));
  const mapped = { ...prior, value, confirmed: terms.confirmed, edited: false };
  return { ...inputs, terms, answers: { ...inputs.answers, [termsKey]: mapped } };
}

/** The API has no DELETE level and accepts a ranking only once it has five
 * entries. Preserve incomplete input and explicit clears in step-scoped answers. */
export function restoreDrafts<T extends Inputs>(saved: T): T {
  const levels = { ...saved.levels };
  const partial = saved.answers[priorityDraft]?.value;
  const priorityRiskIds = Array.isArray(partial)
    ? partial.filter((id) => saved.keyRisks.some((r) => r.id === id))
    : saved.priorityRiskIds;
  for (const [key, answer] of Object.entries(saved.answers)) {
    if (!key.endsWith(levelDraftSuffix) || !answer.value || typeof answer.value !== "object") continue;
    const draft = answer.value as Level;
    if (typeof draft.value === "string") levels[key.slice(0, -levelDraftSuffix.length)] = draft;
  }
  return { ...saved, levels, priorityRiskIds };
}

export function withLevel(inputs: Inputs, key: string, level: Level): Inputs {
  const draftKey = key + levelDraftSuffix;
  const complete = level.value && (level.value !== "N/A" || level.naReason?.trim());
  const answers =
    complete && !inputs.answers[draftKey]
      ? inputs.answers
      : { ...inputs.answers, [draftKey]: userAnswer(complete ? null : level) };
  return { ...inputs, answers, levels: { ...inputs.levels, [key]: level } };
}

export function withPriorities(inputs: Inputs, ids: string[]): Inputs {
  const answers = { ...inputs.answers, [priorityDraft]: userAnswer(ids.length < 5 ? ids : null) };
  return { ...inputs, answers, priorityRiskIds: ids };
}

/** Save changed slices only. A failed operation can be safely retried using
 * the same snapshot. Key risks must reach the service before their ranking. */
export async function persist(
  api: Client,
  id: string,
  previous: Inputs,
  next: Inputs,
  progress?: Crva["partProgress"],
) {
  const path = { crva_id: id };
  const params = { path };
  const changes = new Map<Step, Record<string, Answer>>();
  for (const [key, answer] of Object.entries(next.answers)) {
    if (previous.answers[key] === answer) continue;
    const step = key.split(".")[0];
    if (!isStep(step)) throw new Error("Cannot save an answer without a valid assessment step.");
    const group = changes.get(step) ?? {};
    group[key] = answer;
    changes.set(step, group);
  }
  // The mock does not calculate partProgress on CRVA summaries. Save one small
  // projection when counts change so the hub needn't load six resources per card.
  if (progress) changes.set("a1", { ...changes.get("a1"), [progressKey]: userAnswer(progress) });
  const writes: Promise<unknown>[] = [];
  if (next.terms !== previous.terms)
    writes.push(result(api.PUT("/crva/{crva_id}/terms", { params, body: next.terms })));
  if (next.adaptiveFactors !== previous.adaptiveFactors) {
    writes.push(result(api.PUT("/crva/{crva_id}/adaptive-factors", { params, body: next.adaptiveFactors })));
  }
  for (const [key, level] of Object.entries(next.levels)) {
    if (previous.levels[key] === level || !level.value || (level.value === "N/A" && !level.naReason?.trim()))
      continue;
    writes.push(
      result(
        api.PUT("/crva/{crva_id}/levels/{key}", {
          params: { path: { ...path, key } },
          body: level,
        }),
      ),
    );
  }
  if (next.keyRisks !== previous.keyRisks) {
    writes.push(result(api.PUT("/crva/{crva_id}/key-risks", { params, body: next.keyRisks })));
  }
  // Wait for every in-flight write, including on failure, before allowing a retry.
  const settled = await Promise.allSettled(writes);
  const failure = settled.find((item) => item.status === "rejected");
  if (failure) throw failure.reason;
  if (next.priorityRiskIds !== previous.priorityRiskIds && next.priorityRiskIds.length >= 5) {
    await result(api.PUT("/crva/{crva_id}/priority-risks", { params, body: { ids: next.priorityRiskIds } }));
  }
  const answers = await Promise.allSettled(
    Array.from(changes, ([step, body]) =>
      result(api.PUT("/crva/{crva_id}/answers", { params: { path, query: { step } }, body })),
    ),
  );
  const failed = answers.find((item) => item.status === "rejected");
  if (failed) throw failed.reason;
}
