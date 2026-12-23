import { applySuggestions } from "@domain/answers";
import { CrvaApiError, crvaClient, errorDetail, result, type Crva } from "./client";
import { calculateSourceCoverage } from "@domain/sources";
import {
  assessmentMode, isStep, steps, type Answer, type AssessmentData, type City, type Inputs, type Level, type Step, type Taxonomy,
} from "@domain/workflow";

type Client = ReturnType<typeof crvaClient>;

export async function loadAssessment(cityId: string, id: string, signal?: AbortSignal) {
  const api = crvaClient(cityId);
  const [crva, taxonomy, city] = await Promise.all([
    result(api.GET("/crva/{crva_id}", { params: { path: { crva_id: id } }, signal })),
    result(api.GET("/crva/taxonomy", { signal })), result(api.GET("/crva/city", { signal })),
  ]);
  return { crva, taxonomy, city };
}

export async function loadInputs(api: Client, id: string, signal?: AbortSignal): Promise<Inputs> {
  const options = { params: { path: { crva_id: id } }, signal };
  const [answers, levels, terms, adaptiveFactors, keyRisks, priorities] = await Promise.all([
    result(api.GET("/crva/{crva_id}/answers", options)), result(api.GET("/crva/{crva_id}/levels", options)),
    result(api.GET("/crva/{crva_id}/terms", options)),
    result(api.GET("/crva/{crva_id}/adaptive-factors", options)),
    result(api.GET("/crva/{crva_id}/key-risks", options)),
    result(api.GET("/crva/{crva_id}/priority-risks", options)),
  ]);
  return { answers, levels, terms, adaptiveFactors, keyRisks, priorityRiskIds: priorities.ids };
}

export async function loadWorkspace(cityId: string, crva: Crva, taxonomy: Taxonomy, city: City, signal?: AbortSignal) {
  const api = crvaClient(cityId);
  const path = { crva_id: crva.id };
  const options = { params: { path }, signal };
  const clima = assessmentMode(crva) === "clima";
  const [saved, documents, checked, versions] = await Promise.all([
    loadInputs(api, crva.id, signal), result(api.GET("/crva/{crva_id}/documents", options)),
    result(api.GET("/crva/{crva_id}/source-coverage", options)), result(api.GET("/crva/{crva_id}/versions", options)),
  ]);
  const coverage = calculateSourceCoverage(documents, checked, taxonomy.essentialSources, assessmentMode(crva));
  const canSuggest =
    clima && crva.status !== "ready_to_report" && coverage.validation === "completed" &&
    documents.some((document) => document.latestRun?.status !== "failed");
  const byStep = canSuggest
    ? await Promise.all(steps.map((step) => result(api.GET("/crva/{crva_id}/suggestions", { params: { path, query: { step } }, signal }))))
    : [];
  const suggestions = byStep.flatMap((group) => group.items);
  const data: AssessmentData = {
    cityId, city, crva, clima, taxonomy, suggestions, documents, coverage, versions,
    ...applySuggestions(saved, suggestions, { taxonomy }),
  };
  return { saved, data };
}

// A retry must wait for all in-flight writes, even when one has failed.
async function finishWrites(writes: Promise<unknown>[]) {
  const settled = await Promise.allSettled(writes);
  const failure = settled.find((item) => item.status === "rejected");
  if (failure) throw failure.reason;
}

async function saveLevel(api: Client, id: string, key: string, level: Level | undefined) {
  const params = { path: { crva_id: id, key } };
  // The service stores a level only once it is chosen, and N/A only with its reason.
  if (level?.value && (level.value !== "N/A" || level.naReason?.trim()))
    return result(api.PUT("/crva/{crva_id}/levels/{key}", { params, body: level }));
  const { response, error } = await api.DELETE("/crva/{crva_id}/levels/{key}", { params });
  if (!response.ok) throw new CrvaApiError(response.status, errorDetail(error));
}

/** Save changed slices only. A failed operation can be safely retried using
 * the same snapshot. Key risks must reach the service before their ranking. */
export async function persist(api: Client, id: string, previous: Inputs, next: Inputs) {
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
  const writes: Promise<unknown>[] = [];
  if (next.terms !== previous.terms)
    writes.push(result(api.PUT("/crva/{crva_id}/terms", { params, body: next.terms })));
  if (next.adaptiveFactors !== previous.adaptiveFactors) {
    writes.push(result(api.PUT("/crva/{crva_id}/adaptive-factors", { params, body: next.adaptiveFactors })));
  }
  for (const key of new Set([...Object.keys(previous.levels), ...Object.keys(next.levels)])) {
    if (previous.levels[key] !== next.levels[key]) writes.push(saveLevel(api, id, key, next.levels[key]));
  }
  if (next.keyRisks !== previous.keyRisks) {
    writes.push(result(api.PUT("/crva/{crva_id}/key-risks", { params, body: next.keyRisks })));
  }
  await finishWrites(writes);
  if (next.priorityRiskIds !== previous.priorityRiskIds) {
    await result(api.PUT("/crva/{crva_id}/priority-risks", { params, body: { ids: next.priorityRiskIds } }));
  }
  await finishWrites(
    Array.from(changes, ([step, body]) => result(api.PUT("/crva/{crva_id}/answers", { params: { path, query: { step } }, body }))),
  );
}
