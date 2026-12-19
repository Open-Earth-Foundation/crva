import type { SourceDocument, VersionBundle } from "./workflow";

export const SOURCE_INVENTORY_KEY = "a1.riverton_city.source_inventory";
export type SourceVersionStatus = "current" | "changed" | "unverified";

/** Extraction progress and catalogue ordering do not change a source's identity. */
function documentSignature(documents: SourceDocument[]) {
  const ordered = [...documents].sort((a, b) => a.documentId.localeCompare(b.documentId));
  return JSON.stringify(ordered.map(({ documentId, file, version, details }) => {
    const normalized = { ...details, covers: [...(details.covers ?? [])].sort((a, b) => a - b) };
    return [documentId, file, version, JSON.stringify(normalized, Object.keys(normalized).sort())];
  }));
}

export function sourceVersionStatus(
  bundle: Pick<VersionBundle, "answers">,
  documents: SourceDocument[],
): SourceVersionStatus {
  const inventory = bundle.answers[SOURCE_INVENTORY_KEY]?.value;
  if (
    !inventory || typeof inventory !== "object" || !("documents" in inventory) || !Array.isArray(inventory.documents) ||
    !inventory.documents.every((document) => document && typeof document.documentId === "string" && document.details)
  )
    return "unverified";
  return documentSignature(inventory.documents) === documentSignature(documents) ? "current" : "changed";
}
