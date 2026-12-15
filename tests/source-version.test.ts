import { describe, expect, it } from "vitest";
import { SOURCE_INVENTORY_KEY, sourceVersionStatus } from "@/lib/crva/source-version";
import type { SourceDocument } from "@/lib/crva/workflow";

const document: SourceDocument = {
  documentId: "source-1",
  file: "plan.pdf",
  version: 1,
  details: { title: "Original plan", year: 2020, covers: [1, 2] },
  checks: [],
  latestRun: null,
};
const bundle = () => ({
  answers: {
    [SOURCE_INVENTORY_KEY]: {
      value: {
        documents: [structuredClone(document)],
        coverage: { covered: 1, total: 13, rows: [], validation: "idle" },
      },
      origin: "user" as const,
      confirmed: true,
      edited: false,
    },
  },
});

describe("report source versions", () => {
  it.each([
    ["added", [document, { ...document, documentId: "source-2" }]],
    ["removed", []],
    ["renamed", [{ ...document, details: { ...document.details, title: "Updated plan" } }]],
    ["metadata edited", [{ ...document, details: { ...document.details, year: 2025 } }]],
    ["replaced", [{ ...document, version: 2 }]],
  ] as const)("requires regeneration when a document is %s, including after reload", (_, current) => {
    const snapshot = bundle(),
      original = JSON.stringify(snapshot);
    expect(sourceVersionStatus(JSON.parse(original), [...current])).toBe("changed");
    expect(JSON.stringify(snapshot)).toBe(original);
  });

  it("ignores document/coverage ordering and extraction-only progress", () => {
    const snapshot = bundle();
    expect(
      sourceVersionStatus(snapshot, [
        {
          ...document,
          details: { ...document.details, covers: [2, 1] },
          latestRun: { runId: "run", status: "running" },
        } as SourceDocument,
      ]),
    ).toBe("current");
    const another = { ...document, documentId: "source-2" };
    snapshot.answers[SOURCE_INVENTORY_KEY].value.documents.push(another);
    expect(sourceVersionStatus(snapshot, [another, document])).toBe("current");
  });

  it("requires a verifiable inventory for legacy reports and becomes current only in a new snapshot", () => {
    expect(sourceVersionStatus({ answers: {} }, [document])).toBe("unverified");
    const old = bundle(),
      updated = { ...document, details: { ...document.details, title: "Updated" } };
    const newer = structuredClone(old);
    newer.answers[SOURCE_INVENTORY_KEY].value.documents = [updated];
    expect(sourceVersionStatus(old, [updated])).toBe("changed");
    expect(sourceVersionStatus(newer, [updated])).toBe("current");
    expect(old.answers[SOURCE_INVENTORY_KEY].value.documents[0].details.title).toBe("Original plan");
  });
});
