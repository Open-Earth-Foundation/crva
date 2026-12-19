"use client";

import { sourceIsCovered, type SourceCoverage, type SourceDocument } from "@domain/sources";

import styles from "./sources.module.css";

import { Icon, Tag, documentName } from "./shared";
import { i18n } from "@/i18n";

const translate = i18n.getFixedT(null, "sources");
const STATUS_LABELS = {
  provided: translate("provided"),
  covered: translate("covered"),
  limited: translate("limited-use"),
  notFound: translate("not-found-in-demo-result"),
  requested: translate("requested"),
  pending: translate("pending"),
};

export function SourceChecklist({ coverage, documents, clima, download, onRequest }: {
  coverage: SourceCoverage;
  documents: SourceDocument[];
  clima: boolean;
  download: (number: number) => void;
  onRequest: (source: SourceCoverage["rows"][number]) => void;
}) {
  const providedCount = coverage.rows.filter((row) => row.status === "provided").length;
  return (
    <section className={styles.card} aria-labelledby="sources-checklist-heading">
      <h2 id="sources-checklist-heading">{translate("checklist-essential-sources-for-your-crva")}</h2>
      <p className={styles.small}>
        {translate("your-crva-meets-the-essential-requirements-when-every")}
        {clima
          ? translate("in-clima-mode-only-positive-demo-matches-count")
          : ""}{" "}
        {translate("your-city-boundary-and-population-census-are-provided")}
      </p>
      <div className={styles.progressRow}>
        <p className={styles.small}>
          <b>
            {coverage.covered} {translate("of")} {coverage.total} {translate("essential-requirements-covered")}
          </b>{" "}
          <span>· {providedCount} {translate("provided-for-you")}</span>
        </p>
        <progress
          className={styles.progress}
          max={Math.max(coverage.total, 1)}
          value={coverage.covered}
          aria-label={translate("essential-requirements-covered-2")}
        />
      </div>
      <p className={styles.tableHint} id="sources-checklist-table-hint">
        {translate("swipe-or-scroll-sideways-to-see-every-checklist")}
      </p>
      <div
        className={styles.tableScroll}
        role="region"
        aria-label={translate("essential-sources-checklist-table")}
        aria-describedby="sources-checklist-table-hint"
        tabIndex={0}
      >
        <table className={`${styles.table} ${styles.checklist}`}>
          <thead>
            <tr>
              <th>
                <span className={styles.sr}>{translate("covered")}</span>
              </th>
              <th>#</th>
              <th>{translate("source")}</th>
              <th>{translate("what-its-usually-called")}</th>
              <th>{translate("who-could-help")}</th>
              <th>{translate("status")}</th>
            </tr>
          </thead>
          <tbody>
            {coverage.rows.map((row) => (
              <tr key={row.n}>
                <td>
                  <span
                    className={`${styles.tick} ${sourceIsCovered(row.status) ? styles.ticked : ""}`}
                    aria-label={sourceIsCovered(row.status) ? translate("covered") : translate("not-covered-yet")}
                  >
                    {sourceIsCovered(row.status) ? "✓" : ""}
                  </span>
                </td>
                <td>{row.n}</td>
                <td>
                  {row.name}
                  {row.status === "provided" ? (
                    <div className={styles.sourceFrom}>
                      {translate("from")}{" "}
                      {row.n === 1
                        ? translate("city-boundary-national-mapping-agency-2024")
                        : translate("population-census-2022-national-statistics-office-2022")}
                    </div>
                  ) : (
                    row.matchedDocs.length > 0 && (
                      <div className={styles.sourceFrom}>
                        {translate("matched")}{" "}
                        {row.matchedDocs
                          .map((id) => documents.find((document) => document.documentId === id))
                          .filter((document): document is SourceDocument => !!document)
                          .map(documentName)
                          .join(" · ")}
                      </div>
                    )
                  )}
                </td>
                <td className={styles.muted}>{row.usualNames.join(", ")}</td>
                <td>
                  {row.status === "provided" ? (
                    <>
                      <span className={styles.muted}>{translate("provided-for-every-city")}</span>
                      <button className={styles.download} onClick={() => download(row.n)}>
                        <Icon name="upload" /> {translate("download-the-source")}
                      </button>
                    </>
                  ) : row.status === "pending" || row.status === "requested" ? (
                    <button
                      className={styles.helper}
                      onClick={() => onRequest(row)}
                    >
                      {row.helper}
                    </button>
                  ) : (
                    <span className={styles.muted}>{row.helper}</span>
                  )}
                </td>
                <td>
                  <Tag
                    status={
                      sourceIsCovered(row.status) && row.status !== "limited"
                        ? "ok"
                        : row.status === "requested"
                          ? undefined
                          : "warn"
                    }
                  >
                    {clima &&
                    row.status === "pending" &&
                    documents.some((document) => document.details.covers.includes(row.n))
                      ? translate("not-verified")
                      : STATUS_LABELS[row.status]}
                  </Tag>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </section>
  );
}
