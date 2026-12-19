import { describe, expect, it } from "vitest";
import { createDemoSourceFile, demoSourceDetails } from "@/lib/crva/sources-demo";
import { calculateSourceCoverage, sourceDetailsComplete, sourceFileIssue } from "@domain/sources";
import { essentialSources, taxonomy, details, documentFixture, remoteCoverage } from "./fixtures/source";

describe("source coverage and upload rules", () => {
  it("counts declarations immediately in manual mode and ignores unrelated fixed mock matches", () => {
    const remote = remoteCoverage("completed");
    remote.rows[3] = { ...remote.rows[3], status: "notFound", notFoundIn: ["unrelated-file.pdf"] };
    remote.rows[7] = { ...remote.rows[7], status: "covered", matchedDocs: ["phantom-document"] };
    const result = calculateSourceCoverage([documentFixture()], remote, essentialSources, "manual");
    expect(result.covered).toBe(5);
    expect(result.rows[3].status).toBe("covered");
    expect(result.rows[7].status).toBe("pending");
    expect(calculateSourceCoverage([], remote, essentialSources, "manual").covered).toBe(2);
  });

  it("flags a declared source absent from an actual uploaded document and preserves alternate coverage", () => {
    const remote = remoteCoverage("completed");
    remote.rows[4] = { ...remote.rows[4], status: "covered", matchedDocs: ["doc-1"] };
    remote.rows[5] = { ...remote.rows[5], status: "covered", matchedDocs: ["my-city-plan.pdf"] };
    remote.rows[3] = { ...remote.rows[3], status: "notFound", notFoundIn: ["doc-1"] };
    const one = calculateSourceCoverage([documentFixture()], remote, essentialSources, "clima");
    expect(one.rows[3].status).toBe("notFound");
    expect(one.covered).toBe(4);
    remote.rows[3] = { ...remote.rows[3], status: "covered", matchedDocs: ["doc-2"] };
    const two = calculateSourceCoverage(
      [documentFixture(), documentFixture({ documentId: "doc-2", file: "another.pdf" })],
      remote,
      essentialSources,
      "clima",
    );
    expect(two.rows[3].status).toBe("covered");
    expect(two.rows[3].matchedDocs).toEqual(["doc-2"]);
  });

  it("keeps unmatched Clima declarations unverified while preserving manual coverage", () => {
    const remote = remoteCoverage("completed");
    remote.rows[4] = { ...remote.rows[4], status: "covered", matchedDocs: ["some-other-file.pdf"] };
    const doc = documentFixture();
    const assisted = calculateSourceCoverage([doc], remote, essentialSources, "clima");
    expect(assisted.covered).toBe(2);
    expect(assisted.rows[4]).toMatchObject({ status: "pending", matchedDocs: [] });
    expect(calculateSourceCoverage([doc], remote, essentialSources, "manual").covered).toBe(5);
  });

  it("accepts positive matches by ID or filename and preserves limited coverage", () => {
    const remote = remoteCoverage("completed");
    remote.rows[3] = { ...remote.rows[3], status: "covered", matchedDocs: ["doc-1"] };
    remote.rows[4] = { ...remote.rows[4], status: "limited", matchedDocs: ["my-city-plan.pdf"] };
    const result = calculateSourceCoverage([documentFixture()], remote, essentialSources, "clima");
    expect(result.rows[3].status).toBe("covered");
    expect(result.rows[4].status).toBe("limited");
    expect(result.rows[5].status).toBe("pending");
    expect(result.covered).toBe(4);
    const warnings = calculateSourceCoverage(
      [documentFixture({ checks: [{ kind: "licence", ok: false, message: "Internal only" }] })],
      remote,
      essentialSources,
      "clima",
    );
    expect(warnings.rows[3].status).toBe("limited");
  });

  it("does not confirm a failed document even when the fixed fixture contains a positive match", () => {
    const remote = remoteCoverage("completed");
    remote.rows[4] = { ...remote.rows[4], status: "covered", matchedDocs: ["doc-1"] };
    const doc = documentFixture({ latestRun: { runId: "failed-run", status: "failed", error: "Document reading failed" } });
    const result = calculateSourceCoverage([doc], remote, essentialSources, "clima");
    expect(result.covered).toBe(2);
    expect(result.rows[4]).toMatchObject({ status: "pending", matchedDocs: [] });
  });

  it("allows useful limited documents and requires complete details and a coverage declaration", () => {
    const old = documentFixture({ checks: [{ kind: "year", ok: false, message: "Older than 10 years" }] });
    expect(calculateSourceCoverage([old], undefined, essentialSources, "manual").rows[4].status).toBe("limited");
    expect(sourceDetailsComplete({ ...details, publisher: "  " })).toBe(false);
    expect(sourceDetailsComplete({ ...details, covers: [] })).toBe(false);
    expect(sourceDetailsComplete({ ...details, year: 2050 })).toBe(false);
    expect(sourceDetailsComplete(details)).toBe(true);
  });

  it("rejects unsupported, empty and oversized files; demo autofill preserves existing edits", () => {
    expect(sourceFileIssue(new File(["csv"], "data.csv", { type: "text/csv" }))).toMatch(/only PDF/);
    expect(sourceFileIssue(new File([], "empty.pdf", { type: "application/pdf" }))).toMatch(/empty/);
    expect(sourceFileIssue(new File([new Uint8Array(20 * 1024 * 1024 + 1)], "big.pdf", { type: "application/pdf" }))).toMatch(/20 MB/);
    const file = createDemoSourceFile("climate_action_plan_2020.pdf");
    expect(file.type).toBe("application/pdf");
    expect(file.size).toBeGreaterThan(300);
    expect(demoSourceDetails(file.name, { ...details, title: "My edited title" }, taxonomy).title).toBe("My edited title");
  });
});
