import type { components } from "../../contracts/crva";
import { text } from "./text";
import type { AssessmentData } from "./workflow";

export type SourceDocument = components["schemas"]["Document"];
export type SourceDetails = components["schemas"]["DocumentDetails"];
export type SourceCoverage = components["schemas"]["SourceCoverage"];
export type EssentialSource = components["schemas"]["EssentialSource"];
export type SourceRequest = components["schemas"]["SourceRequest"];

/** 20 MB in decimal units, as GDS formatFileSize shows sizes: a file at the limit reads "20 MB". */
export const MAX_SOURCE_BYTES = 20_000_000;
export const MAX_SOURCE_DOCUMENTS = 50;
export const SOURCE_GROUPS = [
  { id: "people", numbers: [1, 2, 3, 10] }, { id: "plans", numbers: [4, 5, 12] }, { id: "climate", numbers: [7, 8] },
  { id: "events", numbers: [6, 11] }, { id: "sectors", numbers: [9] }, { id: "input", numbers: [13] },
] as const;
export const sourceGroupTitle = (id: (typeof SOURCE_GROUPS)[number]["id"]) => text(`sources-${id}`);

type Sources = Pick<AssessmentData, "documents" | "city">;
const documentId = /^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/;

/** An answer links to a source by id, so a renamed document keeps one name everywhere. */
export function sourceOptions({ documents, city }: Sources) {
  return [
    ...city.providedSources.map(({ n, title, year }) => ({ id: `provided:${n}`, label: year ? `${title} · ${year}` : title })),
    ...documents.map((doc) => ({ id: doc.documentId, label: doc.details.title || doc.file })),
  ];
}

/** The label of a source the city already has, such as its boundary (1) or its census (2). */
export function providedLabel({ city }: Pick<AssessmentData, "city">, n: number): string | undefined {
  return sourceOptions({ documents: [], city }).find((option) => option.id === `provided:${n}`)?.label;
}

export function sourceLabel(sources: Sources, link: string): string {
  const source = sourceOptions(sources).find((option) => option.id === link);
  return source?.label ?? (documentId.test(link) || link.startsWith("provided:") ? text("source-removed") : link);
}

export function sourceDetailsComplete(details: SourceDetails): boolean {
  return (
    [details.title, details.publisher, details.area, details.language, details.licence].every((value) => !!value?.trim()) &&
    Number.isInteger(details.year) &&
    (details.year ?? 0) >= 1000 &&
    (details.year ?? 0) <= new Date().getFullYear() &&
    details.covers.length > 0
  );
}

export function sourceFileIssue(file: { name: string; type: string; size: number }): string | null {
  if (!/\.pdf$/i.test(file.name) || (file.type && file.type !== "application/pdf"))
    return text("file-not-pdf", { name: file.name });
  if (!file.size) return text("file-empty", { name: file.name });
  if (file.size > MAX_SOURCE_BYTES) return text("file-too-large", { name: file.name });
  return null;
}

export function sourceWarnings(document: SourceDocument): string[] {
  if (!sourceDetailsComplete(document.details)) return [text("add-details-to-check")];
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
    const provided = remote?.status === "provided";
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
    total: rows.length, validation: coverage?.validation ?? "idle",
  };
}
