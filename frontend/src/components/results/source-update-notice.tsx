import type { ResultProps } from "@domain/result-view";
import { i18n } from "@/i18n";

const translate = i18n.getFixedT(null, "results");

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
          ? translate("source-documents-changed-generate-a-new-report")
          : translate("generate-a-new-report-to-verify-its-source")}
      </strong>
      <p>
        {sourceStatus === "changed"
          ? translate("documents-were-added-removed-or-edited-after-version", { version: version.version })
          : translate("this-version-has-no-source-inventory-that-can")}{" "}
        {translate("the-saved-report-stays-unchanged-review-the-current")}
      </p>
      {!locked && (
        <div className="actions">
          <button className="secondary" disabled={generating} onClick={() => form.go("review")}>
            {translate("review-current-answers")}
          </button>
          <button className="primary" disabled={generating || !onGenerate} onClick={onGenerate}>
            {generating ? translate("generating") : translate("generate-new-version")}
          </button>
        </div>
      )}
    </section>
  );
}
