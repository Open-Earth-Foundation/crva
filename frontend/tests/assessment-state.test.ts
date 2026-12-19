import { afterEach, describe, expect, it, vi } from "vitest";
import {
  applySuggestions,
  changeTerms,
  progressKey,
  restoreDrafts,
  userAnswer,
  withLevel,
  withPriorities,
} from "@domain/answers";
import { persist } from "@/api/assessment-api";
import { crvaClient, type Crva } from "@/api/client";
import { needsConfirmation } from "@domain/progress";
import { generateVersion } from "@/api/versions";
import { versionValues } from "@domain/version-data";
import {
  assessmentState,
  termsKey,
  type Inputs,
  type SourceDocument,
  type Suggestion,
  type Taxonomy,
  type VersionBundle,
} from "@domain/workflow";

const empty: Inputs = {
  answers: {},
  levels: {},
  terms: { mappings: [], confirmed: false },
  adaptiveFactors: [],
  keyRisks: [],
  priorityRiskIds: [],
};
const city: Crva = {
  id: "one",
  cityId: "city",
  mode: "manual",
  aiConsent: false,
  status: "draft",
  createdAt: "2026-12-15T12:00:00Z",
  resumeStep: "a1",
  partProgress: {},
  title: "Version one",
};
const mockDraft = (value: unknown) => ({
  value,
  origin: "aiDraft" as const,
  confirmed: false,
  edited: false,
});
const rating = "b12.heat.likelihood";

afterEach(() => vi.restoreAllMocks());

describe("Drafts and city decisions", () => {
  it("hydrates a proposed term once and keeps the city's correction after reload", () => {
    const source: Suggestion = {
      key: termsKey,
      kind: "listItem",
      noEvidence: false,
      value: { term: "Threat", ipccTerm: "hazard" },
      citation: {
        kind: "document",
        page: 12,
        documentId: "doc",
        pageEnd: null,
        documentVersion: 1,
        evidenceId: null,
        label: "Plan",
        quote: "Threat",
      },
    };
    const draft = applySuggestions(empty, [source]);
    expect(draft.terms.confirmed).toBe(false);
    expect(draft.terms.mappings[0].where).toEqual({ documentId: "doc", page: 12 });
    const newTerms = { confirmed: true, mappings: [{ ...draft.terms.mappings[0], ipccTerm: "risk" }] };
    const saved = changeTerms(draft, newTerms);
    expect(applySuggestions(saved, [source]).terms).toEqual(newTerms);
    expect(saved.answers[termsKey]).toMatchObject({
      confirmed: true,
      value: [{ term: "Threat", ipccTerm: "risk" }],
    });
    expect(
      applySuggestions(changeTerms(saved, { confirmed: true, mappings: [] }), [source]).terms.mappings,
    ).toEqual([]);
  });

  it("never proposes a rating, resurrects a removed risk or overwrites saved work", () => {
    const key = "e1.riverton_city.key_risks";
    const saved = {
      ...empty,
      answers: { [key]: userAnswer([]), "a1.riverton_city.description": userAnswer("Checked") },
    };
    const suggestions: Suggestion[] = [
      { key, kind: "listItem", value: { id: "old" }, noEvidence: false, citation: null },
      { key: rating, kind: "evidence", value: "high", noEvidence: false, citation: null },
      {
        key: "a1.riverton_city.description",
        kind: "field",
        value: "Proposal",
        noEvidence: false,
        citation: null,
      },
    ];
    const merged = applySuggestions(saved, suggestions);
    expect(merged.keyRisks).toEqual([]);
    expect(merged.answers[key]).toBe(saved.answers[key]);
    expect(merged.answers["a1.riverton_city.description"].value).toBe("Checked");
    expect(merged.answers[rating]).toBeUndefined();
    expect(merged.levels).toEqual({});
  });

  it("preserves an unfinished N/A answer over an older rating and clears it on a completed change", () => {
    const earlier = { ...empty, levels: { [rating]: { value: "high" } } };
    const partial = withLevel(earlier, rating, { value: "N/A", naReason: "" });
    const restored = restoreDrafts({ ...earlier, answers: partial.answers });
    expect(restored.levels[rating].value).toBe("N/A");
    const final = withLevel(restored, rating, { value: "medium", confidence: "high", reason: "Revised" });
    expect(restoreDrafts(final).levels[rating]).toEqual(final.levels[rating]);
  });

  it("keeps a short ranking without sending a list the priority API would reject", async () => {
    const fetch = vi.spyOn(globalThis, "fetch").mockImplementation(async () => Response.json({}));
    const partial = withPriorities(empty, ["one", "two"]);
    const changed = {
      ...partial,
      answers: { ...partial.answers, "a1.riverton_city.description": userAnswer("area") },
    };
    await persist(crvaClient("city"), "one", empty, changed, { A: 25 });
    const requests = fetch.mock.calls.map(([r]) => r as Request);
    expect(requests.map((r) => new URL(r.url).search).sort()).toEqual(["?step=a1", "?step=e2"]);
    const projection = await requests.find((r) => r.url.endsWith("=a1"))!.json();
    expect(projection[progressKey].value).toEqual({ A: 25 });
    expect(projection["a1.riverton_city.description"].value).toBe("area");
    expect(requests.every((r) => r.method === "PUT" && r.url.includes("/answers?"))).toBe(true);
  });

  it("keeps Clima priority selections empty even when it proposes risk and ranking content", () => {
    const suggestions: Suggestion[] = [
      {
        key: "e1.riverton_city.key_risks",
        kind: "listItem",
        value: { id: "one", name: "Sample risk" },
        noEvidence: false,
        citation: null,
      },
      {
        key: "e2.riverton_city.priority_risks",
        kind: "field",
        value: ["one"],
        noEvidence: false,
        citation: null,
      },
    ];
    const proposed = applySuggestions(empty, suggestions);
    expect(proposed.keyRisks).toHaveLength(1);
    expect(proposed.priorityRiskIds).toEqual([]);
  });

  it("restores four saved priorities over an older five-risk ranking, preserving order and reasons", async () => {
    const keyRisks: Inputs["keyRisks"] = ["one", "two", "three", "four", "five"].map((id) => ({
      id,
      name: id,
      hazardId: "heat",
      groupIds: ["older_people"],
      sectorIds: [],
      basisCells: [],
      cascading: false,
      linkedRiskIds: [],
    }));
    const previous = { ...empty, keyRisks, priorityRiskIds: keyRisks.map((risk) => risk.id) };
    const chosen = ["four", "two", "one", "three"];
    const partial = withPriorities(
      {
        ...previous,
        answers: { "e2.four.why_it_matters": userAnswer("Our city’s first priority.") },
      },
      chosen,
    );
    const fetch = vi.spyOn(globalThis, "fetch").mockImplementation(async () => Response.json({}));
    await persist(crvaClient("city"), "one", previous, partial);
    const requests = fetch.mock.calls.map(([request]) => request as Request);
    expect(requests).toHaveLength(1);
    expect(requests[0].url).toMatch(/answers\?step=e2$/);
    const savedAnswers = await requests[0].json();
    const reloaded = restoreDrafts({ ...previous, answers: savedAnswers });
    expect(reloaded.priorityRiskIds).toEqual(chosen);
    expect(reloaded.answers["e2.four.why_it_matters"].value).toBe("Our city’s first priority.");
    expect(applySuggestions(reloaded, []).priorityRiskIds).toEqual(chosen);
    const cleared = withPriorities(reloaded, []);
    expect(restoreDrafts({ ...previous, answers: cleared.answers }).priorityRiskIds).toEqual([]);
  });

  it("ignores optional evidence and removed matrix rows, but requires approval for active proposed answers", () => {
    const taxonomy = { hazards: [], groupOptions: [], keySectors: [] } as unknown as Taxonomy;
    const keys = [
      "b12.heat.description",
      "b12.removed.description",
      "a22.riverton_city.population_2050",
      "c11.heat.elderly.description",
      "c11.heat.removed.description",
      "c21.high.heat.elderly.description",
      "e2.unselected.why_it_matters",
      "a21.riverton_city.location",
      "b12.heat.seasons",
    ];
    const form = assessmentState(
      {
        ...empty,
        answers: {
          "b12.riverton_city.hazards": userAnswer(["heat"]),
          "a25.riverton_city.vulnerable_groups": userAnswer(["elderly"]),
          ...Object.fromEntries(keys.map((key) => [key, mockDraft("proposal")])),
        },
      },
      taxonomy,
      true,
    );
    expect(keys.filter((k) => needsConfirmation(form, k))).toEqual([
      "b12.heat.description",
      "c11.heat.elderly.description",
    ]);
  });
});

