import type { ResultProps } from "@/lib/crva/result-view";

export function SourceUpdateNotice({
  current,
  sourceStatus,
  version,
  form,
  onGenerate,
  generating,
}: ResultProps) {
  if (!current || !sourceStatus || sourceStatus === "current") return null;
  const locked = form.crva.status === "ready_to_report";
  return (
    <section className="notice" role="status" data-export-exclude>
      <strong>
        {sourceStatus === "changed"
          ? "Source documents changed — generate a new report"
          : "Generate a new report to verify its source documents"}
      </strong>
      <p>
        {sourceStatus === "changed"
          ? `Documents were added, removed or edited after version ${version.version} was generated.`
          : "This version has no source inventory that can be compared with the current documents."}{" "}
        The saved report stays unchanged. Review the current answers and generate a new version before marking
        it ready to report.
      </p>
      {!locked && (
        <div className="actions">
          <button className="secondary" disabled={generating} onClick={() => form.go("review")}>
            Review current answers
          </button>
          <button className="primary" disabled={generating || !onGenerate} onClick={onGenerate}>
            {generating ? "Generating…" : "Generate new version"}
          </button>
        </div>
      )}
    </section>
  );
}
