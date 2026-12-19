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
    const declared = documents.filter((document) => document.details.covers.includes(source.n));
    const notFound =
      mode === "clima" && coverage?.validation === "completed"
        ? declared.filter(
            (document) =>
              document.latestRun?.status !== "failed" &&
              remote?.notFoundIn.some((id) => id === document.documentId || id === document.file),
          )
        : [];
    const found =
      mode === "manual"
        ? declared
        : coverage?.validation === "completed"
          ? declared.filter(
              (document) =>
                document.latestRun?.status !== "failed" &&
                !notFound.includes(document) &&
                (remote?.status === "covered" || remote?.status === "limited") &&
                remote.matchedDocs.some((id) => id === document.documentId || id === document.file),
            )
          : [];
    const status = provided
      ? "provided"
      : found.length
        ? !(mode === "clima" && remote?.status === "limited") &&
          found.some((document) => sourceWarnings(document).length === 0)
          ? "covered"
          : "limited"
        : notFound.length
          ? "notFound"
          : remote?.status === "requested"
            ? "requested"
            : "pending";
    return {
      ...source,
      status,
      matchedDocs: found.map((document) => document.documentId),
      notFoundIn: notFound.map((document) => document.documentId),
    } satisfies SourceCoverage["rows"][number];
  });
  return {
    rows,
    covered: rows.filter((row) => sourceIsCovered(row.status)).length,
    total: rows.length,
    validation: coverage?.validation ?? "idle",
  };
}
