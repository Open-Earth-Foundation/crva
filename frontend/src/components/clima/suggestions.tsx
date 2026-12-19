"use client";

import { useState } from "react";
import type { AssessmentForm, Suggestion } from "@domain/workflow";
import { Dialog } from "../dialog";
import styles from "../assessment/fields.module.css";
import { i18n } from "@/i18n";

const translate = i18n.getFixedT(null, "clima");

type FieldProps = { form: AssessmentForm; name: string };

export function Draft({ form, name }: FieldProps) {
  const answer = form.answers[name];
  if (!form.clima) return null;
  if (answer?.confirmed)
    return (
      <span className="tag" data-tone="good">
        ✓ {answer.edited ? translate("edited") : translate("confirmed")}
      </span>
    );
  const item = form.suggestions.find((s) => s.key === name && s.kind !== "evidence");
  if (item?.noEvidence)
    return (
      <span className="tag" data-tone="warn">
        {translate("no-evidence-found")}
      </span>
    );
  if (!answer && !item) return null;
  return (
    <button
      type="button"
      className={`tag ${styles.badge}`}
      title={translate("accept-this-answer")}
      aria-label={translate("confirm", { value1: name.split(".").at(-1)?.replaceAll("_", " ") })}
      onClick={() => form.confirm(name)}
    >
      {item?.citation?.kind === "provided" ? translate("city-data") : translate("ai-draft")}
    </button>
  );
}

export function Citation({ item }: { item: Suggestion }) {
  const [open, setOpen] = useState(false);
  const cite = item.citation;
  if (!cite) return null;
  return (
    <>
      <button className={`tag ${styles.badge}`} type="button" onClick={() => setOpen(true)}>
        <svg aria-hidden width="12" height="12" viewBox="0 0 16 16" fill="none" stroke="currentColor">
          <path d="M3 1h6l4 4v10H3z M9 1v4h4" />
        </svg>
        {cite.label}
      </button>
      {open && (
        <Dialog title={translate("where-this-comes-from")} onClose={() => setOpen(false)}>
          <strong>{cite.label}</strong>
          {cite.quote && <q>{cite.quote}</q>}
          {cite.kind === "document" && !cite.documentId && (
            <p className="notice">
              {translate("this-example-citation-comes-from-the-riverton-sample")}
            </p>
          )}
        </Dialog>
      )}
    </>
  );
}

export function Evidence({ form, name }: FieldProps) {
  const evidence = form.clima
    ? form.suggestions.find((s) => s.key === name && s.kind === "evidence")
    : undefined;
  if (!evidence) return null;
  return (
    <div className={styles.references}>
      {evidence.noEvidence ? (
        translate("no-evidence-found")
      ) : (
        <>
          {translate("sources-say")} {String(evidence.value)} <Citation item={evidence} />
        </>
      )}
    </div>
  );
}
