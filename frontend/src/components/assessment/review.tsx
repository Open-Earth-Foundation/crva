import { useState } from "react";
import { optionalSteps, stepNames, type AssessmentForm, type Step } from "@domain/workflow";
import type { Progress } from "@domain/progress";
import { Dialog } from "../dialog";
import { StepHeading } from "./fields";
import styles from "./workspace.module.css";
import { i18n } from "@/i18n";

const translate = i18n.getFixedT(null, "assessment");

type Props = { form: AssessmentForm; progress: Progress; onGenerate: () => void; canGenerate?: boolean; pending: boolean };

export function Review({ form, progress, onGenerate, pending, canGenerate = true }: Props) {
  const [confirmPart, setConfirmPart] = useState<string | null>(null);
  const years = form.documents.flatMap((d) => (d.details.year ? [d.details.year] : []));
  const oldest = Math.min(...years);
  const newest = Math.max(...years);
  const old = new Date().getFullYear() - oldest >= 10;
  const draftKeys = (id: string) => progress.unconfirmed.filter((key) => key[0] === id.toLowerCase());
  const optional = Array.from(optionalSteps);
  const keys = confirmPart ? draftKeys(confirmPart) : [];
  return (
    <>
      <StepHeading title={translate("review-your-crva")} lead={translate("check-your-answers-then-generate-the-crva")} />
      <section className={`field-card ${styles.progressCard}`} aria-labelledby="review-progress-heading">
        <h2 id="review-progress-heading">{translate("progress-by-part")}</h2>
        {progress.progress.map((part) => {
          const firstMissing = progress.missing.find((s) => s[0] === part.id.toLowerCase());
          return (
            <div key={part.id} className={styles.reviewRow}>
              <span>
                {part.id} · {part.title}
              </span>
              <progress
                aria-label={translate("required-steps-completed-for", { title: part.title })}
                title={translate("of-required-steps-complete", { done: part.done, total: part.total })}
                value={part.done}
                max={part.total}
              />
              <div className={styles.reviewStatus}>
                {firstMissing && (
                  <span>
                    {part.done}/{part.total} {translate("done-required-items-missing")}
                  </span>
                )}
                {!firstMissing && <span>{translate("all-required-done")}</span>}
              </div>
              <button
                type="button"
                className={styles.editPart}
                aria-label={translate("edit", { title: part.title })}
                onClick={() => form.go(firstMissing ?? part.steps[0])}
              >
                {translate("edit-2")}
              </button>
            </div>
          );
        })}
      </section>
      <div className={styles.reviewInfo}>
        <section className="field-card">
          <h2>{translate("data-age")}</h2>
          {years.length > 0 && (
            <p>
              {old
                ? translate("check-documents-that-are-10-years-old-or")
                : translate("all-dated-uploads-are-less-than-10-years")}
              <br />
              <span className="muted">
                {years.length === 1
                  ? translate("1-dated-upload-from", { oldest })
                  : translate("dated-uploads-oldest-from-newest-from", { yearsCount: years.length, oldest, newest })}
              </span>
            </p>
          )}
          {!years.length && <p>{translate("no-dated-uploads-to-check")}</p>}
          <button className="link" style={{ justifySelf: "start" }} onClick={() => form.go("sources")}>
            {form.coverage.covered} {translate("of")} {form.coverage.total} {translate("essential-sources-covered-review-sources")}
          </button>
        </section>
        <section className="field-card">
          <h2>
            {translate("optional-items")}{" "}
            {optional.every((s) => progress.complete.includes(s)) ? translate("all-added") : translate("you-can-add-later")}
          </h2>
          <p className="muted">
            {translate("these-steps-support-the-full-c40-guideline-you")}
          </p>
          <details>
            <summary>
              {translate("view-optional-steps")}{optional.filter((s) => progress.complete.includes(s)).length}/
              {optional.length})
            </summary>
            {optional.map((s) => (
              <div key={s} className="field-title">
                <span>
                  {progress.complete.includes(s) ? "✓ " : ""}
                  {stepNames[s]}
                </span>
                <button className="link" onClick={() => form.go(s)}>
                  {progress.complete.includes(s) ? translate("edit-2") : translate("add")} →
                </button>
              </div>
            ))}
          </details>
        </section>
      </div>
      {progress.unconfirmed.length > 0 && (
        <section className="field-card" aria-labelledby="review-confirmations-heading">
          <h2 id="review-confirmations-heading">{translate("answers-to-confirm")}</h2>
          <p className="muted">{translate("review-these-proposed-answers-before-preparing-your-crva")}</p>
          <ul className={styles.draftReview}>
            {progress.progress
              .filter((part) => draftKeys(part.id).length > 0)
              .map((part) => {
                const count = draftKeys(part.id).length;
                return (
                  <li key={part.id}>
                    <span>
                      {part.id} · {part.title}
                    </span>
                    <button
                      type="button"
                      className="secondary"
                      aria-label={translate("review-draft-for", { value1: count, value2: count === 1 ? "" : "s", title: part.title })}
                      onClick={() => setConfirmPart(part.id)}
                    >
                      {translate("review")} {count} {translate("draft")}{count === 1 ? "" : "s"}
                    </button>
                  </li>
                );
              })}
          </ul>
        </section>
      )}
      {!progress.ready && (
        <p className="notice">
          {translate("you-can-generate-and-export-a-draft-with-2")}
        </p>
      )}
      <footer className={styles.footer}>
        <button type="button" className="secondary" onClick={() => form.go("e2")}>
          {translate("back")}
        </button>
        <button type="button" className="primary" onClick={onGenerate} disabled={pending || !canGenerate}>
          {pending ? translate("generating") : form.versions.length ? translate("generate-a-new-version") : translate("generate-crva")} →
        </button>
      </footer>
      {confirmPart && (
        <Dialog
          title={translate("review-part-drafts", { confirmPart, keysCount: keys.length })}
          onClose={() => setConfirmPart(null)}
          wide
        >
          <p>{translate("check-each-proposed-answer-and-its-source-you")}</p>
          {keys.map((key) => {
            const answer = form.answers[key];
            const [step, ...path] = key.split(".");
            return (
              <section className="field-card" key={key}>
                <div className="field-title">
                  <strong>
                    {stepNames[step as Step]} · {path.join(" / ").replaceAll("_", " ")}
                  </strong>
                  <button className="link" onClick={() => form.go(step as Step)}>
                    {translate("edit-3")}
                  </button>
                </div>
                <AnswerValue value={answer.value} />
                <div className="field-title">
                  <span className="muted">{answer.sourceLink ?? translate("riverton-example")}</span>
                  <button className="secondary" onClick={() => form.confirm(key)}>
                    {translate("confirm-answer")}
                  </button>
                </div>
              </section>
            );
          })}
          <div className="actions">
            <button className="secondary" onClick={() => setConfirmPart(null)}>
              {translate("close")}
            </button>
            {keys.length > 0 && (
              <button
                className="primary"
                onClick={() => {
                  keys.forEach(form.confirm);
                  setConfirmPart(null);
                }}
              >
                {translate("confirm-all")} {keys.length} {translate("reviewed-drafts")}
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
    return (
      <ul>
        {value.map((item, index) => (
          <li key={index}>
            <AnswerValue value={item} />
          </li>
        ))}
      </ul>
    );
  if (value && typeof value === "object")
    return (
      <dl>
        {Object.entries(value).map(([field, item]) => (
          <div key={field}>
            <dt className="muted">{field.replace(/([A-Z])/g, " $1").replaceAll("_", " ")}</dt>
            <dd>
              <AnswerValue value={item} />
            </dd>
          </div>
        ))}
      </dl>
    );
  return <span>{String(value ?? "—").replaceAll("_", " ")}</span>;
}
