"use client";

import { Button, Card, Table, ProgressBar, StatusIcon } from "@open-earth-foundation/gds-react";
import type { StatusIconStatus } from "@open-earth-foundation/gds-react";
import { sourceIsCovered, type SourceCoverage, type SourceDocument } from "@domain/sources";
import type { City } from "@domain/workflow";

import styles from "./sources.module.css";

import { Icon, SourceTable, StatusBadge, documentName } from "./shared";
import { useTranslation } from "react-i18next";

const STATUS_TEXTS = {
  provided: "provided", covered: "covered", limited: "limited-use",
  notFound: "not-found-in-documents", requested: "requested", pending: "pending",
} as const;

/** A ring that fills in, not a box to tick: rows are ticked from what the documents cover. */
function rowStatus(row: SourceCoverage["rows"][number], documents: SourceDocument[], clima: boolean): StatusIconStatus {
  if (sourceIsCovered(row.status) && row.status !== "limited") return "complete";
  const declared = clima && row.status === "pending" && documents.some((document) => document.details.covers.includes(row.n));
  return declared || row.status === "limited" ? "in-progress" : "not-started";
}

export function SourceChecklist({ coverage, documents, provided, clima, download, onRequest }: {
  coverage: SourceCoverage; documents: SourceDocument[]; provided: City["providedSources"]; clima: boolean;
  /** Only the demo has files for the provided sources. */
  download?: (number: number) => void;
  onRequest: (source: SourceCoverage["rows"][number]) => void;
}) {
  const { t } = useTranslation("sources");
  const providedCount = coverage.rows.filter((row) => row.status === "provided").length;
  return (
    <Card aria-labelledby="sources-checklist-heading"><div className="stack">
      <h2 id="sources-checklist-heading">{t("checklist-essential-sources-for-your-crva")}</h2>
      <p className={styles.small}>
        {t("your-crva-meets-the-essential-requirements-when-every")}
        {clima ? t("in-clima-mode-only-matches-count") : ""}{" "}
        {provided.length > 0 && t("provided-for-your-city", { sources: provided.map((source) => source.title).join(", ") })}
      </p>
      <div className={styles.progressRow}>
        <p className={styles.small}>
          <b>{coverage.covered} {t("of")} {coverage.total} {t("essential-requirements-covered")}</b>{" "}
          <span>· {providedCount} {t("provided-for-you")}</span>
        </p>
        <ProgressBar className={styles.progress} max={Math.max(coverage.total, 1)} value={coverage.covered}
          aria-label={t("essential-requirements-covered-2")} />
      </div>
      <SourceTable className={styles.checklist} label={t("essential-sources-checklist-table")}
        hint={t("swipe-or-scroll-sideways-to-see-every-checklist")} headers={[
          <span key="covered" className="sr-only">{t("covered")}</span>, "#", t("source"),
          t("what-its-usually-called"), t("who-could-help"), t("status"),
        ]}>
        {coverage.rows.map((row) => (
          <Table.Row key={row.n}>
            <Table.Cell>
              <StatusIcon status={rowStatus(row, documents, clima)}
                label={sourceIsCovered(row.status) ? t("covered") : t("not-covered-yet")} />
            </Table.Cell>
            <Table.Cell>{row.n}</Table.Cell>
            <Table.Cell>
              {row.name}
              {row.status === "provided" ? (
                <div className={styles.sourceFrom}>
                  {t("from")}{" "}
                  {provided.filter((source) => source.n === row.n)
                    .map(({ title, publisher, year }) => [title, publisher, year].filter(Boolean).join(" · "))
                    .join("; ")}
                </div>
              ) : (
                row.matchedDocs.length > 0 && (
                  <div className={styles.sourceFrom}>
                    {t("matched")}{" "}
                    {row.matchedDocs.map((id) => documents.find((document) => document.documentId === id))
                      .filter((document): document is SourceDocument => !!document)
                      .map(documentName)
                      .join(" · ")}
                  </div>
                )
              )}
            </Table.Cell>
            <Table.Cell className={styles.muted}>{row.usualNames.join(", ")}</Table.Cell>
            <Table.Cell>
              {row.status === "provided" ? (
                <>
                  <span className={styles.muted}>{t("provided-for-you-2")}</span>
                  {download && (
                    <Button variant="tertiary" size="sm" onClick={() => download(row.n)} iconStart={<Icon name="upload" />}>
                      {t("download-the-source")}
                    </Button>
                  )}
                </>
              ) : row.status === "pending" || row.status === "requested" ? (
                <Button variant="tertiary" size="sm" onClick={() => onRequest(row)}>{row.helper}</Button>
              ) : (<span className={styles.muted}>{row.helper}</span>)}
            </Table.Cell>
            <Table.Cell>
              <StatusBadge status={
                  sourceIsCovered(row.status) && row.status !== "limited" ? "ok" : row.status === "requested" ? undefined : "warn"
                }>
                {clima && row.status === "pending" && documents.some((document) => document.details.covers.includes(row.n))
                  ? t("not-verified")
                  : t(STATUS_TEXTS[row.status])}
              </StatusBadge>
            </Table.Cell>
          </Table.Row>
        ))}
      </SourceTable>
    </div></Card>
  );
}
