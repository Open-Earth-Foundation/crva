import type { components } from "../../contracts/crva";

export type SourceDocument = components["schemas"]["Document"];
export type SourceDetails = components["schemas"]["DocumentDetails"];
export type SourceCoverage = components["schemas"]["SourceCoverage"];
export type EssentialSource = components["schemas"]["EssentialSource"];
export type SourceRequest = components["schemas"]["SourceRequest"];

export const MAX_SOURCE_BYTES = 20 * 1024 * 1024;
export const MAX_SOURCE_DOCUMENTS = 50;
export const SOURCE_GROUPS = [
  { title: "City and people", numbers: [1, 2, 3, 10] },
  { title: "Plans and policies", numbers: [4, 5, 12] },
  { title: "Climate and weather", numbers: [7, 8] },
  { title: "Past events and impacts", numbers: [6, 11] },
  { title: "Sectors and assets", numbers: [9] },
  { title: "Expert and stakeholder input", numbers: [13] },
];

export function sourceDetailsComplete(details: SourceDetails): boolean {
  return (
    [details.title, details.publisher, details.area, details.language, details.licence].every(
      (value) => !!value?.trim(),
    ) &&
    Number.isInteger(details.year) &&
    (details.year ?? 0) >= 1000 &&
    (details.year ?? 0) <= new Date().getFullYear() &&
    details.covers.length > 0
  );
}

export function sourceFileIssue(file: { name: string; type: string; size: number }): string | null {
  if (!/\.pdf$/i.test(file.name) || (file.type && file.type !== "application/pdf"))
    return `${file.name}: only PDF documents are supported.`;
  if (!file.size) return `${file.name}: the file is empty. Choose a PDF with content.`;
  if (file.size > MAX_SOURCE_BYTES) return `${file.name}: the maximum file size is 20 MB.`;
  return null;
}

export function sourceWarnings(document: SourceDocument): string[] {
  if (!sourceDetailsComplete(document.details)) return ["Add its details to check it"];
  return document.checks.filter((check) => !check.ok).map((check) => check.message);
}

export function sourceIsCovered(status: SourceCoverage["rows"][number]["status"]): boolean {
  return status === "provided" || status === "covered" || status === "limited";
}

/** Manual declarations cover the checklist. Clima needs a positive result for the
 * actual document; an absent negative result never establishes a positive match.
 */
export function calculateSourceCoverage(
  documents: SourceDocument[],
  coverage: SourceCoverage | undefined,
  essentialSources: EssentialSource[],
  mode: "clima" | "manual",
): SourceCoverage {
  const rows = essentialSources.map((source) => {
    const remote = coverage?.rows.find((row) => row.n === source.n);
    const provided = remote?.status === "provided" || source.n === 1 || source.n === 2;
    const found: SourceDocument[] = [];
    const notFoundIn: string[] = [];
    for (const doc of documents) {
      if (!doc.details.covers.includes(source.n)) continue;
      if (mode === "manual") {
        found.push(doc);
        continue;
      }
      if (!remote || coverage?.validation !== "completed" || doc.latestRun?.status === "failed") continue;

      const matches = (id: string) => id === doc.documentId || id === doc.file;
      if (remote.notFoundIn.some(matches)) notFoundIn.push(doc.documentId);
      else if ((remote.status === "covered" || remote.status === "limited") && remote.matchedDocs.some(matches))
        found.push(doc);
    }

    let status: SourceCoverage["rows"][number]["status"];
    if (provided) status = "provided";
    else if (found.length) {
      const limited = mode === "clima" && remote?.status === "limited";
      status = !limited && found.some((doc) => !sourceWarnings(doc).length) ? "covered" : "limited";
    } else if (notFoundIn.length) status = "notFound";
    else status = remote?.status === "requested" ? "requested" : "pending";

    return { ...source, status, matchedDocs: found.map((doc) => doc.documentId), notFoundIn };
  });
  return {
    rows,
    covered: rows.filter((row) => sourceIsCovered(row.status)).length,
    total: rows.length,
    validation: coverage?.validation ?? "idle",
  };
}
