import { Button, Steps, type StepProgress } from "@open-earth-foundation/gds-react";
import { useState } from "react";
import type { Progress } from "@domain/progress";
import { adjacent, isStep, optionalSteps, required, stepName, type AssessmentForm, type Screen } from "@domain/workflow";
import { contextDemo } from "@/lib/crva/context-demo";
import { climateDemo } from "@/lib/crva/climate-demo";
import { prioritiesDemo } from "@/lib/crva/priorities-demo";
import styles from "./workspace.module.css";
import { useTranslation } from "react-i18next";

type Props = { form: AssessmentForm; progress: Progress; screen: Screen };

export function Stepper({ form, progress, screen }: Props) {
  const { t } = useTranslation("assessment");
  const [expanded, setExpanded] = useState(false);
  const part = progress.progress.find((p) => isStep(screen) && screen[0].toUpperCase() === p.id);
  const items: { name: string; id: string; current: boolean; target: Screen; progress?: StepProgress; value?: number; status?: string; signal?: string }[] = [
    ...progress.progress.map((p) => {
      const pending = progress.unconfirmed.some((k) => k.startsWith(p.id.toLowerCase()));
      const filled = p.done === p.total, done = filled && !pending;
      return {
        name: `${p.id} · ${p.title}`, id: p.id, current: p.id === part?.id, target: p.steps.find(required) ?? p.steps[0],
        progress: done ? "complete" as const : p.done ? "in-progress" as const : "not-started" as const,
        value: p.total ? Math.round((p.done / p.total) * 100) : 0, status: `${p.done}/${p.total}`,
        // Only where the count looks finished: a part still being filled already shows what is left.
        signal: filled && pending ? t("needs-confirmation") : undefined,
      };
    }),
    { name: t("review"), id: "Review", current: screen === "review", target: "review",
      progress: form.versions.length ? "complete" : undefined },
    { name: t("dashboard"), id: "Dashboard", current: screen === "dash", target: "dash" },
  ];
  return (
    <div className={styles.stepper} data-expanded={expanded}>
      <button className={styles.menu} aria-expanded={expanded} type="button" onClick={() => setExpanded(!expanded)}>
        <span>{part ? part.id + " · " + part.title : screen === "review" ? t("review") : t("dashboard")}</span>
        <span>{expanded ? t("hide-steps") : t("all-steps")}</span>
      </button>
      <Steps aria-label={t("crva-steps")}>
        {items.map((item) => (
          <Steps.Step key={item.id} current={item.current} progress={item.progress} value={item.value} status={item.status}
            signal={item.signal}
            render={<button type="button" disabled={item.target === "dash" ? !form.versions.length : form.crva.status === "ready_to_report"}
              onClick={() => form.go(item.target)} />}>
            {item.name}
          </Steps.Step>
        ))}
      </Steps>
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
    </div>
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
