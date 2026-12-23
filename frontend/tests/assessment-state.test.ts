import { afterEach, expect, it, vi } from "vitest";
import { applySuggestions, changeFactors, changeTerms, userAnswer } from "@domain/answers";
import { termsKey, type Factor, type Inputs, type Level, type Suggestion, type VersionBundle } from "@domain/workflow";
import { persist } from "@/api/assessment-api";
import { crvaClient } from "@/api/client";
import { versionValues } from "@domain/version-data";
import { testForm, testRisk } from "./form";
import { documentFixture } from "./fixtures/source";

const empty = testForm();
const crva = empty.crva;
const rating = "b12.heat.likelihood";
const save = (previous: Inputs, next: Inputs) => persist(crvaClient(crva.cityId), crva.id, previous, next);
const suggestion = (key: string, value: unknown, kind: Suggestion["kind"] = "field"): Suggestion =>
  ({ key, kind, value, noEvidence: false, citation: null });

function captureWrites() {
  const requests: Request[] = [];
  vi.spyOn(globalThis, "fetch").mockImplementation(async (input) => {
    const request = input as Request;
    requests.push(request);
    return request.method === "DELETE" ? new Response(null, { status: 204 }) : Response.json({});
  });
  return { requests, calls: () => requests.map((r) => `${r.method} ${r.url.split(`/crva/${crva.id}/`)[1]}`) };
}
afterEach(() => vi.restoreAllMocks());

it("keeps term corrections and explicit removals when suggestions reload", () => {
  const key = termsKey(empty);
  const source = suggestion(key, { term: "Threat", ipccTerm: "hazard" }, "listItem");
  source.citation = {
    kind: "document", page: 12, documentId: "doc", pageEnd: null, documentVersion: 1, evidenceId: null,
    label: "Plan", quote: "Threat",
  };
  const draft = applySuggestions(empty, [source], empty);
  expect(draft.terms).toMatchObject({ confirmed: false, mappings: [{ where: { documentId: "doc", page: 12 } }] });
  for (const mappings of [[{ ...draft.terms.mappings[0], ipccTerm: "risk" }], []]) {
    const terms = { confirmed: true, mappings };
    const saved = changeTerms(draft, terms, empty);
    expect(applySuggestions(saved, [source], empty).terms).toEqual(terms);
    expect(saved.answers[key]).toMatchObject({ confirmed: true, value: mappings.map(({ term, ipccTerm }) => ({ term, ipccTerm })) });
  }
});

it("proposes risks without rating, ranking or overwriting city decisions", () => {
  const key = "e1.riverton_city.key_risks", description = "a1.riverton_city.description";
  const suggestions = [
    suggestion(key, { id: "one" }, "listItem"), suggestion("e2.riverton_city.priority_risks", ["one"]),
    suggestion(rating, "high", "evidence"), suggestion(description, "Proposal"),
  ];
  const draft = applySuggestions(empty, suggestions, empty);
  expect(draft.keyRisks).toHaveLength(1);
  expect(draft.priorityRiskIds).toEqual([]);
  expect(draft.answers[rating]).toBeUndefined();
  expect(draft.levels).toEqual({});
  const answers = { [key]: userAnswer([]), [description]: userAnswer("Checked") };
  expect(applySuggestions({ ...empty, answers }, suggestions, empty)).toMatchObject({ answers, keyRisks: [] });
});

it("removes a factor with its answers and rating, and does not propose them again", () => {
  const factor = (id: string): Factor => ({ id, name: id, categoryId: "service", effect: "helps", hazardIds: [] });
  const kept = "d1.kept.description", gone = "d1.gone.description";
  const before = {
    ...empty, adaptiveFactors: [factor("kept"), factor("gone")],
    answers: { [kept]: userAnswer("Stays"), [gone]: userAnswer("Leaves") },
    levels: { "d1.kept.strength": { value: "high" }, "d1.gone.strength": { value: "low" } },
  };
  const after = changeFactors(before, [factor("kept")], empty);
  expect(after.levels).toEqual({ "d1.kept.strength": { value: "high" } });
  expect(after.answers[gone]).toBeUndefined();
  const proposals = [suggestion("d1.riverton_city.factors", factor("gone"), "listItem"), suggestion(gone, "Proposed")];
  expect(applySuggestions(after, proposals, empty).answers[gone]).toBeUndefined();
  expect(applySuggestions(after, proposals, empty).answers[kept].value).toBe("Stays");
});

it.each<[string, Level | undefined, string]>([
  ["a cleared level", undefined, "DELETE"], ["a level without a choice", { value: "", reason: "Only a reason" }, "DELETE"],
  ["N/A without its reason", { value: "N/A", naReason: " " }, "DELETE"],
  ["N/A with its reason", { value: "N/A", naReason: "No coast" }, "PUT"], ["a changed level", { value: "low" }, "PUT"],
])("saves %s on the server, never as a hidden draft", async (_, level, method) => {
  const { calls } = captureWrites();
  await save({ ...empty, levels: { [rating]: { value: "high" } } }, { ...empty, levels: level ? { [rating]: level } : {} });
  expect(calls()).toEqual([`${method} levels/${rating}`]);
});

it("reports a level the server could not clear, so the change is saved again", async () => {
  vi.spyOn(globalThis, "fetch").mockResolvedValue(new Response(null, { status: 503 }));
  await expect(save({ ...empty, levels: { [rating]: { value: "high" } } }, { ...empty, levels: {} })).rejects.toThrow("503");
});

it("saves a ranking of any length after its risks, and answers by step", async () => {
  const { requests, calls } = captureWrites();
  const keyRisks = ["one", "two", "three"].map((id) => testRisk(id));
  const answers = { "e2.two.why_it_matters": userAnswer("First"), "a1.riverton_city.description": userAnswer("City") };
  await save(empty, { ...empty, keyRisks, priorityRiskIds: ["two", "one"], answers });
  expect(calls().slice(0, 2)).toEqual(["PUT key-risks", "PUT priority-risks"]);
  expect(calls().slice(2).sort()).toEqual(["PUT answers?step=a1", "PUT answers?step=e2"]);
  expect(await requests[1].json()).toEqual({ ids: ["two", "one"] });
});

it("shows a version as it was frozen, without working data", () => {
  const document = documentFixture();
  const risk = testRisk("heat");
  const history = [{
    risk: { name: "Old", hazardId: "flood", sectorIds: [], groupIds: [], basisCells: [], expertNote: null }, answers: {},
  }];
  const bundle: VersionBundle = {
    ...empty, createdAt: crva.createdAt, version: 1, readyAt: null, unconfirmed: [], crva,
    sources: { documents: [document], coverage: empty.coverage }, keyRisks: [{ ...risk, previousAssessments: history }],
    answers: { "c13.riverton_city.district_map": userAnswer({}), "a1.riverton_city.description": userAnswer("Frozen") },
  };
  const snapshot = versionValues(bundle, "generated", empty.taxonomy);
  expect(snapshot.crva).toMatchObject({ title: crva.title, status: "generated" });
  expect(snapshot.documents).toEqual([document]);
  expect(snapshot.city).toEqual(empty.city);
  expect(Object.keys(snapshot.answers)).toEqual(["a1.riverton_city.description"]);
  expect(snapshot.keyRisks).toEqual([risk]);
});
