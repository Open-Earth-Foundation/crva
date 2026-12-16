import { useState } from "react";
import { optionalSteps, stepNames, type AssessmentForm, type Step } from "@/lib/crva/workflow";
import type { Progress } from "@/lib/crva/progress";
import { Dialog } from "../dialog";
import { StepHeading } from "./fields";
import styles from "./workspace.module.css";

type Props = { form: AssessmentForm; progress: Progress; onGenerate: () => void; pending: boolean };

export function Review({ form, progress, onGenerate, pending }: Props) {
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
      <StepHeading title="Review your CRVA" lead="Check your answers, then generate the CRVA." />
      <section className={`field-card ${styles.progressCard}`} aria-labelledby="review-progress-heading">
        <h2 id="review-progress-heading">Progress by part</h2>
        {progress.progress.map((part) => {
          const firstMissing = progress.missing.find((s) => s[0] === part.id.toLowerCase());
          return (
            <div key={part.id} className={styles.reviewRow}>
              <span>
                {part.id} · {part.title}
              </span>
              <progress
                aria-label={`Required steps completed for ${part.title}`}
                title={`${part.done} of ${part.total} required steps complete`}
                value={part.done}
                max={part.total}
              />
              <div className={styles.reviewStatus}>
                {firstMissing && (
                  <span>
                    {part.done}/{part.total} done · Required items missing
                  </span>
                )}
                {!firstMissing && <span>✓ All required done</span>}
              </div>
              <button
                type="button"
                className={styles.editPart}
                aria-label={`Edit ${part.title}`}
                onClick={() => form.go(firstMissing ?? part.steps[0])}
              >
                Edit
              </button>
            </div>
          );
        })}
      </section>
      <div className={styles.reviewInfo}>
        <section className="field-card">
          <h2>Data age</h2>
          {years.length > 0 && (
            <p>
              {old
                ? "Check documents that are 10 years old or older."
                : "✓ All dated uploads are less than 10 years old."}
              <br />
              <span className="muted">
                {years.length === 1
                  ? `1 dated upload from ${oldest}`
                  : `${years.length} dated uploads · oldest from ${oldest}, newest from ${newest}`}
              </span>
            </p>
          )}
          {!years.length && <p>No dated uploads to check.</p>}
          <button className="link" style={{ justifySelf: "start" }} onClick={() => form.go("sources")}>
            {form.coverage.covered} of {form.coverage.total} essential sources covered · Review sources →
          </button>
        </section>
        <section className="field-card">
          <h2>
            Optional items{" "}
            {optional.every((s) => progress.complete.includes(s)) ? "· all added" : "you can add later"}
          </h2>
          <p className="muted">
            These steps support the full C40 guideline. You can report to GCoM without them.
          </p>
          <details>
            <summary>
              View optional steps ({optional.filter((s) => progress.complete.includes(s)).length}/
              {optional.length})
            </summary>
            {optional.map((s) => (
              <div key={s} className="field-title">
                <span>
                  {progress.complete.includes(s) ? "✓ " : ""}
                  {stepNames[s]}
                </span>
                <button className="link" onClick={() => form.go(s)}>
                  {progress.complete.includes(s) ? "Edit" : "Add"} →
                </button>
              </div>
            ))}
          </details>
        </section>
      </div>
      {progress.unconfirmed.length > 0 && (
        <section className="field-card" aria-labelledby="review-confirmations-heading">
          <h2 id="review-confirmations-heading">Answers to confirm</h2>
          <p className="muted">Review these proposed answers before preparing your CRVA for reporting.</p>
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
                      aria-label={`Review ${count} draft${count === 1 ? "" : "s"} for ${part.title}`}
                      onClick={() => setConfirmPart(part.id)}
                    >
                      Review {count} draft{count === 1 ? "" : "s"}
                    </button>
                  </li>
                );
              })}
          </ul>
        </section>
      )}
      {!progress.ready && (
        <p className="notice">
          You can generate and export a draft with gaps. Complete the required items and confirm the remaining
          drafts before preparing your CRVA for GCoM.
        </p>
      )}
      <footer className={styles.footer}>
        <button type="button" className="secondary" onClick={() => form.go("e2")}>
          ← Back
        </button>
        <button type="button" className="primary" onClick={onGenerate} disabled={pending}>
          {pending ? "Generating…" : form.versions.length ? "Generate a new version" : "Generate CRVA"} →
        </button>
      </footer>
      {confirmPart && (
        <Dialog
          title={`Review part ${confirmPart} · ${keys.length} drafts`}
          onClose={() => setConfirmPart(null)}
          wide
        >
          <p>Check each proposed answer and its source. You can edit an answer in its original step.</p>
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
                    Edit →
                  </button>
                </div>
                <AnswerValue value={answer.value} />
                <div className="field-title">
                  <span className="muted">{answer.sourceLink ?? "Riverton example"}</span>
                  <button className="secondary" onClick={() => form.confirm(key)}>
                    Confirm answer
                  </button>
                </div>
              </section>
            );
          })}
          <div className="actions">
            <button className="secondary" onClick={() => setConfirmPart(null)}>
              Close
            </button>
            {keys.length > 0 && (
              <button
                className="primary"
                onClick={() => {
                  keys.forEach(form.confirm);
                  setConfirmPart(null);
                }}
              >
                Confirm all {keys.length} reviewed drafts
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
