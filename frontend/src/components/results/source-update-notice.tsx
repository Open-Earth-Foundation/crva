import { Alert, Button } from "@open-earth-foundation/gds-react";
import type { ResultProps } from "@domain/result-view";
import { useTranslation } from "react-i18next";

export function SourceUpdateNotice({ current, changed, version, form, onGenerate, generating }: ResultProps) {
  const { t } = useTranslation("results");
  if (!current || changed?.length === 0) return null;
  // What changed picks the text. Without an answer from the service, nothing is claimed.
  const what = !changed ? "unknown" : changed.length > 1 ? "both" : changed[0];
  const locked = form.crva.status === "ready_to_report";
  return (
    <Alert kind="warning" data-export-exclude title={t(`outdated-${what}`)}>
      <p>
        {t(`outdated-${what}-detail`, { version: version.version })}{" "}
        {t("the-saved-report-stays-unchanged-review-the-current")}
      </p>
      {!locked && (
        <div className="actions">
          <Button variant="secondary" disabled={generating} onClick={() => form.go("review")}>{t("review-current-answers")}</Button>
          <Button variant="primary" disabled={generating || !onGenerate} onClick={onGenerate}>
            {generating ? t("generating") : t("generate-new-version")}
          </Button>
        </div>
      )}
    </Alert>
  );
}
