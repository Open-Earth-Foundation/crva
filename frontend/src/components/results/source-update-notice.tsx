import type { ResultProps } from "@domain/result-view";
import { i18n } from "@/i18n";

const t = i18n.getFixedT(null, "results");

export function SourceUpdateNotice({ current, sourceStatus, version, form, onGenerate, generating }: ResultProps) {
  if (!current || !sourceStatus || sourceStatus === "current") return null;
  const locked = form.crva.status === "ready_to_report";
  return (
    <section className="notice" role="status" data-export-exclude>
      <strong>
        {sourceStatus === "changed"
          ? t("source-documents-changed-generate-a-new-report")
          : t("generate-a-new-report-to-verify-its-source")}
      </strong>
      <p>
        {sourceStatus === "changed"
          ? t("documents-were-added-removed-or-edited-after-version", { version: version.version })
          : t("this-version-has-no-source-inventory-that-can")}{" "}
        {t("the-saved-report-stays-unchanged-review-the-current")}
      </p>
      {!locked && (
        <div className="actions">
          <button className="secondary" disabled={generating} onClick={() => form.go("review")}>{t("review-current-answers")}</button>
          <button className="primary" disabled={generating || !onGenerate} onClick={onGenerate}>
            {generating ? t("generating") : t("generate-new-version")}
          </button>
        </div>
      )}
    </section>
  );
}
