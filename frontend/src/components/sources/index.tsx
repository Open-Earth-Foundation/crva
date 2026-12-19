"use client";

import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useEffect, useMemo, useRef, useState, type DragEvent } from "react";

import { downloadFile } from "@/lib/download";
import { Dialog } from "@/components/dialog";
import type { Crva } from "@/api/client";
import { sourcesApi } from "@/api/sources-api";
import { createDemoSourceFile, providedSourceDownload } from "@/lib/crva/sources-demo";
import {
  calculateSourceCoverage, MAX_SOURCE_DOCUMENTS, sourceDetailsComplete, sourceFileIssue, sourceWarnings,
  type SourceCoverage, type SourceDetails, type SourceDocument, type SourceRequest,
} from "@domain/sources";
import { assessmentMode, type Taxonomy } from "@domain/workflow";

import styles from "./sources.module.css";

import { Icon, Tag, shortSource, fileSize, documentName } from "./shared";
import { SourceChecklist } from "./checklist";
import { DetailsEditor, RequestEditor } from "./editors";
import { i18n } from "@/i18n";

const t = i18n.getFixedT(null, "sources");

type PendingSource = { id: string; file: File; details: SourceDetails };
type Modal =
  | { kind: "upload" }
  | { kind: "details"; pendingId: string; file: File; details: SourceDetails }
  | { kind: "edit"; document: SourceDocument }
  | { kind: "remove"; document: SourceDocument }
  | { kind: "request"; source: SourceCoverage["rows"][number] };

const EMPTY_DETAILS: SourceDetails = { title: "", publisher: "", year: null, area: "", language: "", licence: "", covers: [] };
const DEMO_FILES = [
  "climate_action_plan_2020.pdf", "heat_health_report.pdf", "weather_station_records_2024.pdf",
  "climate_projections_2022.pdf", "public_transport_2021.pdf", "social_vulnerability_index.pdf",
];

function errorText(error: unknown): string {
  return error instanceof Error ? error.message : t("something-went-wrong-please-try-again");
}

