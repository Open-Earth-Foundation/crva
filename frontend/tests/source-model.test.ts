import { expect, it } from "vitest";
import { calculateSourceCoverage, sourceDetailsComplete, sourceFileIssue } from "@domain/sources";
import { essentialSources, details, documentFixture, remoteCoverage } from "./fixtures/source";

it("counts manual declarations but requires a positive match for each successful Clima document", () => {
  const remote = remoteCoverage("completed");
  const document = documentFixture();
  const coverage = (mode: "manual" | "clima", docs = [document]) => calculateSourceCoverage(docs, remote, essentialSources, mode);
  Object.assign(remote.rows[3], { status: "notFound", notFoundIn: ["doc-1"] });
  Object.assign(remote.rows[4], { status: "covered", matchedDocs: ["unrelated.pdf"] });
  Object.assign(remote.rows[5], { status: "limited", matchedDocs: [document.file] });
  Object.assign(remote.rows[7], { status: "covered", matchedDocs: ["doc-1"] });
  expect(coverage("manual", []).covered).toBe(2);
  expect(coverage("manual").covered).toBe(5);
  expect(coverage("manual").rows[7].status).toBe("pending");
  const assisted = coverage("clima");
  expect(assisted.rows.slice(3, 6).map(row => row.status)).toEqual(["notFound", "pending", "limited"]);
  expect(assisted.covered).toBe(3);
  const failed = documentFixture({ latestRun: { runId: "run", status: "failed", error: "Failed" } });
  expect(coverage("clima", [failed]).covered).toBe(2);
  const other = documentFixture({ documentId: "doc-2", file: "another.pdf" });
  Object.assign(remote.rows[3], { status: "covered", matchedDocs: ["doc-2"] });
  expect(coverage("clima", [document, other]).rows[3]).toMatchObject({ status: "covered", matchedDocs: ["doc-2"] });
  other.checks = [{ kind: "licence", ok: false, message: "Internal only" }];
  for (const mode of ["clima", "manual"] as const) expect(coverage(mode, [other]).rows[3].status).toBe("limited");
});

it("requires complete metadata and a nonempty PDF up to 20 MB", () => {
  expect(sourceDetailsComplete(details)).toBe(true);
  for (const patch of [{ publisher: " " }, { covers: [] }, { year: new Date().getFullYear() + 1 }])
    expect(sourceDetailsComplete({ ...details, ...patch })).toBe(false);
  const pdf = { name: "plan.pdf", type: "application/pdf", size: 20 * 1024 * 1024 };
  expect(sourceFileIssue(pdf)).toBeNull();
  expect(sourceFileIssue({ ...pdf, type: "text/csv" })).toMatch(/only PDF/);
  expect(sourceFileIssue({ ...pdf, size: 0 })).toMatch(/empty/);
  expect(sourceFileIssue({ ...pdf, size: pdf.size + 1 })).toMatch(/20 MB/);
});
