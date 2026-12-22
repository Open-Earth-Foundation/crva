import { useState } from "react";
import { sourceLabel } from "@domain/sources";
import { optionalSteps, stepName, type AssessmentForm, type Step } from "@domain/workflow";
import type { Progress } from "@domain/progress";
import { Dialog } from "../dialog";
import { StepHeading } from "./fields";
import styles from "./workspace.module.css";
import { useTranslation } from "react-i18next";

type Props = { form: AssessmentForm; progress: Progress; onGenerate?: () => void; pending?: boolean };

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
      <section className={`field-card ${styles.progressCard}`} aria-labelledby="review-progress-heading">
        <h2 id="review-progress-heading">{t("progress-by-part")}</h2>
        {progress.progress.map((part) => {
          const firstMissing = progress.missing.find((s) => s[0] === part.id.toLowerCase());
          return (
            <div key={part.id} className={styles.reviewRow}>
              <span>{part.id} · {part.title}</span>
              <progress aria-label={t("required-steps-completed-for", { title: part.title })}
                title={t("of-required-steps-complete", { done: part.done, total: part.total })} value={part.done}
                max={part.total} />
              <div className={styles.reviewStatus}>
                {firstMissing && (<span>{part.done}/{part.total} {t("done-required-items-missing")}</span>)}
                {!firstMissing && <span>{t("all-required-done")}</span>}
              </div>
              <button type="button" className={styles.editPart} aria-label={t("edit", { title: part.title })}
                onClick={() => form.go(firstMissing ?? part.steps[0])}>
                {t("edit-2")}
              </button>
            </div>
          );
        })}
      </section>
      <div className={styles.reviewInfo}>
        <section className="field-card">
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
          <button className="link" style={{ justifySelf: "start" }} onClick={() => form.go("sources")}>
            {form.coverage.covered} {t("of")} {form.coverage.total} {t("essential-sources-covered-review-sources")}
          </button>
        </section>
        <section className="field-card">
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
                <button className="link" onClick={() => form.go(s)}>
                  {progress.complete.includes(s) ? t("edit-2") : t("add")} →
                </button>
              </div>
            ))}
          </details>
        </section>
      </div>
      {progress.unconfirmed.length > 0 && (
        <section className="field-card" aria-labelledby="review-confirmations-heading">
          <h2 id="review-confirmations-heading">{t("answers-to-confirm")}</h2>
          <p className="muted">{t("review-these-proposed-answers-before-preparing-your-crva")}</p>
          <ul className={styles.draftReview}>
            {progress.progress.map(part => {
              const count = drafts[part.id]?.length;
              if (!count) return null;
              return (
                <li key={part.id}>
                  <span>{part.id} · {part.title}</span>
                  <button type="button" className="secondary"
                    aria-label={t("review-draft-for", { value1: count, value2: count === 1 ? "" : "s", title: part.title })}
                    onClick={() => setConfirmPart(part.id)}>
                    {t("review")} {count} {t("draft")}{count === 1 ? "" : "s"}
                  </button>
                </li>
              );
            })}
          </ul>
        </section>
      )}
      {!progress.ready && (<p className="notice">{t("you-can-generate-and-export-a-draft-with-2")}</p>)}
      <footer className={styles.footer}>
        <button type="button" className="secondary" onClick={() => form.go("e2")}>{t("back")}</button>
        <button type="button" className="primary" onClick={onGenerate} disabled={pending || !onGenerate}>
          {pending ? t("generating") : form.versions.length ? t("generate-a-new-version") : t("generate-crva")} →
        </button>
      </footer>
      {confirmPart && (
        <Dialog title={t("review-part-drafts", { confirmPart, keysCount: keys.length })} onClose={() => setConfirmPart(null)} wide >
          <p>{t("check-each-proposed-answer-and-its-source-you")}</p>
          {keys.map((key) => {
            const answer = form.answers[key];
            const [step, ...path] = key.split(".");
            return (
              <section className="field-card" key={key}>
                <div className="field-title">
                  <strong>{stepName(step as Step)} · {path.join(" / ").replaceAll("_", " ")}</strong>
                  <button className="link" onClick={() => form.go(step as Step)}>{t("edit-3")}</button>
                </div>
                <AnswerValue value={answer.value} />
                <div className="field-title">
                  <span className="muted">{answer.sourceLink ? sourceLabel(form, answer.sourceLink) : t("no-source")}</span>
                  <button className="secondary" onClick={() => form.confirm(key)}>{t("confirm-answer")}</button>
                </div>
              </section>
            );
          })}
          <div className="actions">
            <button className="secondary" onClick={() => setConfirmPart(null)}>{t("close")}</button>
            {keys.length > 0 && (
              <button className="primary" onClick={() => { keys.forEach(form.confirm); setConfirmPart(null); }}>
                {t("confirm-all")} {keys.length} {t("reviewed-drafts")}
              </button>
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