export function Sources({ cityId, crva, taxonomy, onExit, onContinue }: {
  cityId: string; crva: Crva; taxonomy: Taxonomy;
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
  // Session storage is optional. The live validation state still works when access is blocked.
  function storedStatus() {
    try { return sessionStorage.getItem(dirtyStorageKey); } catch { return null; }
  }
  function saveStatus(status: "dirty" | "validating" | null) {
    try {
      if (status) sessionStorage.setItem(dirtyStorageKey, status);
      else sessionStorage.removeItem(dirtyStorageKey);
    } catch { /* Storage is disabled. */ }
  }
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
      query.state.data?.some((document) => document.latestRun?.status === "queued" || document.latestRun?.status === "running")
        ? 1500
        : false,
  });
  const coverageQuery = useQuery({
    queryKey: coverageKey,
    queryFn: async ({ signal }) => {
      const result = await api.coverage(signal);
      const status = storedStatus();
      if (status === "validating") validationRequested.current = true;
      if (result.validation === "completed" && validationRequested.current) {
        validationRequested.current = false;
        setValidating(false);
        setNeedsValidation(false);
        saveStatus(null);
        setNotice(t("source-coverage-checked-review-the-checklist-below"));
      } else if (status) setNeedsValidation(true);
      return result;
    },
    retry: false,
    refetchInterval: (query) => (!pollExpired && query.state.data?.validation === "running" ? 1100 : false),
  });
  const documents = useMemo(() => documentsQuery.data ?? [], [documentsQuery.data]);
  const coverage = calculateSourceCoverage(documents, coverageQuery.data, taxonomy.essentialSources, assessmentMode(crva));
  const running = validating || coverageQuery.data?.validation === "running";
  const validationPending = clima && (needsValidation || coverageQuery.data?.validation !== "completed");
  const complete = documents.length > 0 && documents.every(doc => sourceDetailsComplete(doc.details));
  const ready = complete && !running && !validationPending && !documentsQuery.isError && !coverageQuery.isError;
  const startTip = !documents.length
    ? t("upload-at-least-one-document-to-continue")
    : running
      ? t("the-demo-coverage-check-is-running-you-can")
      : !complete
        ? t("complete-each-documents-details-to-continue")
        : t("run-the-demo-source-coverage-check-to-continue");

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
      setError(t("an-assessment-can-hold-at-most-documents-remove", { MAX_SOURCE_DOCUMENTS }));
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
    saveStatus("dirty");
    validationRequested.current = false;
    documentPollingStarted.current = Date.now();
    setNeedsValidation(true);
    setValidating(false);
    setPollExpired(false);
    queryClient.setQueryData<SourceCoverage>(coverageKey, (previous) => previous ? { ...previous, validation: "idle" } : previous);
  }

  async function saveChange(change: () => Promise<void>, notice: string) {
    setBusy(true);
    setError(null);
    try {
      await change();
      await refreshCoverage();
      setModal(null);
      setNotice(notice);
    } catch (issue) {
      setError(errorText(issue));
    } finally {
      setBusy(false);
    }
  }

  function addSources() {
    return saveChange(async () => {
      for (const source of pending) {
        const document = await api.upload(source.file, source.details);
        queryClient.setQueryData<SourceDocument[]>(documentKey, (previous) => [document, ...(previous ?? [])]);
        setPending((previous) => previous.filter((item) => item.id !== source.id));
        markChanged();
      }
    }, t("sources-added-your-checklist-has-been-updated"));
  }

  async function saveDetails(details: SourceDetails) {
    if (modal?.kind === "details") {
      setPending((previous) => previous.map((item) => (item.id === modal.pendingId ? { ...item, details } : item)));
      setModal({ kind: "upload" });
      return;
    }
    if (modal?.kind !== "edit") return;
    return saveChange(async () => {
      const updated = await api.update(modal.document.documentId, details);
      queryClient.setQueryData<SourceDocument[]>(documentKey, (previous) =>
        previous?.map((document) => (document.documentId === updated.documentId ? updated : document)),
      );
      markChanged();
    }, t("source-details-saved"));
  }

  async function removeDocument() {
    if (modal?.kind !== "remove") return;
    return saveChange(async () => {
      await api.remove(modal.document.documentId);
      queryClient.setQueryData<SourceDocument[]>(documentKey, (previous) =>
        previous?.filter((document) => document.documentId !== modal.document.documentId),
      );
      markChanged();
    }, t("document-removed-your-checklist-has-been-updated"));
  }

  async function validate() {
    setBusy(true);
    setError(null);
    setPollExpired(false);
    try {
      await api.validate();
      saveStatus("validating");
      validationRequested.current = true;
      setValidating(true);
      queryClient.setQueryData<SourceCoverage>(coverageKey, (previous) => previous ? { ...previous, validation: "running" } : previous);
      await refreshCoverage();
    } catch (issue) {
      setError(errorText(issue));
      setValidating(false);
    } finally {
      setBusy(false);
    }
  }

  function requestSource(request: SourceRequest) {
    return saveChange(async () => { await api.request(request); }, t("request-saved-for-this-demo-no-email-was"));
  }

  function download(number: number) {
    const source = providedSourceDownload(number);
    downloadFile(source.content, source.name, source.type);
    setNotice(t("demo-source-downloaded"));
  }

  const validCount = documents.filter((document) => sourceWarnings(document).length === 0).length;
  const hasMissing = coverage.rows.some((row) => row.status === "notFound");
  const hasUnverified = documents.some((document) =>
    document.details.covers.some((number) => {
      const row = coverage.rows.find((item) => item.n === number);
      return (!row?.matchedDocs.includes(document.documentId) && !row?.notFoundIn.includes(document.documentId));
    }),
  );

  return (
    <div className={styles.page}>
      <nav className={styles.crumb} aria-label={t("breadcrumb")}>
        <span>
          <button className={styles.link} onClick={onExit}>{t("crva-hub")}</button>
          <span className={styles.muted}> / {crva.title} {t("sources")}</span>
        </span>
        <span className={styles.small}>{clima ? t("with-clima") : t("without-ai")}</span>
      </nav>
      <main className={styles.main}>
        <header className={styles.heading}>
          <h1>{t("upload-and-validate-your-sources")}</h1>
          <p className={styles.muted}>
            {t("upload-your-documents-and-for-each-one-add")}{" "}
            {clima ? t("its-details-are-validated-as-you-add-it") : t("each-document-is-validated-as-you-add-it")}
          </p>
        </header>
        {notice && (<span className={styles.sr} role="status">{notice}</span>)}
        {(documentsQuery.isError || coverageQuery.isError) && (
          <div className={styles.error} role="alert">
            <span>{t("couldnt-load-your-sources")} {errorText(documentsQuery.error || coverageQuery.error)}</span>
            <button className={styles.secondary} onClick={() => { void documentsQuery.refetch(); void coverageQuery.refetch(); }}>
              {t("try-again")}
            </button>
          </div>
        )}
        {error && !modal && (<div className={styles.error} role="alert">{error}</div>)}
        {pollExpired && (
          <div className={styles.error} role="alert">
            <span>{t("this-check-is-taking-longer-than-expected-your")}</span>
            <button className={styles.secondary} onClick={() => { setPollExpired(false); void coverageQuery.refetch(); }}>
              {t("check-again")}
            </button>
            <button className={styles.secondary} disabled={busy} onClick={validate}>{t("restart-validation")}</button>
          </div>
        )}
        <section className={styles.card} aria-labelledby="sources-documents-heading">
          <div className={styles.row}>
            <h2 id="sources-documents-heading">{t("your-documents")}</h2>
            <div className={styles.actions}>
              {clima && documents.length > 0 && (
                <button className={styles.secondary} onClick={validate} disabled={busy || (running && !pollExpired) || !validationPending}>
                  {running && !pollExpired ? (<><span className={styles.spinner} /> {t("validating")}</>) : (t("validate-source-coverage"))}
                </button>
              )}
              <span className={styles.tip} tabIndex={ready ? undefined : 0} title={ready ? undefined : startTip}
                aria-label={ready ? undefined : startTip}>
                <button className={styles.primary} onClick={onContinue} disabled={!ready || busy}
                  aria-describedby={ready ? undefined : "sources-start-tip"}>
                  {t("start-with-what-i-have")}
                </button>
              </span>
              {!ready && (<span className={styles.sr} id="sources-start-tip">{startTip}</span>)}
            </div>
          </div>
          <label className={`${styles.dropzone} ${dragging ? styles.dragging : ""}`}
            onDragOver={(event) => { event.preventDefault(); setDragging(true); }} onDragLeave={() => setDragging(false)}
            onDrop={handleDrop}>
            <input ref={fileInput} className={styles.sr} type="file" multiple accept=".pdf,application/pdf"
              disabled={busy || documentsQuery.isPending} aria-label={t("upload-your-documents")}
              onChange={(event) => { selectFiles(Array.from(event.target.files ?? [])); event.target.value = ""; }} />
            <Icon name="upload" />
            <b>{t("click-or-drag-to-upload-your-documents")}</b>
            <span className={styles.small}>{t("pdf-maximum-size-20-mb-per-document")}</span>
          </label>
          {documentsQuery.isPending && (<p className={styles.small} role="status">{t("loading-your-documents")}</p>)}
          {documents.length > 0 && (
            <>
              <p className={styles.small} aria-live="polite">
                {validCount} {t("of")} {documents.length} {t("document")}{documents.length === 1 ? "" : "s"} {t("valid")}
                {clima
                  ? running
                    ? t("demo-coverage-check-running")
                    : validationPending
                      ? t("to-validate", { documentsCount: documents.length })
                      : hasMissing
                        ? t("some-declarations-have-no-demo-match-review-them")
                        : hasUnverified
                          ? t("some-declarations-are-unverified-review-them-or-continue")
                          : t("declared-sources-matched-in-the-demo-data")
                  : ""}
              </p>
              <p className={styles.tableHint} id="sources-document-table-hint">{t("swipe-or-scroll-sideways-for-coverage-and-document")}</p>
              <div className={styles.tableScroll} role="region" aria-label={t("your-documents-table")}
                aria-describedby="sources-document-table-hint" tabIndex={0}>
                <table className={styles.table}>
                  <thead>
                    <tr>
                      <th>{t("document-2")}</th>
                      <th>{t("source-details")}</th>
                      <th>{t("covers")}</th>
                      <th><span className={styles.sr}>{t("actions")}</span></th>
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
                            sourceWarnings(document).map((warning) => (<Tag key={warning} status="warn">{warning}</Tag>))
                          ) : (<Tag status="ok">{t("valid-2")}</Tag>)}
                        </td>
                        <td>
                          <div className={styles.coverList}>
                            {running ? (<span className={styles.small}><span className={styles.spinner} /> {t("checking-sources")}</span>) : (
                              <>
                                {document.details.covers.map((number) => {
                                  const row = coverage.rows.find((item) => item.n === number);
                                  const missing = row?.notFoundIn.includes(document.documentId);
                                  const matched = row?.matchedDocs.includes(document.documentId);
                                  return (
                                    <div key={number}>
                                      {number} · {shortSource(row?.name ?? t("source"))}
                                      {clima && !validationPending &&
                                        (missing ? (<>{" "}<Tag status="warn">{t("not-found-in-demo-result")}</Tag></>) : matched ? (
                                          <span className={styles.found} aria-label={t("matched-in-demo-data")}>
                                            {" "}
                                            ✓
                                          </span>
                                        ) : (<Tag status="warn">{t("not-verified")}</Tag>))}
                                    </div>
                                  );
                                })}
                                {clima && validationPending && (<span className={styles.muted}>{t("not-validated-yet")}</span>)}
                              </>
                            )}
                            {clima && document.latestRun?.status === "failed" && (
                              <Tag status="warn">
                                {t("document-reading-failed")}{" "}
                                {document.latestRun.error || t("remove-and-upload-the-document-again-to-retry")}
                              </Tag>
                            )}
                          </div>
                        </td>
                        <td>
                          <div className={styles.documentActions}>
                            <button className={styles.secondary} disabled={busy || running}
                              aria-label={t("edit-details-for", { value1: documentName(document) })}
                              onClick={() => show({ kind: "edit", document })}>
                              {t("edit-details")}
                            </button>
                            <button className={`${styles.secondary} ${styles.danger}`} disabled={busy || running}
                              aria-label={t("remove", { value1: documentName(document) })}
                              onClick={() => show({ kind: "remove", document })}>
                              <Icon name="trash" /> {t("remove-2")}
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
            {t("demo-only-try-sample-documents")}
          </button>
        </section>
        <SourceChecklist coverage={coverage} documents={documents} clima={clima} download={download}
          onRequest={(source) => show({ kind: "request", source })} />
        <nav className={styles.navigation} aria-label={t("step-navigation")}>
          <button className={styles.secondary} onClick={onExit}>{t("back-2")}</button>
        </nav>
      </main>
      {modal?.kind === "upload" && (
        <Dialog title={t("add-sources-and-edit-their-details")} onClose={close} className={styles.dialog}>
          <div className={`${styles.uploadArea} ${dragging ? styles.dragging : ""}`} role="group" aria-label={t("upload-files")}
            onDragOver={(event) => { event.preventDefault(); setDragging(true); }} onDragLeave={(event) => {
              if (
                !(event.relatedTarget instanceof Node) || !event.currentTarget.contains(event.relatedTarget)
              )
                setDragging(false); }} onDrop={handleDrop}>
            <p className={styles.small}>
              {t("add-each-documents-details-and-the-essential-sources")}
              {clima ? ". Then run the demo coverage check against Riverton sample results; your PDF is not read by AI." : "."}
            </p>
            {!pending.length ? (
              <button className={styles.dialogDrop} disabled={busy} onClick={() => fileInput.current?.click()}>
                <Icon name="upload" /> {t("click-or-drag-to-upload-your-file")}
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
                        {sourceDetailsComplete(source.details) ? t("details-complete") : t("details-needed")}
                      </Tag>
                      <button className={styles.secondary} disabled={busy} aria-label={t("edit-details-for-2", { name: source.file.name })}
                        onClick={() => show({ kind: "details", pendingId: source.id, file: source.file, details: source.details }) }
                      >
                        {t("edit-details")}
                      </button>
                      <button className={styles.iconButton} disabled={busy} aria-label={t("discard", { name: source.file.name })}
                        onClick={() => setPending((previous) => previous.filter((item) => item.id !== source.id)) }>
                        <Icon name="trash" />
                      </button>
                    </div>
                  </li>
                ))}
              </ul>
            )}
            <p className={styles.small}>{t("pdf-maximum-size-20-mb-per-document")}</p>
            <div className={styles.demo}>
              <span className={styles.small}><b>{t("demo-only")}</b> {t("not-part-of-the-product")}</span>
              <button className={styles.secondary} disabled={busy || documents.length + pending.length >= MAX_SOURCE_DOCUMENTS}
                onClick={() => {
                  const used = new Set([...documents.map((document) => document.file), ...pending.map((source) => source.file.name)]);
                  selectFiles(DEMO_FILES.filter((file) => !used.has(file)).slice(0, 3).map(createDemoSourceFile)); }}>
                {t("use-demo-documents")}
              </button>
            </div>
            {pending.length > 0 && (
              <button className={styles.link} disabled={busy} onClick={() => fileInput.current?.click()}>{t("add-another-pdf")}</button>
            )}
            {error && (<p className={styles.error} role="alert">{error}</p>)}
            <div className={styles.dialogActions}>
              <button className={styles.secondary} disabled={busy} onClick={() => {
                  setPending([]);
                  close(); }}>
                {t("cancel")}
              </button>
              <button className={styles.primary}
                disabled={ busy || !pending.length || !pending.every((source) => sourceDetailsComplete(source.details)) }
                onClick={addSources}>
                {busy ? t("adding-sources") : t("add-sources")}
              </button>
            </div>
          </div>
        </Dialog>
      )}
      {(modal?.kind === "details" || modal?.kind === "edit") && (
        <DetailsEditor key={modal.kind === "details" ? modal.pendingId : modal.document.documentId}
          file={modal.kind === "details" ? modal.file : undefined}
          fileName={modal.kind === "details" ? modal.file.name : modal.document.file}
          initial={modal.kind === "details" ? modal.details : modal.document.details} taxonomy={taxonomy} clima={clima}
          busy={busy} error={error} pending={modal.kind === "details"} onClose={close}
          onBack={() => (modal.kind === "details" ? show({ kind: "upload" }) : close())} onSave={saveDetails} />
      )}
      {modal?.kind === "remove" && (
        <Dialog title={t("remove-3", { value1: documentName(modal.document) })} onClose={close} className={styles.dialog}>
          <p>
            {t("its-removed-from-this-crva-and-the-essential")}
            {clima ? t("review-any-answers-that-relied-on-it-this") : ""}
          </p>
          {error && (<p className={styles.error} role="alert">{error}</p>)}
          <div className={styles.dialogActions}>
            <button className={styles.secondary} disabled={busy} onClick={close}>{t("cancel")}</button>
            <button className={styles.removeButton} disabled={busy} onClick={removeDocument}>
              {busy ? t("removing") : t("remove-document")}
            </button>
          </div>
        </Dialog>
      )}
      {modal?.kind === "request" && (
        <RequestEditor source={modal.source} crva={crva} busy={busy} error={error} onClose={close} onSave={requestSource} />
      )}
    </div>
  );
}
