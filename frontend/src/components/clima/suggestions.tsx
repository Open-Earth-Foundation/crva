"use client";

import { Alert, Badge, Button } from "@open-earth-foundation/gds-react";
import { useState } from "react";
import type { AssessmentForm, Suggestion } from "@domain/workflow";
import { Dialog } from "../dialog";
import styles from "../assessment/fields.module.css";
import { useTranslation } from "react-i18next";

type FieldProps = { form: AssessmentForm; name: string };

export function Draft({ form, name }: FieldProps) {
  const { t } = useTranslation("clima");
  const answer = form.answers[name];
  if (!form.clima) return null;
  if (answer?.confirmed)
    return (<Badge kind="good">✓ {answer.edited ? t("edited") : t("confirmed")}</Badge>);
  const item = form.suggestions.find((s) => s.key === name && s.kind !== "evidence");
  if (item?.noEvidence)
    return (<Badge kind="warning">{t("no-evidence-found")}</Badge>);
  if (!answer && !item) return null;
  return (
    <Button type="button" variant="secondary" size="sm" title={t("accept-this-answer")}
      aria-label={t("confirm", { value1: name.split(".").at(-1)?.replaceAll("_", " ") })} onClick={() => form.confirm(name)}>
      {item?.citation?.kind === "provided" ? t("city-data") : t("ai-draft")}
    </Button>
  );
}

export function Citation({ item }: { item: Suggestion }) {
  const { t } = useTranslation("clima");
  const [open, setOpen] = useState(false);
  const cite = item.citation;
  if (!cite) return null;
  return (
    <>
      <Button variant="secondary" size="sm" type="button" onClick={() => setOpen(true)} iconStart={
          <svg aria-hidden viewBox="0 0 16 16" fill="none" stroke="currentColor"><path d="M3 1h6l4 4v10H3z M9 1v4h4" /></svg>}>
        {cite.label}
      </Button>
      {open && (
        <Dialog title={t("where-this-comes-from")} onClose={() => setOpen(false)}>
          <strong>{cite.label}</strong>
          {cite.quote && <q>{cite.quote}</q>}
          {cite.kind === "document" && !cite.documentId && (
            <Alert kind="warning" role="note" title={t("this-citation-is-not-linked-to-a-document")} />
          )}
        </Dialog>
      )}
    </>
  );
}

export function Evidence({ form, name }: FieldProps) {
  const { t } = useTranslation("clima");
  const evidence = form.clima ? form.suggestions.find((s) => s.key === name && s.kind === "evidence") : undefined;
  if (!evidence) return null;
  return (
    <div className={styles.references}>
      {evidence.noEvidence ? (t("no-evidence-found")) : (<>{t("sources-say")} {String(evidence.value)} <Citation item={evidence} /></>)}
    </div>
  );
}
