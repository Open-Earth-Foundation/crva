"use client";

import { Badge, Card as GdsCard, Icon as GdsIcon } from "@open-earth-foundation/gds-react";
import { type ReactNode } from "react";
import { Draft } from "@/components/clima/suggestions";
import { SourceLink } from "@/components/assessment/fields";
import { cityArea, type AssessmentForm } from "@domain/workflow";
import { FieldLabel } from "@/components/gds-helpers";
import { NumberField, parseNumber } from "@/components/number-field";
import styles from "./climate.module.css";
import { useTranslation } from "react-i18next";

type Props = { form: AssessmentForm };
type CardProps = { title: string; optional?: boolean; note?: string; action?: ReactNode; children: ReactNode; };

const paths = { chart: "M1 14h14 M4 12V8 M8 12V2 M12 12V6", trash: "M3 4h10 M6 2h4v2 M4 4l1 10h6l1-10 M7 6v6 M9 6v6" };

/** GDS has file and check; chart and trash are the app's own until the set has them. */
export function Icon({ kind }: { kind: "file" | "check" | keyof typeof paths }) {
  if (kind === "file" || kind === "check") return <GdsIcon name={kind} className={styles.icon} />;
  return (
    <svg className={styles.icon} aria-hidden="true" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.1">
      <path d={paths[kind]} />
    </svg>
  );
}

export function Card({ title, optional, note, action, children }: CardProps) {
  const { t } = useTranslation("climate");
  return (
    <GdsCard><div className={`stack ${styles.card}`}>
      <div className={styles.cardHead}>
        <div>
          <strong>{title}</strong>{" "}
          <span className="muted">{note ?? (optional ? t("optional") : t("required"))}</span>
        </div>
        {action}
      </div>
      {children}
    </div></GdsCard>
  );
}

export function Text({ form, name, label, placeholder = "", rows = 3 }: Props & { name: string; label: string; placeholder?: string; rows?: number }) {
  return (
    <textarea className={styles.text} aria-label={label} rows={rows} value={form.value<string | null>(name, "") ?? ""}
      placeholder={placeholder} onChange={(event) => form.set(name, event.target.value)} />
  );
}

export function Input({ form, name, label, placeholder = "", unit = "", part }: Props & { name: string; label: string; placeholder?: string; unit?: string; part?: string }) {
  const raw = form.value<string | number | Record<string, unknown> | null>(name, "");
  const object = raw && typeof raw === "object" ? raw : null;
  const value = part ? (object?.[part] ?? "") : object ? (object.value ?? "") : (raw ?? "");
  return (
      <NumberField key={name} label={<FieldLabel accessible={label} />} suffix={unit ? String(object?.unit ?? unit) : undefined} placeholder={placeholder}
        value={typeof value === "number" ? value : String(value)} parse={!part && (unit || object) ? parseNumber : String} onValueChange={(next) => {
          if (part) form.set(name, { ...object, [part]: next });
          else if (unit || object) form.set(name, { ...object, value: next, ...(unit ? { unit: object?.unit ?? unit } : {}) });
          else form.set(name, next); }} />
  );
}

export function TextCard({ form, title, name, optional = false, hint, placeholder }: Props & { title: string; name: string; optional?: boolean; hint?: string; placeholder?: string }) {
  return (
    <Card title={title} optional={optional} action={<Draft form={form} name={name} />}>
      <Text form={form} name={name} label={title} placeholder={placeholder} />
      <SourceLink form={form} name={name} hint={hint} />
    </Card>
  );
}

export function Period({ form, name, label }: Props & { name: string; label?: string }) {
  const { t } = useTranslation("climate");
  const from = label ?? t("from");
  return (
    <div className={styles.period}>
      <span>{from}</span>
      <Input form={form} name={name} part="from" label={t("year", { label: from })} placeholder={t("e-g-1961")} />
      <span>{t("to")}</span>
      <Input form={form} name={name} part="to" label={t("to-year")} placeholder={t("e-g-2024")} />
    </div>
  );
}

