import type { SourceDocument, VersionBundle } from "./workflow";

export const SOURCE_INVENTORY_KEY = "a1.riverton_city.source_inventory";
export type SourceVersionStatus = "current" | "changed" | "unverified";

function canonical(value: unknown): unknown {
  if (Array.isArray(value)) return value.map(canonical);
  if (value && typeof value === "object")
    return Object.fromEntries(
      Object.entries(value)
        .filter(([, child]) => child !== undefined)
        .sort(([a], [b]) => a.localeCompare(b))
        .map(([key, child]) => [key, canonical(child)]),
    );
  return value;
}

/** Extraction progress and catalogue ordering do not change a source's identity. */
function documentSignature(documents: SourceDocument[]) {
  return JSON.stringify(
    documents
      .map((document) =>
        canonical({
          documentId: document.documentId,
          file: document.file,
          version: document.version,
          details: {
            ...document.details,
            covers: [...(document.details.covers ?? [])].sort((a, b) => a - b),
          },
        }),
      )
      .sort((a, b) => JSON.stringify(a).localeCompare(JSON.stringify(b))),
  );
}

export function sourceVersionStatus(
  bundle: Pick<VersionBundle, "answers">,
  documents: SourceDocument[],
): SourceVersionStatus {
  const inventory = bundle.answers[SOURCE_INVENTORY_KEY]?.value;
  if (
    !inventory ||
    typeof inventory !== "object" ||
    !("documents" in inventory) ||
    !Array.isArray(inventory.documents) ||
    !inventory.documents.every(
      (document) => document && typeof document.documentId === "string" && document.details,
    )
  )
    return "unverified";
  return documentSignature(inventory.documents) === documentSignature(documents) ? "current" : "changed";
}