describe("Historical source metadata", () => {
  const bundle: VersionBundle = {
    ...empty,
    createdAt: city.createdAt,
    version: 1,
    readyAt: null,
    unconfirmed: [],
    crva: city,
  };
  it("freezes the source inventory before generating and restores only version-specific information", async () => {
    const fetch = vi.spyOn(globalThis, "fetch").mockImplementation(async () => Response.json({}));
    const doc: SourceDocument = {
      documentId: "source",
      file: "plan.pdf",
      version: 1,
      details: { title: "Original plan", covers: [] },
      checks: [],
      latestRun: null,
    };
    await generateVersion(crvaClient("city"), "one", {
      documents: [doc],
      coverage: { total: 13, covered: 3, rows: [], validation: "idle" },
    });
    const [save, generate] = fetch.mock.calls.map(([r]) => r as Request);
    expect(save.url).toMatch(/answers\?step=a1$/);
    expect(generate.url).toMatch(/\/generate$/);
    const snapshot = versionValues(
      {
        ...bundle,
        answers: {
          ...(await save.json()),
          "c13.riverton_city.district_map": userAnswer({ districts: [] }),
          "e1.heat.assessment_history": userAnswer([{ risk: "obsolete" }]),
        },
      },
      { ...city, title: "Changed title", status: "generated" },
    );
    expect(snapshot.crva).toMatchObject({ title: "Version one", status: "generated" });
    expect(snapshot.documents[0].details.title).toBe("Original plan");
    expect(snapshot.coverage.covered).toBe(3);
    expect(snapshot.answers).toEqual({});
    expect(versionValues(bundle, city)).toMatchObject({ documents: [], hasInventory: false });
  });

  it("does not generate a version when the inventory save fails", async () => {
    const fetch = vi.spyOn(globalThis, "fetch").mockResolvedValue(new Response(null, { status: 503 }));
    await expect(
      generateVersion(crvaClient("city"), "one", {
        documents: [],
        coverage: { total: 13, covered: 2, rows: [], validation: "idle" },
      }),
    ).rejects.toThrow("503");
    expect(fetch).toHaveBeenCalledOnce();
  });
});
