import type { ReactNode } from "react";

import { Draft } from "@/components/clima/suggestions";
import { SourceLink } from "@/components/assessment/fields";
import type { AssessmentForm } from "@domain/workflow";
import { populationFigureIssue, type PopulationFigure } from "@domain/context-model";

import styles from "./context.module.css";
import { useTranslation } from "react-i18next";

export function ContextCard({ title, note, form, name, status, sourceHint, children }: {
  title: string; note?: string; form?: AssessmentForm; name?: string; status?: ReactNode; sourceHint?: string; children: ReactNode;
}) {
  const { t } = useTranslation("context");
  return (
    <section className="field-card">
      <div className={styles.title}>
        <span><h2>{title}</h2>{" "}<span className={styles.note}>{note ?? t("required")}</span></span>
        {status ?? (form && name ? <Draft form={form} name={name} /> : null)}
      </div>
      {children}
      {form && name && sourceHint && <SourceLink form={form} name={name} hint={sourceHint} />}
    </section>
  );
}

export function TextAnswer({ form, name, label, placeholder = "", rows = 3, list = false }: {
  form: AssessmentForm; name: string; label: string; placeholder?: string; rows?: number; list?: boolean;
}) {
  const raw = form.value<string | string[]>(name, "");
  const value = Array.isArray(raw) ? raw.map((line) => `• ${line}`).join("\n") : (raw ?? "");
  return (
    <textarea aria-label={label} rows={rows} placeholder={placeholder} value={value} onChange={(event) =>
        form.set(name, list ? event.target.value.split("\n").map((line) => line.replace(/^\s*[•-]\s*/, "")) : event.target.value)
      } />
  );
}

export function FigureInput({ label, value, onChange, unit = "", placeholder = "—", accessibleLabel, validation }: {
  label: string; value: string | number | undefined;
  onChange: (value: string) => void;
  unit?: string; placeholder?: string; accessibleLabel?: string; validation?: PopulationFigure;
}) {
  const issue = validation && value !== undefined && value !== "" ? populationFigureIssue(value, validation) : undefined;
  return (
    <label className={styles.figure}>
      <span>{label}</span>
      <span className={styles.unit}>
        <input aria-label={accessibleLabel ?? label} value={value ?? ""} placeholder={placeholder}
          onChange={(event) => onChange(event.target.value)} inputMode={validation === "year" ? "numeric" : "decimal"}
          aria-invalid={!!issue} />
        {unit && <span>{unit}</span>}
      </span>
      {issue && <span className={styles.error}>{issue}</span>}
    </label>
  );
}

export function GivenSource({ children }: { children: ReactNode }) {
  const { t } = useTranslation("context");
  return (
    <p className={styles.source}>
      {t("source")}{" "}
      <span className={styles.sourceTag}>
        <svg aria-hidden="true" viewBox="0 0 16 16" width="12" height="12" fill="none" stroke="currentColor">
          <path d="M4 1.5h5l3 3v10H4z M9 1.5v3h3" />
        </svg>
        {children}
      </span>
    </p>
  );
}

export function Stronger({ form, added, children }: { form: AssessmentForm; added: boolean; children: ReactNode; }) {
  const { t } = useTranslation("context");
  return (
    <details className={styles.strong}>
      <summary>
        <div>
          <strong>{t("make-this-stronger-optional")}</strong>
          <p>
            {t("not-needed-for-your-results-or-to-report")}{" "}
            {form.clima ? t("clima-filled-these-from-your-sources") : t("add-them-now-or-later-from-your-dashboard")}
          </p>
        </div>
        <span>{added ? 1 : 0} {t("of-1-added")}</span>
      </summary>
      <div className={styles.strongContent}>{children}</div>
    </details>
  );
}

export function SupportingText({ form, name, title, placeholder, hint }: {
  form: AssessmentForm; name: string; title: string; placeholder: string; hint?: string;
}) {
  const { t } = useTranslation("context");
  return (
    <Stronger form={form} added={!!form.value(name, "")}>
      <ContextCard title={title} note={t("optional-raises-your-c40-assessment-level")} form={form} name={name}>
        <TextAnswer form={form} name={name} label={title} placeholder={placeholder} />
        <SourceLink form={form} name={name} hint={hint} />
      </ContextCard>
    </Stronger>
  );
}
