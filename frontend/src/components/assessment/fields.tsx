"use client";

import { useId, useState, type ReactNode } from "react";
import type { AssessmentForm, Level } from "@domain/workflow";
import { Citation, Evidence } from "../clima/suggestions";
import { Dialog } from "../dialog";
import styles from "./fields.module.css";
import { i18n } from "@/i18n";

const translate = i18n.getFixedT(null, "assessment");

type FieldProps = { form: AssessmentForm; name: string };

export function StepHeading({
  title,
  lead,
  optional,
  action,
}: {
  title: string;
  lead?: ReactNode;
  optional?: boolean;
  action?: ReactNode;
}) {
  return (
    <header className={styles.heading}>
      <div>
        <h1>{title}</h1>
        {optional && (
          <p className="muted">
            <span className="tag">{translate("optional")}</span> {translate("raises-your-c40-assessment-level")}
          </p>
        )}
        {lead && <p>{lead}</p>}
      </div>
      {action}
    </header>
  );
}

export function SourceLink({ form, name, hint }: FieldProps & { hint?: string }) {
  const [choosing, setChoosing] = useState(false);
  const source = form.answers[name]?.sourceLink;
  const item = form.clima ? form.suggestions.find((s) => s.key === name && s.citation) : undefined;
  const linked = source && source !== item?.citation?.label;
  const hasSource = !!(source || item);
  const options = [
    translate("city-boundary-2024"),
    translate("population-census-2022"),
    ...form.documents.map((doc) => doc.details.title || doc.file),
  ];
  return (
    <div className={styles.source}>
      <div className="field-title">
        <div className={styles.references}>
          {hasSource ? (
            <>
              {translate("source")}
              {linked ? <strong>{source}</strong> : item && <Citation item={item} />}
            </>
          ) : (
            <>
              <button type="button" className="link" onClick={() => form.go("sources")}>
                {translate("upload-the-source")}
              </button>
              <span>{translate("or-choose-one-you-already-added")}</span>
            </>
          )}
        </div>
        {choosing ? (
          <select
            aria-label={translate("approved-source")}
            autoFocus
            defaultValue=""
            onBlur={() => setChoosing(false)}
            onChange={(event) => {
              if (event.target.value) form.setSource(name, event.target.value);
              setChoosing(false);
            }}
          >
            <option value="">{translate("choose-an-approved-source")}</option>
            {options.map((label, index) => (
              <option value={label} key={index}>
                {label}
              </option>
            ))}
          </select>
        ) : (
          <button type="button" className="link" onClick={() => setChoosing(true)}>
            {hasSource ? translate("change") : translate("choose")} ▾
          </button>
        )}
      </div>
      {!hasSource && hint && <p>{translate("usually-in")} {hint}</p>}
    </div>
  );
}

export function ScaleGuide({ form }: { form: AssessmentForm }) {
  const [show, setShow] = useState(false);
  return (
    <>
      <button type="button" className="link" onClick={() => setShow(true)}>
        {translate("how-do-i-pick-a-scale")}
      </button>
      {show && (
        <Dialog title={translate("how-do-i-pick-a-scale")} wide onClose={() => setShow(false)}>
          <p>
            {translate("you-choose-every-level-pick-the-one-that")}
          </p>
          <table>
            <thead>
              <tr>
                <th>{translate("level")}</th>
                <th>{translate("what-it-means")}</th>
              </tr>
            </thead>
            <tbody>
              {form.taxonomy.levels.map((l) => (
                <tr key={l.id}>
                  <th scope="row">{l.label}</th>
                  <td>{l.description}</td>
                </tr>
              ))}
            </tbody>
          </table>
          <div className="actions">
            <button type="button" className="primary" onClick={() => setShow(false)}>
              {translate("got-it")}
            </button>
          </div>
        </Dialog>
      )}
    </>
  );
}

type LevelProps = FieldProps & {
  label: string;
  hint?: string;
  reasonKey?: string;
  stacked?: boolean;
  hideReason?: boolean;
};

export function LevelField({ form, name, label, hint, reasonKey, stacked, hideReason }: LevelProps) {
  const id = useId();

  const current = form.levels[name];
  const na = current?.value === "N/A";
  const note = reasonKey ?? `${name}_reason`;
  const reason = current?.reason ?? form.value<string>(note, "");
  const update = (patch: Partial<Level>) => {
    form.setLevel(name, { ...current, value: current?.value ?? "", reason, ...patch });
  };
  return (
    <div className={styles.level} data-stacked={stacked || undefined}>
      <div>
        <strong>{label}</strong>
        {hint && <p className="muted">{hint}</p>}
      </div>
      <div className={styles.inputs}>
        <div className={styles.scale} role="radiogroup" aria-label={label}>
          {form.taxonomy.levels.map((l) => (
            <label key={l.id}>
              <input
                type="radio"
                name={id}
                disabled={na}
                value={l.id}
                checked={!na && current?.value === l.id}
                onChange={() => update({ value: l.id, naReason: null })}
              />
              <span>{l.label}</span>
            </label>
          ))}
        </div>
        <label className={styles.check}>
          <input
            type="checkbox"
            checked={na}
            onChange={(event) => {
              if (event.target.checked)
                update({ value: "N/A", naReason: "", reason: null, confidence: null });
              if (!event.target.checked && current?.value === "N/A") update({ value: "", naReason: null });
            }}
          />{" "}
          {translate("not-applicable")}
        </label>
        {na ? (
          <label>
            {translate("why-it-doesnt-apply")}
            <input
              placeholder={translate("short-reason")}
              required
              aria-label={translate("why-it-doesnt-apply-2", { label })}
              value={current?.naReason ?? ""}
              onChange={(event) => {
                update({ value: "N/A", naReason: event.target.value, confidence: null, reason: null });
              }}
            />
          </label>
        ) : (
          <>
            {!hideReason && (
              <textarea
                aria-label={translate("reason", { label })}
                rows={2}
                placeholder={translate("why-this-level-short-reason")}
                value={reason}
                onChange={(event) => {
                  if (reasonKey || form.clima) form.set(note, event.target.value);
                  update({ reason: event.target.value });
                }}
              />
            )}
            <div
              className={styles.confidence}
              role="radiogroup"
              aria-label={translate("confidence-in-this-answer", { label })}
            >
              {translate("confidence")}
              {(["low", "medium", "high"] as const).map((value) => (
                <label key={value}>
                  <input
                    type="radio"
                    name={id + "-confidence"}
                    checked={current?.confidence === value}
                    onChange={() => update({ confidence: value })}
                  />
                  <span>{value[0].toUpperCase() + value.slice(1)}</span>
                </label>
              ))}
            </div>
            <Evidence form={form} name={name} />
          </>
        )}
      </div>
    </div>
  );
}
