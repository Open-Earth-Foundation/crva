import { useState } from "react";
import type { Progress } from "@domain/progress";
import {
  adjacent,
  isStep,
  optionalSteps,
  required,
  stepNames,
  type AssessmentForm,
  type Screen,
} from "@domain/workflow";
import { contextDemo } from "@/lib/crva/context-demo";
import { climateDemo } from "@/lib/crva/climate-demo";
import { prioritiesDemo } from "@/lib/crva/priorities-demo";
import styles from "./workspace.module.css";
import { i18n } from "@/i18n";

const translate = i18n.getFixedT(null, "assessment");

type Props = { form: AssessmentForm; progress: Progress; screen: Screen };

function PartIcon({ name }: { name: string }) {
  if (name === "Dashboard")
    return (
      <svg viewBox="0 0 16 16" height="14" width="14" aria-hidden="true">
        <path d="M1 14h14M4 13V6m4 7V2m4 11V8" stroke="currentColor" fill="none" />
      </svg>
    );
  if (name === "Review")
    return (
      <svg viewBox="0 0 16 16" height="14" width="14" aria-hidden="true">
        <path d="M5 3H3v11h10V3h-2M6 2h4v3H6zM5 8h6m-6 3h4" stroke="currentColor" fill="none" />
      </svg>
    );
  return name;
}

export function Stepper({ form, progress, screen }: Props) {
  const [expanded, setExpanded] = useState(false);
  const part = progress.progress.find((p) => isStep(screen) && screen[0].toUpperCase() === p.id);
  const items = [
    ...progress.progress.map((p) => ({
      name: p.title,
      id: p.id,
      done: p.done === p.total && !progress.unconfirmed.some((k) => k.startsWith(p.id.toLowerCase())),
      current: p.id === part?.id,
      target: p.steps.find(required) ?? p.steps[0],
    })),
    {
      name: translate("review"),
      id: "Review",
      done: form.versions.length > 0,
      current: screen === "review",
      target: "review" as const,
    },
    { name: translate("dashboard"), id: "Dashboard", done: false, current: screen === "dash", target: "dash" as const },
  ];
  return (
    <nav className={styles.stepper} aria-label={translate("crva-steps")} data-expanded={expanded}>
      <button
        className={styles.menu}
        aria-expanded={expanded}
        type="button"
        onClick={() => setExpanded(!expanded)}
      >
        <span>{part ? part.id + " · " + part.title : screen === "review" ? translate("review") : translate("dashboard")}</span>
        <span>{expanded ? translate("hide-steps") : translate("all-steps")}</span>
      </button>
      <ol>
        {items.map((item) => (
          <li key={item.id}>
            <button
              type="button"
              aria-current={item.current ? "step" : undefined}
              disabled={
                item.target === "dash" ? !form.versions.length : form.crva.status === "ready_to_report"
              }
              onClick={() => form.go(item.target)}
            >
              <span className={styles.dot} data-filled={item.current || item.done} aria-hidden="true">
                {item.done && !item.current ? "✓" : <PartIcon name={item.id} />}
              </span>
              {item.name}
              {item.done && !item.current && <span className="sr-only"> {translate("completed")}</span>}
            </button>
          </li>
        ))}
      </ol>
      {part && (
        <div className={styles.substeps}>
          <span>{part.id} {translate("steps")}</span>
          {part.steps.map((step) => (
            <button
              key={step}
              onClick={() => form.go(step)}
              aria-current={screen === step ? "step" : undefined}
            >
              {progress.complete.includes(step) &&
                !progress.unconfirmed.some((k) => k.startsWith(step + ".")) &&
                screen !== step && <span aria-hidden>✓ </span>}
              {stepNames[step]}
              {optionalSteps.has(step) ? translate("optional-2") : ""}
            </button>
          ))}
        </div>
      )}
    </nav>
  );
}

export function Demo({ form }: Pick<Props, "form">) {
  const fill = form.step.startsWith("a")
    ? contextDemo
    : /^(b|c)/.test(form.step)
      ? climateDemo
      : prioritiesDemo;
  return (
    <div className={styles.demo}>
      <span>
        <strong>{translate("demo-only")}</strong> {translate("fills-empty-fields-with-riverton-examples")}
      </span>
      <button className="secondary" onClick={() => fill(form)}>
        {translate("autofill-this-screen")}
      </button>
    </div>
  );
}

export function StepFooter({ form, progress }: Omit<Props, "screen">) {
  const { previous, next } = adjacent(form.step);
  return (
    <footer className={styles.footer}>
      <button type="button" className="secondary" onClick={() => form.go(previous)}>
        {translate("back")}
      </button>
      {!progress.complete.includes(form.step) && required(form.step) && (
        <span className="muted">{translate("you-can-come-back-to-missing-answers")}</span>
      )}
      <button type="button" className="primary" onClick={() => form.go(next)}>
        {next === "review" ? translate("review-your-crva") : translate("next")} →
      </button>
    </footer>
  );
}
