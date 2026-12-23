"use client";

import { Badge, Button, Checkbox, Radio, RadioGroup, Table, TextField, Citation as GdsCitation } from "@open-earth-foundation/gds-react";
import { useState, type ReactNode } from "react";
import { sourceLabel, sourceOptions } from "@domain/sources";
import type { AssessmentForm, Level } from "@domain/workflow";
import { Citation, Evidence } from "../clima/suggestions";
import { Dialog } from "../dialog";
import { FieldLabel } from "@/components/gds-helpers";
import styles from "./fields.module.css";
import { useTranslation } from "react-i18next";
import { Choice } from "@/components/choice";

type FieldProps = { form: AssessmentForm; name: string };

export function StepHeading({ title, lead, optional, action }: {
  title: string; lead?: ReactNode; optional?: boolean; action?: ReactNode;
}) {
  const { t } = useTranslation("assessment");
  return (
    <header className={styles.heading}>
      <div>
        <h1>{title}</h1>
        {optional && (<p className="muted"><Badge>{t("optional")}</Badge> {t("raises-your-c40-assessment-level")}</p>)}
        {lead && <p>{lead}</p>}
      </div>
      {action}
    </header>
  );
}

export function SourceLink({ form, name, hint }: FieldProps & { hint?: string }) {
  const { t } = useTranslation("assessment");
  const [choosing, setChoosing] = useState(false);
  const source = form.answers[name]?.sourceLink;
  const item = form.clima ? form.suggestions.find((s) => s.key === name && s.citation) : undefined;
  const linked = source && source !== (item?.citation?.documentId ?? item?.citation?.label);
  const hasSource = !!(source || item);
  return (
    <div className={styles.source}>
      <div className="field-title">
        <div className={styles.references}>
          {hasSource ? (<>{t("source")}{linked ? <GdsCitation label={sourceLabel(form, source)} /> : item && <Citation item={item} />}</>) : (
            <>
              <Button type="button" variant="tertiary" size="sm" onClick={() => form.go("sources")}>{t("upload-the-source")}</Button>
              <span>{t("or-choose-one-you-already-added")}</span>
            </>
          )}
        </div>
        {choosing ? (
          <Choice label={t("approved-source")} hideLabel value="" placeholder={t("choose-an-approved-source")} defaultOpen
            onOpenChange={(open) => { if (!open) setChoosing(false); }}
            onChange={(source) => { if (source) form.setSource(name, source); setChoosing(false); }}
            options={sourceOptions(form).map(({ id, label }) => ({ value: id, label }))} />
        ) : (<Button type="button" variant="tertiary" size="sm" onClick={() => setChoosing(true)}>{hasSource ? t("change") : t("choose")} ▾</Button>)}
      </div>
      {!hasSource && hint && <p>{t("usually-in")} {hint}</p>}
    </div>
  );
}

export function ScaleGuide({ form }: { form: AssessmentForm }) {
  const { t } = useTranslation("assessment");
  const [show, setShow] = useState(false);
  return (
    <>
      <Button type="button" variant="tertiary" size="sm" onClick={() => setShow(true)}>{t("how-do-i-pick-a-scale")}</Button>
      {show && (
        <Dialog title={t("how-do-i-pick-a-scale")} wide onClose={() => setShow(false)}>
          <p>{t("you-choose-every-level-pick-the-one-that")}</p>
          <Table.Root>
            <Table.Head><Table.Row><Table.HeaderCell>{t("level")}</Table.HeaderCell><Table.HeaderCell>{t("what-it-means")}</Table.HeaderCell></Table.Row></Table.Head>
            <Table.Body>{form.taxonomy.levels.map((l) => (<Table.Row key={l.id}><Table.HeaderCell scope="row">{l.label}</Table.HeaderCell><Table.Cell>{l.description}</Table.Cell></Table.Row>))}</Table.Body>
          </Table.Root>
          <div className="actions"><Button type="button" variant="primary" onClick={() => setShow(false)}>{t("got-it")}</Button></div>
        </Dialog>
      )}
    </>
  );
}

type LevelProps = FieldProps & { label: string; hint?: string; reasonKey?: string; stacked?: boolean; hideReason?: boolean; };

export function LevelField({ form, name, label, hint, reasonKey, stacked, hideReason }: LevelProps) {
  const { t } = useTranslation("assessment");
  const current = form.levels[name];
  const na = current?.value === "N/A";
  const note = reasonKey ?? `${name}_reason`;
  const reason = current?.reason ?? form.value<string>(note, "");
  const update = (patch: Partial<Level>) => { form.setLevel(name, { ...current, value: current?.value ?? "", reason, ...patch }); };
  return (
    <div className={styles.level} data-stacked={stacked || undefined}>
      <div><strong>{label}</strong>{hint && <p className="muted">{hint}</p>}</div>
      <div className={styles.inputs}>
        <RadioGroup className={styles.scale} label={<FieldLabel accessible={label} />} aria-label={label} disabled={na}
          value={na ? "" : (current?.value ?? "")} onValueChange={(value) => update({ value: value as Level["value"], naReason: null })}>
          {form.taxonomy.levels.map((l) => (<Radio key={l.id} value={l.id}>{l.label}</Radio>))}
        </RadioGroup>
        <Checkbox checked={na} onCheckedChange={(checked) => {
              if (checked)
                update({ value: "N/A", naReason: "", reason: null, confidence: null });
              if (!checked && current?.value === "N/A") update({ value: "", naReason: null }); }}>
          {t("not-applicable")}
        </Checkbox>
        {na ? (
          <TextField label={<FieldLabel accessible={t("why-it-doesnt-apply-2", { label })}>{t("why-it-doesnt-apply")}</FieldLabel>}
            placeholder={t("short-reason")} required value={current?.naReason ?? ""}
            onChange={(event) => { update({ value: "N/A", naReason: event.target.value, confidence: null, reason: null }); }} />
        ) : (
          <>
            {!hideReason && (
              <textarea aria-label={t("reason", { label })} rows={2} placeholder={t("why-this-level-short-reason")} value={reason}
                onChange={(event) => {
                  form.set(note, event.target.value);
                  update({ reason: event.target.value }); }} />
            )}
            <RadioGroup className={styles.confidence} label={t("confidence")} aria-label={t("confidence-in-this-answer", { label })}
              value={current?.confidence ?? ""} onValueChange={(value) => update({ confidence: value as Level["confidence"] })}>
              {(["low", "medium", "high"] as const).map((value) => (
                <Radio key={value} value={value}>{t(`confidence-${value}`)}</Radio>
              ))}
            </RadioGroup>
            <Evidence form={form} name={name} />
          </>
        )}
      </div>
    </div>
  );
}
