"use client";

import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useEffect, useMemo, useRef, useState, type DragEvent } from "react";

import { Dialog } from "@/components/dialog";
import type { Crva } from "@/api/client";
import { sourcesApi } from "@/api/sources-api";
import { createDemoSourceFile, demoSourceDetails, providedSourceDownload } from "@/lib/crva/sources-demo";
import {
  calculateSourceCoverage,
  MAX_SOURCE_DOCUMENTS,
  SOURCE_GROUPS,
  sourceDetailsComplete,
  sourceFileIssue,
  sourceIsCovered,
  sourceWarnings,
  type SourceCoverage,
  type SourceDetails,
  type SourceDocument,
  type SourceRequest,
} from "@domain/sources";
import { assessmentMode, type Taxonomy } from "@domain/workflow";

import styles from "./sources.module.css";

type PendingSource = { id: string; file: File; details: SourceDetails };
type Modal =
  | { kind: "upload" }
  | { kind: "details"; pendingId: string; file: File; details: SourceDetails }
  | { kind: "edit"; document: SourceDocument }
  | { kind: "remove"; document: SourceDocument }
  | { kind: "request"; source: SourceCoverage["rows"][number] };

const EMPTY_DETAILS: SourceDetails = {
  title: "",
  publisher: "",
  year: null,
  area: "",
  language: "",
  licence: "",
  covers: [],
};
const STATUS_LABELS = {
  provided: "Provided",
  covered: "Covered",
  limited: "Limited use",
  notFound: "Not found in demo result",
  requested: "Requested",
  pending: "Pending",
};
const DEMO_FILES = [
  "climate_action_plan_2020.pdf",
  "heat_health_report.pdf",
  "weather_station_records_2024.pdf",
  "climate_projections_2022.pdf",
  "public_transport_2021.pdf",
  "social_vulnerability_index.pdf",
];

function Icon({ name }: { name: "file" | "upload" | "trash" }) {
  return (
    <svg
      className={styles.icon}
      width="16"
      height="16"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.7"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      {name === "file" ? (
        <>
          <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z" />
          <path d="M14 2v6h6M8 13h8M8 17h6" />
        </>
      ) : name === "trash" ? (
        <>
          <path d="M3 6h18M9 6V3h6v3M5 6l1 15h12l1-15M10 10v7M14 10v7" />
        </>
      ) : (
        <>
          <path d="M12 3v12m-5-5 5 5 5-5M4 16v5h16v-5" />
        </>
      )}
    </svg>
  );
}

function Tag({ status, children }: { status?: "ok" | "warn"; children: React.ReactNode }) {
  return (
    <span className={`${styles.tag} ${status === "ok" ? styles.ok : status === "warn" ? styles.warn : ""}`}>
      {children}
    </span>
  );
}

function errorText(error: unknown): string {
  return error instanceof Error ? error.message : "Something went wrong. Please try again.";
}

