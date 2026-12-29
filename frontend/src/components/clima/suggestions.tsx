"use client";

import { Alert, Badge, Button, Citation as GdsCitation, EvidenceBox } from "@open-earth-foundation/gds-react";
import { useState } from "react";
import type { AssessmentForm, Suggestion } from "@domain/workflow";
import { Dialog } from "../dialog";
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
      {/* The service's label already ends in the page, such as "CAP 2020 · p. 26–27", so GDS is not given the page again. */}
      <GdsCitation label={cite.label} onClick={() => setOpen(true)} />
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
    <EvidenceBox label={t("sources-say")} quote={evidence.noEvidence ? undefined : String(evidence.value)}
      noEvidence={evidence.noEvidence ? t("no-evidence-found") : undefined}>
      <Citation item={evidence} />
    </EvidenceBox>
  );
}
