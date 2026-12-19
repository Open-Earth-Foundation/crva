"use client";

import { type ReactNode } from "react";
import { Draft } from "@/components/clima/suggestions";
import { SourceLink } from "@/components/assessment/fields";
import type { AssessmentForm } from "@domain/workflow";
import { AREA } from "@domain/climate-model";
import styles from "./climate.module.css";
import { i18n } from "@/i18n";

const translate = i18n.getFixedT(null, "climate");

type Props = { form: AssessmentForm };
type CardProps = {
  title: string;
  optional?: boolean;
  note?: string;
  action?: ReactNode;
  children: ReactNode;
};

export function Icon({ kind }: { kind: "chart" | "file" | "trash" | "check" }) {
  return (
    <svg
      className={styles.icon}
      aria-hidden="true"
      viewBox="0 0 16 16"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.1"
    >
      {kind === "file" ? (
        <path d="M4 1.5h5l3 3v10H4z M9 1.5v3h3" />
      ) : kind === "chart" ? (
        <path d="M1 14h14 M4 12V8 M8 12V2 M12 12V6" />
      ) : kind === "check" ? (
        <path d="m3 8 3 3 7-7" />
      ) : (
        <path d="M3 4h10 M6 2h4v2 M4 4l1 10h6l1-10 M7 6v6 M9 6v6" />
      )}
    </svg>
  );
}

export function Card({ title, optional, note, action, children }: CardProps) {
  return (
    <section className={`field-card ${styles.card}`}>
      <div className={styles.cardHead}>
        <div>
          <strong>{title}</strong>{" "}
          <span className="muted">{note ?? (optional ? translate("optional") : translate("required"))}</span>
        </div>
        {action}
      </div>
      {children}
    </section>
  );
}

export function Text({
  form,
  name,
  label,
  placeholder = "",
  rows = 3,
}: Props & { name: string; label: string; placeholder?: string; rows?: number }) {
  return (
    <textarea
      className={styles.text}
      aria-label={label}
      rows={rows}
      value={form.value<string | null>(name, "") ?? ""}
      placeholder={placeholder}
      onChange={(event) => form.set(name, event.target.value)}
    />
  );
}

export function Input({
  form,
  name,
  label,
  placeholder = "",
  unit = "",
  part,
}: Props & { name: string; label: string; placeholder?: string; unit?: string; part?: string }) {
  const raw = form.value<string | number | Record<string, unknown> | null>(name, "");
  const object = raw && typeof raw === "object" ? raw : null;
  const value = part ? (object?.[part] ?? "") : object ? (object.value ?? "") : (raw ?? "");
  return (
    <span className={styles.unit}>
      <input
        aria-label={label}
        value={String(value)}
        placeholder={placeholder}
        onChange={(event) => {
          const next = event.target.value;
          if (part) form.set(name, { ...object, [part]: next });
          else if (unit || object)
            form.set(name, {
              ...object,
              value: next === "" ? "" : Number.isFinite(Number(next)) ? Number(next) : next,
              ...(unit ? { unit } : {}),
            });
          else form.set(name, next);
        }}
      />
      {unit && <span className="muted">{unit}</span>}
    </span>
  );
}

export function Sources({ form, name, hint }: Props & { name: string; hint?: string }) {
  return <SourceLink form={form} name={name} hint={hint} />;
}

export function TextCard({
  form,
  title,
  name,
  optional = false,
  hint,
  placeholder,
}: Props & { title: string; name: string; optional?: boolean; hint?: string; placeholder?: string }) {
  return (
    <Card title={title} optional={optional} action={<Draft form={form} name={name} />}>
      <Text form={form} name={name} label={title} placeholder={placeholder} />
      <Sources form={form} name={name} hint={hint} />
    </Card>
  );
}

export function Period({ form, name, label = translate("from") }: Props & { name: string; label?: string }) {
  return (
    <div className={styles.period}>
      <span>{label}</span>
      <Input form={form} name={name} part="from" label={translate("year", { label })} placeholder={translate("e-g-1961")} />
      <span>{translate("to")}</span>
      <Input form={form} name={name} part="to" label={translate("to-year")} placeholder={translate("e-g-2024")} />
    </div>
  );
}

