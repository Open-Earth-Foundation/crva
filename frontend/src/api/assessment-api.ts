import { applySuggestions, progressKey, restoreDrafts, userAnswer } from "@domain/answers";
import { crvaClient, type Crva } from "./client";
import { calculateSourceCoverage } from "@domain/sources";
import {
  assessmentMode,
  isStep,
  steps,
  type Answer,
  type AssessmentData,
  type Inputs,
  type Step,
  type Taxonomy,
} from "@domain/workflow";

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
  const clima = assessmentMode(crva) === "clima";
  const [saved, documents, rawCoverage, versions] = await Promise.all([
    loadInputs(api, crva.id, signal),
    result(api.GET("/crva/{crva_id}/documents", options)),
    result(api.GET("/crva/{crva_id}/source-coverage", options)),
    result(api.GET("/crva/{crva_id}/versions", options)),
  ]);
  const coverage = calculateSourceCoverage(documents, rawCoverage, taxonomy.essentialSources, assessmentMode(crva));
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
