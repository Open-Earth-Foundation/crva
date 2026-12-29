import { Alert, Button, Card, ProgressBar } from "@open-earth-foundation/gds-react";
import { useState } from "react";
import { sourceLabel } from "@domain/sources";
import { optionalSteps, stepName, type AssessmentForm, type Step } from "@domain/workflow";
import type { Progress } from "@domain/progress";
import { Dialog } from "../dialog";
import { StepHeading } from "./fields";
import styles from "./workspace.module.css";
import { useTranslation } from "react-i18next";

type Props = { form: AssessmentForm; progress: Progress; onGenerate: () => void; pending: boolean };

export function Review({ form, progress, onGenerate, pending }: Props) {
  const { t } = useTranslation("assessment");
  const [confirmPart, setConfirmPart] = useState<string | null>(null);
  const years = form.documents.flatMap((d) => (d.details.year ? [d.details.year] : []));
  const oldest = Math.min(...years);
  const newest = Math.max(...years);
  const old = new Date().getFullYear() - oldest >= 10;
  const drafts = Object.groupBy(progress.unconfirmed, key => key[0].toUpperCase());
  const keys = confirmPart ? drafts[confirmPart] ?? [] : [];
  const optional = Array.from(optionalSteps);
  const added = optional.filter(step => progress.complete.includes(step)).length;
  return (
    <>
      <StepHeading title={t("review-your-crva")} lead={t("check-your-answers-then-generate-the-crva")} />
      <Card aria-labelledby="review-progress-heading"><div className={`stack ${styles.progressCard}`}>
        <h2 id="review-progress-heading">{t("progress-by-part")}</h2>
        {progress.progress.map((part) => {
          const firstMissing = progress.missing.find((s) => s[0] === part.id.toLowerCase());
          return (
            <div key={part.id} className={styles.reviewRow}>
              <span>{part.id} · {part.title}</span>
              <ProgressBar aria-label={t("required-steps-completed-for", { title: part.title })}
                title={t("of-required-steps-complete", { done: part.done, total: part.total })} value={part.done}
                max={Math.max(part.total, 1)} />
              <div className={styles.reviewStatus}>
                {firstMissing && (<span>{part.done}/{part.total} {t("done-required-items-missing")}</span>)}
                {!firstMissing && <span>{t("all-required-done")}</span>}
              </div>
              <Button type="button" variant="secondary" size="sm" className={styles.editPart} aria-label={t("edit", { title: part.title })}
                onClick={() => form.go(firstMissing ?? part.steps[0])}>
                {t("edit-2")}
              </Button>
            </div>
          );
        })}
      </div></Card>
      <div className={styles.reviewInfo}>
        <Card><div className="stack">
          <h2>{t("data-age")}</h2>
          {years.length > 0 && (
            <p>
              {old ? t("check-documents-that-are-10-years-old-or") : t("all-dated-uploads-are-less-than-10-years")}
              <br />
              <span className="muted">
                {years.length === 1
                  ? t("1-dated-upload-from", { oldest })
                  : t("dated-uploads-oldest-from-newest-from", { yearsCount: years.length, oldest, newest })}
              </span>
            </p>
          )}
          {!years.length && <p>{t("no-dated-uploads-to-check")}</p>}
          <Button variant="tertiary" size="sm" style={{ justifySelf: "start" }} onClick={() => form.go("sources")}>
            {form.coverage.covered} {t("of")} {form.coverage.total} {t("essential-sources-covered-review-sources")}
          </Button>
        </div></Card>
        <Card><div className="stack">
          <h2>
            {t("optional-items")}{" "}
            {added === optional.length ? t("all-added") : t("you-can-add-later")}
          </h2>
          <p className="muted">{t("these-steps-support-the-full-c40-guideline-you")}</p>
          <details>
            <summary>{t("view-optional-steps")}{added}/{optional.length})</summary>
            {optional.map((s) => (
              <div key={s} className="field-title">
                <span>{progress.complete.includes(s) && "✓ "}{stepName(s)}</span>
                <Button variant="tertiary" size="sm" onClick={() => form.go(s)}>
                  {progress.complete.includes(s) ? t("edit-2") : t("add")} →
                </Button>
              </div>
            ))}
          </details>
        </div></Card>
      </div>
      {progress.unconfirmed.length > 0 && (
        <Card aria-labelledby="review-confirmations-heading"><div className="stack">
          <h2 id="review-confirmations-heading">{t("answers-to-confirm")}</h2>
          <p className="muted">{t("review-these-proposed-answers-before-preparing-your-crva")}</p>
          <ul className={styles.draftReview}>
            {progress.progress.map(part => {
              const count = drafts[part.id]?.length;
              if (!count) return null;
              return (
                <li key={part.id}>
                  <span>{part.id} · {part.title}</span>
                  <Button type="button" variant="secondary"
                    aria-label={t("review-draft-for", { value1: count, value2: count === 1 ? "" : "s", title: part.title })}
                    onClick={() => setConfirmPart(part.id)}>
                    {t("review")} {count} {t("draft")}{count === 1 ? "" : "s"}
                  </Button>
                </li>
              );
            })}
          </ul>
        </div></Card>
      )}
      {!progress.ready && (<Alert kind="warning" role="note" title={t("you-can-generate-and-export-a-draft-with-2")} />)}
      <footer className={styles.footer}>
        <Button type="button" variant="secondary" onClick={() => form.go("e2")}>{t("back")}</Button>
        <Button type="button" variant="primary" onClick={onGenerate} disabled={pending}>
          {pending ? t("generating") : form.versions.length ? t("generate-a-new-version") : t("generate-crva")} →
        </Button>
      </footer>
      {confirmPart && (
        <Dialog title={t("review-part-drafts", { confirmPart, keysCount: keys.length })} onClose={() => setConfirmPart(null)} wide >
          <p>{t("check-each-proposed-answer-and-its-source-you")}</p>
          {keys.map((key) => {
            const answer = form.answers[key];
            const [step, ...path] = key.split(".");
            return (
              <Card key={key}><div className="stack">
                <div className="field-title">
                  <strong>{stepName(step as Step)} · {path.join(" / ").replaceAll("_", " ")}</strong>
                  <Button variant="tertiary" size="sm" onClick={() => form.go(step as Step)}>{t("edit-3")}</Button>
                </div>
                <AnswerValue value={answer.value} />
                <div className="field-title">
                  <span className="muted">{answer.sourceLink ? sourceLabel(form, answer.sourceLink) : t("no-source")}</span>
                  <Button variant="secondary" onClick={() => form.confirm(key)}>{t("confirm-answer")}</Button>
                </div>
              </div></Card>
            );
          })}
          <div className="actions">
            <Button variant="secondary" onClick={() => setConfirmPart(null)}>{t("close")}</Button>
            {keys.length > 0 && (
              <Button variant="primary" onClick={() => { keys.forEach(form.confirm); setConfirmPart(null); }}>
                {t("confirm-all")} {keys.length} {t("reviewed-drafts")}
              </Button>
            )}
          </div>
        </Dialog>
      )}
    </>
  );
}

function AnswerValue({ value }: { value: unknown }) {
  if (Array.isArray(value))
    return (<ul>{value.map((item, index) => (<li key={index}><AnswerValue value={item} /></li>))}</ul>);
  if (value && typeof value === "object")
    return (
      <dl>
        {Object.entries(value).map(([field, item]) => (
          <div key={field}>
            <dt className="muted">{field.replace(/([A-Z])/g, " $1").replaceAll("_", " ")}</dt>
            <dd><AnswerValue value={item} /></dd>
          </div>
        ))}
      </dl>
    );
  return <span>{String(value ?? "—").replaceAll("_", " ")}</span>;
}