function documentName(document: SourceDocument): string {
  return document.details.title || document.file;
}
function shortSource(name: string): string {
  return name.replace(/[:(].*/, "").trim();
}
function fileSize(file: File): string {
  return file.size < 1024 * 1024
    ? `${Math.max(1, Math.round(file.size / 1024))} KB`
    : `${(file.size / (1024 * 1024)).toFixed(1)} MB`;
}

export function Sources({
  cityId,
  crva,
  taxonomy,
  onExit,
  onContinue,
}: {
  cityId: string;
  crva: Crva;
  taxonomy: Taxonomy;
  onExit: () => void;
  onContinue: () => void;
}) {
  const api = useMemo(() => sourcesApi(cityId, crva.id), [cityId, crva.id]);
  const queryClient = useQueryClient();
  const documentKey = useMemo(() => ["crva", cityId, crva.id, "documents"], [cityId, crva.id]);
  const coverageKey = useMemo(() => ["crva", cityId, crva.id, "source-coverage"], [cityId, crva.id]);
  const [modal, setModal] = useState<Modal | null>(null);
  const [pending, setPending] = useState<PendingSource[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState("");
  const [dragging, setDragging] = useState(false);
  const [needsValidation, setNeedsValidation] = useState(false);
  const [validating, setValidating] = useState(false);
  const [pollExpired, setPollExpired] = useState(false);
  const fileInput = useRef<HTMLInputElement>(null);
  const validationRequested = useRef(false);
  const documentPollingStarted = useRef(0);
  const dirtyStorageKey = `crva:${cityId}:${crva.id}:sources-dirty`;
  const clima = assessmentMode(crva) === "clima";
  const documentsQuery = useQuery({
    queryKey: documentKey,
    queryFn: ({ signal }) => {
      if (!documentPollingStarted.current) documentPollingStarted.current = Date.now();
      return api.documents(signal);
    },
    retry: false,
    refetchInterval: (query) =>
      Date.now() - documentPollingStarted.current < 90000 &&
      query.state.data?.some(
        (document) => document.latestRun?.status === "queued" || document.latestRun?.status === "running",
      )
        ? 1500
        : false,
  });
  const coverageQuery = useQuery({
    queryKey: coverageKey,
    queryFn: async ({ signal }) => {
      const result = await api.coverage(signal);
      try {
        if (sessionStorage.getItem(dirtyStorageKey) === "validating") validationRequested.current = true;
      } catch {
        /* Storage is optional. */
      }
      if (result.validation === "completed" && validationRequested.current) {
        validationRequested.current = false;
        setValidating(false);
        setNeedsValidation(false);
        try {
          sessionStorage.removeItem(dirtyStorageKey);
        } catch {
          /* Storage is optional. */
        }
        setNotice("Source coverage checked. Review the checklist below.");
      } else {
        try {
          if (sessionStorage.getItem(dirtyStorageKey)) setNeedsValidation(true);
        } catch {
          /* Storage is optional. */
        }
      }
      return result;
    },
    retry: false,
    refetchInterval: (query) => (!pollExpired && query.state.data?.validation === "running" ? 1100 : false),
  });
  const documents = useMemo(() => documentsQuery.data ?? [], [documentsQuery.data]);
  const coverage = calculateSourceCoverage(
    documents,
    coverageQuery.data,
    taxonomy.essentialSources,
    assessmentMode(crva),
  );
  const running = validating || coverageQuery.data?.validation === "running";
  const validationPending = clima && (needsValidation || coverageQuery.data?.validation !== "completed");
  const ready =
    documents.length > 0 &&
    documents.every((document) => sourceDetailsComplete(document.details)) &&
    !running &&
    !validationPending &&
    !documentsQuery.isError &&
    !coverageQuery.isError;
  const startTip = !documents.length
    ? "Upload at least one document to continue."
    : running
      ? "The demo coverage check is running. You can continue when it’s done."
      : documents.some((document) => !sourceDetailsComplete(document.details))
        ? "Complete each document’s details to continue."
        : "Run the demo source-coverage check to continue.";

  useEffect(() => {
    if (!running || pollExpired) return;
    const timer = window.setTimeout(() => setPollExpired(true), 90000);
    return () => window.clearTimeout(timer);
  }, [running, pollExpired]);

  function show(next: Modal) {
    setError(null);
    setModal(next);
  }
  function close() {
    if (!busy) {
      setModal(null);
      setError(null);
    }
  }

  function selectFiles(files: File[]) {
    const issues = files.map(sourceFileIssue).filter(Boolean);
    const valid = files.filter((file) => !sourceFileIssue(file));
    if (documents.length + pending.length + valid.length > MAX_SOURCE_DOCUMENTS) {
      setError(
        `An assessment can hold at most ${MAX_SOURCE_DOCUMENTS} documents. Remove a document before adding more.`,
      );
      return;
    }
    setPending((previous) => [
      ...previous,
      ...valid.map((file) => ({ id: crypto.randomUUID(), file, details: { ...EMPTY_DETAILS, covers: [] } })),
    ]);
    setError(issues.length ? issues.join(" ") : null);
    if (valid.length) setModal({ kind: "upload" });
  }

  function handleDrop(event: DragEvent<HTMLElement>) {
    event.preventDefault();
    event.stopPropagation();
    setDragging(false);
    if (!busy && !documentsQuery.isPending) selectFiles(Array.from(event.dataTransfer.files));
  }

  async function refreshCoverage() {
    await queryClient.invalidateQueries({ queryKey: coverageKey });
  }

  function markChanged() {
    try {
      sessionStorage.setItem(dirtyStorageKey, "dirty");
    } catch {
      /* Storage is optional. */
    }
    validationRequested.current = false;
    documentPollingStarted.current = Date.now();
    setNeedsValidation(true);
    setValidating(false);
    setPollExpired(false);
    queryClient.setQueryData<SourceCoverage>(coverageKey, (previous) =>
      previous ? { ...previous, validation: "idle" } : previous,
    );
  }

  async function addSources() {
    setBusy(true);
    setError(null);
    try {
      for (const source of pending) {
        const document = await api.upload(source.file, source.details);
        queryClient.setQueryData<SourceDocument[]>(documentKey, (previous) => [
          document,
          ...(previous ?? []),
        ]);
        setPending((previous) => previous.filter((item) => item.id !== source.id));
        markChanged();
      }
      await refreshCoverage();
      setModal(null);
      setNotice("Sources added. Your checklist has been updated.");
    } catch (issue) {
      setError(errorText(issue));
    } finally {
      setBusy(false);
    }
  }

  async function saveDetails(details: SourceDetails) {
    if (modal?.kind === "details") {
      setPending((previous) =>
        previous.map((item) => (item.id === modal.pendingId ? { ...item, details } : item)),
      );
      setModal({ kind: "upload" });
      return;
    }
    if (modal?.kind !== "edit") return;
    setBusy(true);
    setError(null);
    try {
      const updated = await api.update(modal.document.documentId, details);
      queryClient.setQueryData<SourceDocument[]>(documentKey, (previous) =>
        previous?.map((document) => (document.documentId === updated.documentId ? updated : document)),
      );
      markChanged();
      await refreshCoverage();
      setModal(null);
      setNotice("Source details saved.");
    } catch (issue) {
      setError(errorText(issue));
    } finally {
      setBusy(false);
    }
  }

  async function removeDocument() {
    if (modal?.kind !== "remove") return;
    setBusy(true);
    setError(null);
    try {
      await api.remove(modal.document.documentId);
      queryClient.setQueryData<SourceDocument[]>(documentKey, (previous) =>
        previous?.filter((document) => document.documentId !== modal.document.documentId),
      );
      markChanged();
      await refreshCoverage();
      setModal(null);
      setNotice("Document removed. Your checklist has been updated.");
    } catch (issue) {
      setError(errorText(issue));
    } finally {
      setBusy(false);
    }
  }

  async function validate() {
    setBusy(true);
    setError(null);
    setPollExpired(false);
    try {
      await api.validate();
      try {
        sessionStorage.setItem(dirtyStorageKey, "validating");
      } catch {
        /* Storage is optional. */
      }
      validationRequested.current = true;
      setValidating(true);
      queryClient.setQueryData<SourceCoverage>(coverageKey, (previous) =>
        previous ? { ...previous, validation: "running" } : previous,
      );
      await refreshCoverage();
    } catch (issue) {
      setError(errorText(issue));
      setValidating(false);
    } finally {
      setBusy(false);
    }
  }

  async function requestSource(request: SourceRequest) {
    setBusy(true);
    setError(null);
    try {
      await api.request(request);
      await refreshCoverage();
      setModal(null);
      setNotice("Request saved for this demo. No email was sent.");
    } catch (issue) {
      setError(errorText(issue));
    } finally {
      setBusy(false);
    }
  }

  function download(number: number) {
    const source = providedSourceDownload(number);
    const url = URL.createObjectURL(new Blob([source.content], { type: source.type }));
    const link = document.createElement("a");
    link.href = url;
    link.download = source.name;
    link.click();
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
    setNotice("Demo source downloaded.");
  }

  const validCount = documents.filter((document) => sourceWarnings(document).length === 0).length;
  const providedCount = coverage.rows.filter((row) => row.status === "provided").length;
  const hasMissing = coverage.rows.some((row) => row.status === "notFound");
  const hasUnverified = documents.some((document) =>
    document.details.covers.some((number) => {
      const row = coverage.rows.find((item) => item.n === number);
      return (
        !row?.matchedDocs.includes(document.documentId) && !row?.notFoundIn.includes(document.documentId)
      );
    }),
  );

  return (
    <div className={styles.page}>
      <nav className={styles.crumb} aria-label="Breadcrumb">
        <span>
          <button className={styles.link} onClick={onExit}>
            ← CRVA hub
          </button>
          <span className={styles.muted}> / {crva.title} / Sources</span>
        </span>
        <span className={styles.small}>{clima ? "With Clima" : "Without AI"}</span>
      </nav>
      <main className={styles.main}>
        <header className={styles.heading}>
          <h1>Upload and validate your sources</h1>
          <p className={styles.muted}>
            Upload your documents and, for each one, add its details and say which essential sources it
            covers.{" "}
            {clima
              ? "Its details are validated as you add it. Then run the demo coverage check: it matches declarations against Riverton sample results, rather than reading your PDF. Declarations without a matching result stay unverified."
              : "Each document is validated as you add it and ticks off the checklist."}
          </p>
        </header>
        {notice && (
          <span className={styles.sr} role="status">
            {notice}
          </span>
        )}
        {(documentsQuery.isError || coverageQuery.isError) && (
          <div className={styles.error} role="alert">
            <span>Couldn’t load your sources. {errorText(documentsQuery.error || coverageQuery.error)}</span>
            <button
              className={styles.secondary}
              onClick={() => {
                void documentsQuery.refetch();
                void coverageQuery.refetch();
              }}
            >
              Try again
            </button>
          </div>
        )}
        {error && !modal && (
          <div className={styles.error} role="alert">
            {error}
          </div>
        )}
        {pollExpired && (
          <div className={styles.error} role="alert">
            <span>This check is taking longer than expected. Your documents are saved.</span>
            <button
              className={styles.secondary}
              onClick={() => {
                setPollExpired(false);
                void coverageQuery.refetch();
              }}
            >
              Check again
            </button>
            <button className={styles.secondary} disabled={busy} onClick={validate}>
              Restart validation
            </button>
          </div>
        )}
        <section className={styles.card} aria-labelledby="sources-documents-heading">
          <div className={styles.row}>
            <h2 id="sources-documents-heading">Your documents</h2>
            <div className={styles.actions}>
              {clima && documents.length > 0 && (
                <button
                  className={styles.secondary}
                  onClick={validate}
                  disabled={busy || (running && !pollExpired) || !validationPending}
                >
                  {running && !pollExpired ? (
                    <>
                      <span className={styles.spinner} /> Validating…
                    </>
                  ) : (
                    "✦ Validate source coverage"
                  )}
                </button>
              )}
              <span
                className={styles.tip}
                tabIndex={ready ? undefined : 0}
                title={ready ? undefined : startTip}
                aria-label={ready ? undefined : startTip}
              >
                <button
                  className={styles.primary}
                  onClick={onContinue}
                  disabled={!ready || busy}
                  aria-describedby={ready ? undefined : "sources-start-tip"}
                >
                  Start with what I have →
                </button>
              </span>
              {!ready && (
                <span className={styles.sr} id="sources-start-tip">
                  {startTip}
                </span>
              )}
            </div>
          </div>
          <label
            className={`${styles.dropzone} ${dragging ? styles.dragging : ""}`}
            onDragOver={(event) => {
              event.preventDefault();
              setDragging(true);
            }}
            onDragLeave={() => setDragging(false)}
            onDrop={handleDrop}
          >
            <input
              ref={fileInput}
              className={styles.sr}
              type="file"
              multiple
              accept=".pdf,application/pdf"
              disabled={busy || documentsQuery.isPending}
              aria-label="Upload your documents"
              onChange={(event) => {
                selectFiles(Array.from(event.target.files ?? []));
                event.target.value = "";
              }}
            />
            <Icon name="upload" />
            <b>Click or drag to upload your documents</b>
            <span className={styles.small}>PDF · Maximum size 20 MB per document</span>
          </label>
          {documentsQuery.isPending && (
            <p className={styles.small} role="status">
              Loading your documents…
            </p>
          )}
          {documents.length > 0 && (
            <>
              <p className={styles.small} aria-live="polite">
                {validCount} of {documents.length} document{documents.length === 1 ? "" : "s"} valid
                {clima
                  ? running
                    ? " · demo coverage check running"
                    : validationPending
                      ? ` · ${documents.length} to validate`
                      : hasMissing
                        ? " · some declarations have no demo match: review them, or continue"
                        : hasUnverified
                          ? " · some declarations are unverified: review them, or continue"
                          : " · declared sources matched in the demo data"
                  : ""}
              </p>
              <p className={styles.tableHint} id="sources-document-table-hint">
                Swipe or scroll sideways for coverage and document actions →
              </p>
              <div
                className={styles.tableScroll}
                role="region"
                aria-label="Your documents table"
                aria-describedby="sources-document-table-hint"
                tabIndex={0}
              >
                <table className={styles.table}>
                  <thead>
                    <tr>
                      <th>Document</th>
                      <th>Source details</th>
                      <th>Covers</th>
                      <th>
                        <span className={styles.sr}>Actions</span>
                      </th>
                    </tr>
                  </thead>
                  <tbody>
                    {documents.map((document) => (
                      <tr key={document.documentId}>
                        <td>
                          <div className={styles.documentTitle}>
                            <Icon name="file" />
                            <span>
                              {documentName(document)}
                              <span className={styles.fileName}>{document.file}</span>
                            </span>
                          </div>
                        </td>
                        <td>
                          {sourceWarnings(document).length ? (
                            sourceWarnings(document).map((warning) => (
                              <Tag key={warning} status="warn">
                                {warning}
                              </Tag>
                            ))
                          ) : (
                            <Tag status="ok">✓ Valid</Tag>
                          )}
                        </td>
                        <td>
                          <div className={styles.coverList}>
                            {running ? (
                              <span className={styles.small}>
                                <span className={styles.spinner} /> Checking sources…
                              </span>
                            ) : (
                              <>
                                {document.details.covers.map((number) => {
                                  const row = coverage.rows.find((item) => item.n === number);
                                  const missing = row?.notFoundIn.includes(document.documentId);
                                  const matched = row?.matchedDocs.includes(document.documentId);
                                  return (
                                    <div key={number}>
                                      {number} · {shortSource(row?.name ?? "Source")}
                                      {clima &&
                                        !validationPending &&
                                        (missing ? (
                                          <>
                                            {" "}
                                            <Tag status="warn">Not found in demo result</Tag>
                                          </>
                                        ) : matched ? (
                                          <span className={styles.found} aria-label="Matched in demo data">
                                            {" "}
                                            ✓
                                          </span>
                                        ) : (
                                          <Tag status="warn">Not verified</Tag>
                                        ))}
                                    </div>
                                  );
                                })}
                                {clima && validationPending && (
                                  <span className={styles.muted}>Not validated yet</span>
                                )}
                              </>
                            )}
                            {clima && document.latestRun?.status === "failed" && (
                              <Tag status="warn">
                                Document reading failed.{" "}
                                {document.latestRun.error || "Remove and upload the document again to retry."}
                              </Tag>
                            )}
                          </div>
                        </td>
                        <td>
                          <div className={styles.documentActions}>
                            <button
                              className={styles.secondary}
                              disabled={busy || running}
                              aria-label={`Edit details for ${documentName(document)}`}
                              onClick={() => show({ kind: "edit", document })}
                            >
                              Edit details
                            </button>
                            <button
                              className={`${styles.secondary} ${styles.danger}`}
                              disabled={busy || running}
                              aria-label={`Remove ${documentName(document)}`}
                              onClick={() => show({ kind: "remove", document })}
                            >
                              <Icon name="trash" /> Remove
                            </button>
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </>
          )}
          <button className={`${styles.link} ${styles.demoEntry}`} onClick={() => show({ kind: "upload" })}>
            Demo only · try sample documents
          </button>
        </section>
        <section className={styles.card} aria-labelledby="sources-checklist-heading">
          <h2 id="sources-checklist-heading">Checklist: essential sources for your CRVA</h2>
          <p className={styles.small}>
            Your CRVA meets the essential requirements when every source on this list is covered. You don’t
            need one document per row: one document can cover several. Rows are ticked off from what you
            declare each document covers.
            {clima
              ? " In Clima mode, only positive demo matches count as covered; other declarations remain unverified."
              : ""}{" "}
            Your city boundary and population census are provided for every city.
          </p>
          <div className={styles.progressRow}>
            <p className={styles.small}>
              <b>
                {coverage.covered} of {coverage.total} essential requirements covered
              </b>{" "}
              <span>· {providedCount} provided for you</span>
            </p>
            <progress
              className={styles.progress}
              max={Math.max(coverage.total, 1)}
              value={coverage.covered}
              aria-label="Essential requirements covered"
            />
          </div>
          <p className={styles.tableHint} id="sources-checklist-table-hint">
            Swipe or scroll sideways to see every checklist column →
          </p>
          <div
            className={styles.tableScroll}
            role="region"
            aria-label="Essential sources checklist table"
            aria-describedby="sources-checklist-table-hint"
            tabIndex={0}
          >
            <table className={`${styles.table} ${styles.checklist}`}>
              <thead>
                <tr>
                  <th>
                    <span className={styles.sr}>Covered</span>
                  </th>
                  <th>#</th>
                  <th>Source</th>
                  <th>What it’s usually called</th>
                  <th>Who could help</th>
                  <th>Status</th>
                </tr>
              </thead>
              <tbody>
                {coverage.rows.map((row) => (
                  <tr key={row.n}>
                    <td>
                      <span
                        className={`${styles.tick} ${sourceIsCovered(row.status) ? styles.ticked : ""}`}
                        aria-label={sourceIsCovered(row.status) ? "Covered" : "Not covered yet"}
                      >
                        {sourceIsCovered(row.status) ? "✓" : ""}
                      </span>
                    </td>
                    <td>{row.n}</td>
                    <td>
                      {row.name}
                      {row.status === "provided" ? (
                        <div className={styles.sourceFrom}>
                          ↳ From:{" "}
                          {row.n === 1
                            ? "City boundary · National mapping agency, 2024"
                            : "Population census 2022 · National Statistics Office, 2022"}
                        </div>
                      ) : (
                        row.matchedDocs.length > 0 && (
                          <div className={styles.sourceFrom}>
                            ↳ Matched:{" "}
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
                          <span className={styles.muted}>Provided for every city</span>
                          <button className={styles.download} onClick={() => download(row.n)}>
                            <Icon name="upload" /> Download the source
                          </button>
                        </>
                      ) : row.status === "pending" || row.status === "requested" ? (
                        <button
                          className={styles.helper}
                          onClick={() => show({ kind: "request", source: row })}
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
                          ? "Not verified"
                          : STATUS_LABELS[row.status]}
                      </Tag>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
        <nav className={styles.navigation} aria-label="Step navigation">
          <button className={styles.secondary} onClick={onExit}>
            ← Back
          </button>
        </nav>
      </main>
      {modal?.kind === "upload" && (
        <Dialog title="Add sources and edit their details" onClose={close} className={styles.dialog}>
          <div
            className={`${styles.uploadArea} ${dragging ? styles.dragging : ""}`}
            role="group"
            aria-label="Upload files"
            onDragOver={(event) => {
              event.preventDefault();
              setDragging(true);
            }}
            onDragLeave={(event) => {
              if (
                !(event.relatedTarget instanceof Node) ||
                !event.currentTarget.contains(event.relatedTarget)
              )
                setDragging(false);
            }}
            onDrop={handleDrop}
          >
            <p className={styles.small}>
              Add each document’s details, and the essential sources it covers, before adding it. Each
              document’s details are validated as it’s added
              {clima
                ? ". Then run the demo coverage check against Riverton sample results; your PDF is not read by AI."
                : "."}
            </p>
            {!pending.length ? (
              <button
                className={styles.dialogDrop}
                disabled={busy}
                onClick={() => fileInput.current?.click()}
              >
                <Icon name="upload" /> Click or drag to upload your file
              </button>
            ) : (
              <ul className={styles.pendingList}>
                {pending.map((source) => (
                  <li key={source.id}>
                    <span>
                      <Icon name="file" /> {source.file.name}{" "}
                      <span className={styles.small}>· {fileSize(source.file)}</span>
                    </span>
                    <div className={styles.actions}>
                      <Tag status={sourceDetailsComplete(source.details) ? "ok" : "warn"}>
                        {sourceDetailsComplete(source.details) ? "✓ Details complete" : "Details needed"}
                      </Tag>
                      <button
                        className={styles.secondary}
                        disabled={busy}
                        aria-label={`Edit details for ${source.file.name}`}
                        onClick={() =>
                          show({
                            kind: "details",
                            pendingId: source.id,
                            file: source.file,
                            details: source.details,
                          })
                        }
                      >
                        Edit details
                      </button>
                      <button
                        className={styles.iconButton}
                        disabled={busy}
                        aria-label={`Discard ${source.file.name}`}
                        onClick={() =>
                          setPending((previous) => previous.filter((item) => item.id !== source.id))
                        }
                      >
                        <Icon name="trash" />
                      </button>
                    </div>
                  </li>
                ))}
              </ul>
            )}
            <p className={styles.small}>PDF · Maximum size 20 MB per document</p>
            <div className={styles.demo}>
              <span className={styles.small}>
                <b>Demo only</b> · not part of the product
              </span>
              <button
                className={styles.secondary}
                disabled={busy || documents.length + pending.length >= MAX_SOURCE_DOCUMENTS}
                onClick={() => {
                  const used = new Set([
                    ...documents.map((document) => document.file),
                    ...pending.map((source) => source.file.name),
                  ]);
                  selectFiles(
                    DEMO_FILES.filter((file) => !used.has(file))
                      .slice(0, 3)
                      .map(createDemoSourceFile),
                  );
                }}
              >
                Use demo documents
              </button>
            </div>
            {pending.length > 0 && (
              <button className={styles.link} disabled={busy} onClick={() => fileInput.current?.click()}>
                + Add another PDF
              </button>
            )}
            {error && (
              <p className={styles.error} role="alert">
                {error}
              </p>
            )}
            <div className={styles.dialogActions}>
              <button
                className={styles.secondary}
                disabled={busy}
                onClick={() => {
                  setPending([]);
                  close();
                }}
              >
                Cancel
              </button>
              <button
                className={styles.primary}
                disabled={
                  busy || !pending.length || !pending.every((source) => sourceDetailsComplete(source.details))
                }
                onClick={addSources}
              >
                {busy ? "Adding sources…" : "Add sources"}
              </button>
            </div>
          </div>
        </Dialog>
      )}
      {(modal?.kind === "details" || modal?.kind === "edit") && (
        <DetailsEditor
          key={modal.kind === "details" ? modal.pendingId : modal.document.documentId}
          file={modal.kind === "details" ? modal.file : undefined}
          fileName={modal.kind === "details" ? modal.file.name : modal.document.file}
          initial={modal.kind === "details" ? modal.details : modal.document.details}
          taxonomy={taxonomy}
          clima={clima}
          busy={busy}
          error={error}
          pending={modal.kind === "details"}
          onClose={close}
          onBack={() => (modal.kind === "details" ? show({ kind: "upload" }) : close())}
          onSave={saveDetails}
        />
      )}
      {modal?.kind === "remove" && (
        <Dialog title={`Remove ${documentName(modal.document)}?`} onClose={close} className={styles.dialog}>
          <p>
            It’s removed from this CRVA, and the essential sources it covered are no longer ticked unless
            another document covers them.
            {clima
              ? " Review any answers that relied on it. This demo does not automatically flag or update existing drafts."
              : ""}
          </p>
          {error && (
            <p className={styles.error} role="alert">
              {error}
            </p>
          )}
          <div className={styles.dialogActions}>
            <button className={styles.secondary} disabled={busy} onClick={close}>
              Cancel
            </button>
            <button className={styles.removeButton} disabled={busy} onClick={removeDocument}>
              {busy ? "Removing…" : "Remove document"}
            </button>
          </div>
        </Dialog>
      )}
      {modal?.kind === "request" && (
        <RequestEditor
          source={modal.source}
          crva={crva}
          busy={busy}
          error={error}
          onClose={close}
          onSave={requestSource}
        />
      )}
    </div>
  );
}

function DetailsEditor({
  file,
  fileName,
  initial,
  taxonomy,
  clima,
  busy,
  error,
  pending,
  onClose,
  onBack,
  onSave,
}: {
  file?: File;
  fileName: string;
  initial: SourceDetails;
  taxonomy: Taxonomy;
  clima: boolean;
  busy: boolean;
  error: string | null;
  pending: boolean;
  onClose: () => void;
  onBack: () => void;
  onSave: (details: SourceDetails) => void;
}) {
  const [details, setDetails] = useState<SourceDetails>({ ...initial, covers: [...initial.covers] });
  const year = new Date().getFullYear();
  const area = taxonomy.areas.find((area) => area.id === details.area);
  const licence = taxonomy.licences.find((licence) => licence.id === details.licence);
  function field<K extends keyof SourceDetails>(key: K, value: SourceDetails[K]) {
    setDetails((previous) => ({ ...previous, [key]: value }));
  }
  return (
    <Dialog title="Edit the source’s details" onClose={onClose} wide className={styles.dialog}>
      <div className={styles.demo}>
        <span className={styles.small}>
          <b>Demo only</b> · not part of the product
        </span>
        <button
          className={styles.secondary}
          disabled={busy}
          onClick={() => setDetails((previous) => demoSourceDetails(fileName, previous, taxonomy))}
        >
          ⚡ Autofill the details
        </button>
      </div>
      <p className={styles.small}>
        Fill in every detail and say which essential sources this document covers.{" "}
        {clima
          ? "The demo compares your declarations with Riverton sample results; it does not read your PDF."
          : "They fill in your checklist."}
      </p>
      <div className={styles.fileBox}>
        <Icon name="file" /> {fileName}
        {file && <span className={styles.small}> · {fileSize(file)}</span>}
      </div>
      <form
        className={styles.form}
        onSubmit={(event) => {
          event.preventDefault();
          if (!busy && sourceDetailsComplete(details)) onSave(details);
        }}
      >
        <label className={styles.field}>
          Title *
          <input
            required
            value={details.title ?? ""}
            disabled={busy}
            onChange={(event) => field("title", event.target.value)}
          />
        </label>
        <div className={styles.formGrid}>
          <label className={styles.field}>
            Publisher *
            <input
              required
              value={details.publisher ?? ""}
              disabled={busy}
              onChange={(event) => field("publisher", event.target.value)}
            />
          </label>
          <div>
            <label className={styles.field}>
              Year of the data *
              <input
                required
                inputMode="numeric"
                type="number"
                min="1000"
                max={year}
                value={details.year ?? ""}
                disabled={busy}
                onChange={(event) => field("year", event.target.value ? Number(event.target.value) : null)}
                aria-describedby="source-year-hint"
              />
            </label>
            <p
              className={`${styles.hint} ${!details.year || details.year < year - 10 || details.year > year ? styles.warningText : ""}`}
              id="source-year-hint"
            >
              {!details.year
                ? "Enter the year of the data"
                : details.year > year
                  ? "The year cannot be in the future"
                  : details.year < year - 10
                    ? `Older than 10 years: the guideline asks for data from ${year - 10} or later`
                    : "✓ Within the last 10 years"}
            </p>
          </div>
        </div>
        <div className={styles.formGrid}>
          <div>
            <label className={styles.field}>
              Area the data covers *
              <select
                required
                value={details.area ?? ""}
                disabled={busy}
                onChange={(event) => field("area", event.target.value)}
              >
                <option value="">Choose…</option>
                {taxonomy.areas.map((area) => (
                  <option key={area.id} value={area.id}>
                    {area.label}
                  </option>
                ))}
              </select>
            </label>
            <p className={`${styles.hint} ${area?.scope === "wider" ? styles.warningText : ""}`}>
              {area?.scope === "wider"
                ? "Limited use: it covers more than the city, or another place. Use it only where nothing more local exists."
                : "City · Metro area · Province · Country · Another city"}
            </p>
          </div>
          <label className={styles.field}>
            Language *
            <select
              required
              value={details.language ?? ""}
              disabled={busy}
              onChange={(event) => field("language", event.target.value)}
            >
              <option value="">Choose…</option>
              {taxonomy.languages.map((language) => (
                <option key={language.id} value={language.id}>
                  {language.label}
                </option>
              ))}
            </select>
          </label>
        </div>
        <div>
          <label className={styles.field}>
            Licence: can this be shared? *
            <select
              required
              value={details.licence ?? ""}
              disabled={busy}
              onChange={(event) => field("licence", event.target.value)}
            >
              <option value="">Choose…</option>
              {taxonomy.licences.map((licence) => (
                <option key={licence.id} value={licence.id}>
                  {licence.label}
                </option>
              ))}
            </select>
          </label>
          {licence?.shareable === false && (
            <p className={`${styles.hint} ${styles.warningText}`}>
              You can use it in this assessment, but it can’t be quoted in your report or anything you share.
            </p>
          )}
        </div>
        <fieldset className={styles.covers} disabled={busy}>
          <legend>What this document covers *</legend>
          <p className={styles.small}>Tick every essential source it has information on. At least one.</p>
          <div className={styles.coverGrid}>
            {SOURCE_GROUPS.map((group) => (
              <div key={group.title}>
                <b>{group.title}</b>
                {group.numbers.map((number) => {
                  const source = taxonomy.essentialSources.find((source) => source.n === number);
                  return (
                    source && (
                      <label className={styles.checkbox} key={number}>
                        <input
                          type="checkbox"
                          checked={details.covers.includes(number)}
                          onChange={(event) =>
                            field(
                              "covers",
                              event.target.checked
                                ? [...details.covers, number].sort((a, b) => a - b)
                                : details.covers.filter((value) => value !== number),
                            )
                          }
                        />
                        {shortSource(source.name)}
                      </label>
                    )
                  );
                })}
              </div>
            ))}
          </div>
        </fieldset>
        {error && (
          <p className={styles.error} role="alert">
            {error}
          </p>
        )}
        <div className={styles.dialogActions}>
          <button type="button" className={styles.secondary} disabled={busy} onClick={onBack}>
            {pending ? "Back" : "Cancel"}
          </button>
          <button className={styles.primary} type="submit" disabled={busy || !sourceDetailsComplete(details)}>
            {busy ? "Saving…" : "Save details"}
          </button>
        </div>
      </form>
    </Dialog>
  );
}

function RequestEditor({
  source,
  crva,
  busy,
  error,
  onClose,
  onSave,
}: {
  source: SourceCoverage["rows"][number];
  crva: Crva;
  busy: boolean;
  error: string | null;
  onClose: () => void;
  onSave: (request: SourceRequest) => void;
}) {
  const [request, setRequest] = useState<SourceRequest>({
    coreSource: source.n,
    toName: source.helper.replace(/\s*\(.*/, ""),
    toEmail: `${source.helper
      .split(" (")[0]
      .toLowerCase()
      .normalize("NFD")
      .replace(/[\u0300-\u036f]/g, "")
      .replace(/\s+/g, ".")}@riverton.example`,
    message: `Hi ${source.helper.split(" ")[0]},\n\nWe’re preparing ${crva.title}, following the C40 guideline. Could you share the city’s ${shortSource(source.name).toLowerCase()}?\n\nWhat we need:\n• ${source.name}\n• Data from ${new Date().getFullYear() - 10} or later\n• It’s usually in: ${source.usualNames.join(", ")}\n\nPlease reply with the file so we can add it to our assessment.\n\nThank you,\nClimate Change Directorate`,
  });
  const [attachment, setAttachment] = useState("");
  return (
    <Dialog title="New message" onClose={onClose} wide className={styles.dialog}>
      <p className={styles.small}>Demo only · saves a source request. No email is sent.</p>
      <form
        className={styles.form}
        onSubmit={(event) => {
          event.preventDefault();
          if (!busy) onSave(request);
        }}
      >
        <dl className={styles.messageSummary}>
          <div>
            <dt>From</dt>
            <dd>Elena Vidal &lt;elena.vidal@riverton.example&gt;</dd>
          </div>
          <div>
            <dt>Subject</dt>
            <dd>{shortSource(source.name)} for the Riverton climate risk assessment</dd>
          </div>
        </dl>
        <div className={styles.formGrid}>
          <label className={styles.field}>
            To name
            <input
              required
              value={request.toName}
              disabled={busy}
              onChange={(event) => setRequest((previous) => ({ ...previous, toName: event.target.value }))}
            />
          </label>
          <label className={styles.field}>
            To email
            <input
              type="email"
              required
              value={request.toEmail}
              disabled={busy}
              onChange={(event) => setRequest((previous) => ({ ...previous, toEmail: event.target.value }))}
            />
          </label>
        </div>
        <label className={styles.field}>
          <span className={styles.sr}>Message</span>
          <textarea
            rows={12}
            required
            value={request.message}
            disabled={busy}
            onChange={(event) => setRequest((previous) => ({ ...previous, message: event.target.value }))}
          />
        </label>
        {attachment && (
          <Tag>
            <Icon name="file" /> {attachment} · demo attachment
          </Tag>
        )}
        {error && (
          <p className={styles.error} role="alert">
            {error}
          </p>
        )}
        <div className={styles.dialogActions}>
          <label className={styles.secondary}>
            <input
              className={styles.sr}
              type="file"
              disabled={busy}
              onChange={(event) => setAttachment(event.target.files?.[0]?.name ?? "")}
            />
            Attach
          </label>
          <button
            className={styles.primary}
            disabled={busy || !request.message.trim() || !request.toName.trim() || !request.toEmail.trim()}
          >
            {busy ? "Saving…" : "Save demo request"}
          </button>
        </div>
      </form>
    </Dialog>
  );
}