export function Strengthening({ form, step, sector = "energy" }: Props & { step: string; sector?: string }) {
  const { t } = useTranslation("climate");
  type Row = { key: string; label: string; unit: string };
  type Field = { key: string; title: string; hint?: string; map?: boolean; rows?: Row[] };
  const key = (name: string) => `${step}.${step === "c12" ? sector : cityArea(form)}.${name}`;
  const projections = t("national-climate-projections-or-the-national-adaptation-plan");
  const groups: Record<string, Field[]> = {
    b12: [
      { key: key("hazard_change"), title: t("change-over-time"), hint: t("national-weather-service-records") },
      { key: key("hazard_season"), title: t("scale-season"), hint: t("the-climate-action-plan") },
      { key: key("hazard_maps"), title: t("hazard-maps"), map: true },
      { key: key("local_stories"), title: t("photos-local-stories"), hint: t("news-reports-emergency-service-reports-or-your-own") },
    ],
    b22: [
      { key: key("risk_zones"), title: t("risk-zones-in-2050"), map: true },
      { key: key("cascading_hazards"), title: t("cascading-hazards"), hint: t("the-national-adaptation-plan-or-local-risk-studies") },
      { key: key("hazard_season"), title: t("scale-season-in-2050"), hint: projections },
      { key: key("high_scenario"), title: t("high-scenario"), hint: projections },
    ],
    c12: [
      { key: key("economy_share"), title: t("share-of-the-economy"), hint: t("economic-statistics-city-statistics-office"), rows: [
        { key: key("economy_share"), label: t("share-of-city-economy"), unit: "%" },
        { key: key("jobs"), label: t("jobs"), unit: "jobs" },
      ] },
      { key: key("people_affected"), title: t("measured-impacts"), hint: t("emergency-management-or-utility-reports"), rows: [
        { key: key("people_affected"), label: t("people-affected"), unit: "people" },
        { key: key("days_lost"), label: t("days-of-service-lost"), unit: "days" },
        { key: key("cost"), label: t("cost"), unit: t("million-local-currency") },
      ] },
    ],
  };
  const fields = groups[step];
  if (!fields) return null;
  const added = fields.filter((f) => Boolean(form.value(f.key, ""))).length;
  return (
    <details className={styles.strong}>
      <summary>
        <div>
          <strong>{t("make-this-stronger-optional")}</strong>
          <p className="muted">
            {t("not-needed-for-your-results-or-to-report")}{" "}
            {form.clima ? t("clima-filled-these-from-your-sources") : t("add-them-now-or-later-from-your-dashboard")}
          </p>
        </div>
        <span className="muted">{added} {t("of")} {fields.length} {t("added")}</span>
      </summary>
      <div className={styles.strongGrid}>
        {fields.map((f) => (
          <Card title={f.title} optional note={t("optional-strengthens-your-assessment")} key={f.key}
            action={f.map ? <Badge>{t("added-2")}</Badge> : <Draft form={form} name={f.key} />}>
            {f.map ? (
              <p className="muted">
                {step === "b22"
                  ? t("future-hazard-zones-are-provided-for-every-city")
                  : t("hazard-screening-layers-are-provided-for-every-city")}
              </p>
            ) : f.rows ? (
              <div className={styles.figures}>
                {f.rows.map((row) => (
                  <div key={row.key}>
                    <span aria-hidden="true">{row.label}</span>
                    <Input form={form} name={row.key} label={row.label} unit={row.unit} />
                  </div>
                ))}
              </div>
            ) : (<Text form={form} name={f.key} label={f.title} placeholder={t("describe", { value1: f.title.toLowerCase() })} />)}
            <SourceLink form={form} name={f.key} hint={f.hint} />
          </Card>
        ))}
      </div>
    </details>
  );
}