export function Strengthening({ form, step, sector = "energy" }: Props & { step: string; sector?: string }) {
  const fields: {
    title: string;
    key: string;
    hint?: string;
    map?: boolean;
    rows?: { label: string; key: string; unit: string }[];
  }[] =
    step === "b12"
      ? [
          {
            title: translate("change-over-time"),
            key: `b12.${AREA}.hazard_change`,
            hint: translate("national-weather-service-records"),
          },
          { title: translate("scale-season"), key: `b12.${AREA}.hazard_season`, hint: translate("the-climate-action-plan") },
          { title: translate("hazard-maps"), key: `b12.${AREA}.hazard_maps`, map: true },
          {
            title: translate("photos-local-stories"),
            key: `b12.${AREA}.local_stories`,
            hint: translate("news-reports-emergency-service-reports-or-your-own"),
          },
        ]
      : step === "b22"
        ? [
            { title: translate("risk-zones-in-2050"), key: `b22.${AREA}.risk_zones`, map: true },
            {
              title: translate("cascading-hazards"),
              key: `b22.${AREA}.cascading_hazards`,
              hint: translate("the-national-adaptation-plan-or-local-risk-studies"),
            },
            {
              title: translate("scale-season-in-2050"),
              key: `b22.${AREA}.hazard_season`,
              hint: translate("national-climate-projections-or-the-national-adaptation-plan"),
            },
            {
              title: translate("high-scenario"),
              key: `b22.${AREA}.high_scenario`,
              hint: translate("national-climate-projections-or-the-national-adaptation-plan"),
            },
          ]
        : step === "c12"
          ? [
              {
                title: translate("share-of-the-economy"),
                key: `c12.${sector}.economy_share`,
                hint: translate("economic-statistics-city-statistics-office"),
                rows: [
                  { label: translate("share-of-city-economy"), key: `c12.${sector}.economy_share`, unit: "%" },
                  { label: translate("jobs"), key: `c12.${sector}.jobs`, unit: "jobs" },
                ],
              },
              {
                title: translate("measured-impacts"),
                key: `c12.${sector}.people_affected`,
                hint: translate("emergency-management-or-utility-reports"),
                rows: [
                  { label: translate("people-affected"), key: `c12.${sector}.people_affected`, unit: "people" },
                  { label: translate("days-of-service-lost"), key: `c12.${sector}.days_lost`, unit: "days" },
                  { label: translate("cost"), key: `c12.${sector}.cost`, unit: translate("m-mrd") },
                ],
              },
            ]
          : [];
  if (!fields.length) return null;
  const added = fields.filter((f) => Boolean(form.value(f.key, ""))).length;
  return (
    <details className={styles.strong}>
      <summary>
        <div>
          <strong>{translate("make-this-stronger-optional")}</strong>
          <p className="muted">
            {translate("not-needed-for-your-results-or-to-report")}{" "}
            {form.clima
              ? translate("clima-filled-these-from-your-sources")
              : translate("add-them-now-or-later-from-your-dashboard")}
          </p>
        </div>
        <span className="muted">
          {added} {translate("of")} {fields.length} {translate("added")}
        </span>
      </summary>
      <div className={styles.strongGrid}>
        {fields.map((f) => (
          <Card
            title={f.title}
            optional
            note={translate("optional-strengthens-your-assessment")}
            key={f.key}
            action={f.map ? <span className="tag">{translate("added-2")}</span> : <Draft form={form} name={f.key} />}
          >
            {f.map ? (
              <p className="muted">
                {step === "b22"
                  ? translate("future-hazard-zones-are-provided-for-every-city")
                  : translate("hazard-screening-layers-are-provided-for-every-city")}
              </p>
            ) : f.rows ? (
              <div className={styles.figures}>
                {f.rows.map((row) => (
                  <label key={row.key}>
                    {row.label}
                    <Input form={form} name={row.key} label={row.label} unit={row.unit} />
                  </label>
                ))}
              </div>
            ) : (
              <Text
                form={form}
                name={f.key}
                label={f.title}
                placeholder={translate("describe", { value1: f.title.toLowerCase() })}
              />
            )}
            <Sources form={form} name={f.key} hint={f.hint} />
          </Card>
        ))}
      </div>
    </details>
  );
}
