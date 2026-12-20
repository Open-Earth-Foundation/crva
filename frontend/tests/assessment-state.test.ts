import { afterEach, expect, it, vi } from "vitest";
import { applySuggestions, changeTerms, progressKey, restoreDrafts, userAnswer, withLevel, withPriorities } from "@domain/answers";
import { termsKey, type Suggestion, type VersionBundle } from "@domain/workflow";
import { persist } from "@/api/assessment-api";
import { crvaClient } from "@/api/client";
import { generateVersion } from "@/api/versions";
import { versionValues } from "@domain/version-data";
import { testForm } from "./form";
import { documentFixture } from "./fixtures/source";

const empty = testForm();
const city = empty.crva;
const rating = "b12.heat.likelihood";
const api = () => crvaClient(city.cityId);
const suggestion = (key: string, value: unknown, kind: Suggestion["kind"] = "field"): Suggestion =>
  ({ key, kind, value, noEvidence: false, citation: null });

function captureWrites() {
  const requests: Request[] = [];
  vi.spyOn(globalThis, "fetch").mockImplementation(async request => {
    requests.push(request as Request);
    return Response.json({});
  });
  return requests;
}
afterEach(() => vi.restoreAllMocks());

it("keeps term corrections and explicit removals when suggestions reload", () => {
  const source = suggestion(termsKey, { term: "Threat", ipccTerm: "hazard" }, "listItem");
  source.citation = {
    kind: "document", page: 12, documentId: "doc", pageEnd: null, documentVersion: 1, evidenceId: null,
    label: "Plan", quote: "Threat",
  };
  const draft = applySuggestions(empty, [source]);
  expect(draft.terms).toMatchObject({ confirmed: false, mappings: [{ where: { documentId: "doc", page: 12 } }] });
  for (const mappings of [[{ ...draft.terms.mappings[0], ipccTerm: "risk" }], []]) {
    const terms = { confirmed: true, mappings };
    const saved = changeTerms(draft, terms);
    expect(applySuggestions(saved, [source]).terms).toEqual(terms);
    expect(saved.answers[termsKey]).toMatchObject({ confirmed: true, value: mappings.map(({ term, ipccTerm }) => ({ term, ipccTerm })) });
  }
});

it("proposes risks without rating, ranking or overwriting city decisions", () => {
  const key = "e1.riverton_city.key_risks", description = "a1.riverton_city.description";
  const suggestions = [
    suggestion(key, { id: "one" }, "listItem"), suggestion("e2.riverton_city.priority_risks", ["one"]),
    suggestion(rating, "high", "evidence"), suggestion(description, "Proposal"),
  ];
  const draft = applySuggestions(empty, suggestions);
  expect(draft.keyRisks).toHaveLength(1);
  expect(draft.priorityRiskIds).toEqual([]);
  expect(draft.answers[rating]).toBeUndefined();
  expect(draft.levels).toEqual({});
  const answers = { [key]: userAnswer([]), [description]: userAnswer("Checked") };
  expect(applySuggestions({ ...empty, answers }, suggestions)).toMatchObject({ answers, keyRisks: [] });
});

it("restores unfinished N/A over a stored rating until the next complete choice", () => {
  const earlier = { ...empty, levels: { [rating]: { value: "high" } } };
  const partial = withLevel(earlier, rating, { value: "N/A", naReason: "" });
  const restored = restoreDrafts({ ...earlier, answers: partial.answers });
  expect(restored.levels[rating].value).toBe("N/A");
  const final = withLevel(restored, rating, { value: "medium", confidence: "high", reason: "Revised" });
  expect(restoreDrafts(final).levels[rating]).toEqual(final.levels[rating]);
});

it("saves short rankings as step answers alongside progress and restores their order and reasons", async () => {
  const requests = captureWrites();
  const ids = ["one", "two", "three", "four", "five"];
  const keyRisks = ids.map(id => ({
    id, name: id, hazardId: "heat", groupIds: ["older"], sectorIds: [], basisCells: [], cascading: false, linkedRiskIds: [],
  }));
  const previous = { ...empty, keyRisks, priorityRiskIds: ids };
  const chosen = ["four", "two", "one", "three"];
  const reason = "e2.four.why_it_matters", area = "a1.riverton_city.description";
  const partial = withPriorities({ ...previous, answers: { [reason]: userAnswer("First"), [area]: userAnswer("City") } }, chosen);
  await persist(api(), city.id, previous, partial, { A: 25 });
  expect(requests.map(r => [r.method, new URL(r.url).search]).sort()).toEqual([["PUT", "?step=a1"], ["PUT", "?step=e2"]]);
  const answerFor = (step: string) => requests.find(r => r.url.endsWith("/answers?step=" + step))!.json();
  const saved = await answerFor("a1");
  expect(saved[progressKey].value).toEqual({ A: 25 });
  expect(saved[area].value).toBe("City");
  const reloaded = restoreDrafts({ ...previous, answers: await answerFor("e2") });
  expect(reloaded.priorityRiskIds).toEqual(chosen);
  expect(reloaded.answers[reason].value).toBe("First");
  expect(restoreDrafts({ ...previous, answers: withPriorities(reloaded, []).answers }).priorityRiskIds).toEqual([]);
});

const inventory = { documents: [documentFixture()], coverage: empty.coverage };
it("saves the document inventory before generation and hides internal answers in the snapshot", async () => {
  const requests = captureWrites();
  await generateVersion(api(), city.id, inventory);
  const [save, generate] = requests;
  expect(save.url).toMatch(/answers\?step=a1$/);
  expect(generate.url).toMatch(/\/generate$/);
  const bundle: VersionBundle = { ...empty, createdAt: city.createdAt, version: 1, readyAt: null, unconfirmed: [], crva: city };
  const answers = { ...await save.json(), "c13.riverton_city.district_map": userAnswer({}), "e1.heat.assessment_history": userAnswer([]) };
  const snapshot = versionValues({ ...bundle, answers }, { ...city, title: "Changed", status: "generated" });
  expect(snapshot.crva).toMatchObject({ title: city.title, status: "generated" });
  expect(snapshot.documents).toEqual(inventory.documents);
  expect(snapshot.coverage).toEqual(inventory.coverage);
  expect(snapshot.answers).toEqual({});
  expect(versionValues(bundle, city)).toMatchObject({ documents: [], hasInventory: false });
});

it("stops generation if the inventory save fails", async () => {
  const fetch = vi.spyOn(globalThis, "fetch").mockResolvedValue(new Response(null, { status: 503 }));
  await expect(generateVersion(api(), city.id, inventory)).rejects.toThrow("503");
  expect(fetch).toHaveBeenCalledOnce();
});
