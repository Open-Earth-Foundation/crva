import { Button } from "@open-earth-foundation/gds-react";
import { useState } from "react";
import type { Progress } from "@domain/progress";
import { adjacent, isStep, optionalSteps, required, stepName, type AssessmentForm, type Screen } from "@domain/workflow";
import { contextDemo } from "@/lib/crva/context-demo";
import { climateDemo } from "@/lib/crva/climate-demo";
import { prioritiesDemo } from "@/lib/crva/priorities-demo";
import styles from "./workspace.module.css";
import { useTranslation } from "react-i18next";

type Props = { form: AssessmentForm; progress: Progress; screen: Screen };

function PartIcon({ name }: { name: string }) {
  if (name !== "Dashboard" && name !== "Review") return name;
  const path = name === "Dashboard" ? "M1 14h14M4 13V6m4 7V2m4 11V8" : "M5 3H3v11h10V3h-2M6 2h4v3H6zM5 8h6m-6 3h4";
  return (
    <svg viewBox="0 0 16 16" height="14" width="14" aria-hidden="true">
      <path d={path} stroke="currentColor" fill="none" />
    </svg>
  );
}

export function Stepper({ form, progress, screen }: Props) {
  const { t } = useTranslation("assessment");
  const [expanded, setExpanded] = useState(false);
  const part = progress.progress.find((p) => isStep(screen) && screen[0].toUpperCase() === p.id);
  const items = [
    ...progress.progress.map((p) => ({
      name: p.title, id: p.id,
      done: p.done === p.total && !progress.unconfirmed.some((k) => k.startsWith(p.id.toLowerCase())),
      current: p.id === part?.id, target: p.steps.find(required) ?? p.steps[0],
    })),
    { name: t("review"), id: "Review", done: form.versions.length > 0, current: screen === "review", target: "review" as const },
    { name: t("dashboard"), id: "Dashboard", done: false, current: screen === "dash", target: "dash" as const },
  ];
  return (
    <nav className={styles.stepper} aria-label={t("crva-steps")} data-expanded={expanded}>
      <button className={styles.menu} aria-expanded={expanded} type="button" onClick={() => setExpanded(!expanded)}>
        <span>{part ? part.id + " · " + part.title : screen === "review" ? t("review") : t("dashboard")}</span>
        <span>{expanded ? t("hide-steps") : t("all-steps")}</span>
      </button>
      <ol>
        {items.map((item) => (
          <li key={item.id}>
            <button type="button" aria-current={item.current ? "step" : undefined}
              disabled={ item.target === "dash" ? !form.versions.length : form.crva.status === "ready_to_report" }
              onClick={() => form.go(item.target)}>
              <span className={styles.dot} data-filled={item.current || item.done} aria-hidden="true">
                {item.done && !item.current ? "✓" : <PartIcon name={item.id} />}
              </span>
              {item.name}
              {item.done && !item.current && <span className="sr-only"> {t("completed")}</span>}
            </button>
          </li>
        ))}
      </ol>
      {part && (
        <div className={styles.substeps}>
          <span>{part.id} {t("steps")}</span>
          {part.steps.map((step) => (
            <button key={step} onClick={() => form.go(step)} aria-current={screen === step ? "step" : undefined}>
              {progress.complete.includes(step) && !progress.unconfirmed.some((k) => k.startsWith(step + ".")) && screen !== step && <span aria-hidden>✓ </span>}
              {stepName(step)}
              {optionalSteps.has(step) ? t("optional-2") : ""}
            </button>
          ))}
        </div>
      )}
    </nav>
  );
}

export function Demo({ form }: Pick<Props, "form">) {
  const { t } = useTranslation("assessment");
  const fill = form.step.startsWith("a") ? contextDemo : /^(b|c)/.test(form.step) ? climateDemo : prioritiesDemo;
  return (
    <div className={styles.demo}>
      <span><strong>{t("demo-only")}</strong> {t("fills-empty-fields-with-examples")}</span>
      <Button variant="secondary" onClick={() => fill(form)}>{t("autofill-this-screen")}</Button>
    </div>
  );
}

export function StepFooter({ form, progress }: Omit<Props, "screen">) {
  const { t } = useTranslation("assessment");
  const { previous, next } = adjacent(form.step);
  return (
    <footer className={styles.footer}>
      <Button type="button" variant="secondary" onClick={() => form.go(previous)}>{t("back")}</Button>
      {!progress.complete.includes(form.step) && required(form.step) && (
        <span className="muted">{t("you-can-come-back-to-missing-answers")}</span>
      )}
      <Button type="button" variant="primary" onClick={() => form.go(next)}>
        {next === "review" ? t("review-your-crva") : t("next")} →
      </Button>
    </footer>
  );
}
