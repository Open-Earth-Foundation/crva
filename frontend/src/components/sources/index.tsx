"use client";

import { Alert, Button, Card, Table, IconButton } from "@open-earth-foundation/gds-react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useEffect, useMemo, useRef, useState, type DragEvent } from "react";

import { downloadFile } from "@/lib/download";
import { Dialog } from "@/components/dialog";
import type { Crva } from "@/api/client";
import { sourcesApi } from "@/api/sources-api";
import { createDemoSourceFile, demoFiles, providedSourceDownload } from "@/lib/crva/sources-demo";
import {
  calculateSourceCoverage, MAX_SOURCE_DOCUMENTS, sourceDetailsComplete, sourceFileIssue, sourceWarnings,
  type SourceCoverage, type SourceDetails, type SourceDocument,
} from "@domain/sources";
import { newRecordId } from "@domain/context-model";
import { assessmentMode, type City, type Taxonomy } from "@domain/workflow";

import styles from "./sources.module.css";

import { Icon, SourceTable, Tag, shortSource, FileSize, documentName } from "./shared";
import { SourceChecklist } from "./checklist";
import { DetailsEditor, RequestEditor } from "./editors";
import { useTranslation } from "react-i18next";

type PendingSource = { id: string; file: File; details: SourceDetails };
type Modal =
  | { kind: "upload" }
  | { kind: "details"; source: PendingSource }
  | { kind: "edit"; document: SourceDocument }
  | { kind: "remove"; document: SourceDocument }
  | { kind: "request"; source: SourceCoverage["rows"][number] };

export function Sources({ cityId, crva, taxonomy, city, demo = false, onExit, onContinue }: {
  cityId: string; crva: Crva; taxonomy: Taxonomy; city: City; demo?: boolean;
  onExit: () => void;
  onContinue: () => void;
}) {
  const { t } = useTranslation("sources");
  const errorText = (error: unknown) => error instanceof Error ? error.message : t("something-went-wrong-please-try-again");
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
  const [pollExpired, setPollExpired] = useState(false);
  const fileInput = useRef<HTMLInputElement>(null);
  const documentPollingStarted = useRef(0);
  const dirtyStorageKey = `crva:${cityId}:${crva.id}:sources-dirty`;
  // A stale response from an upstream service must not re-enable a changed draft.
  const [dirty, setDirty] = useState(() => {
    try { return sessionStorage.getItem(dirtyStorageKey) === "dirty"; } catch { return false; }
  });
  function markDirty(value: boolean) {
    setDirty(value);
    try {
      if (value) sessionStorage.setItem(dirtyStorageKey, "dirty");
      else sessionStorage.removeItem(dirtyStorageKey);
    } catch { /* Storage is optional. */ }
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
      if (result.validation === "completed" && queryClient.getQueryData<SourceCoverage>(coverageKey)?.validation === "running") {
        setNotice(t("source-coverage-checked-review-the-checklist-below"));
      }
      return result;
    },
    retry: false,
    refetchInterval: (query) => (!pollExpired && query.state.data?.validation === "running" ? 1100 : false),
  });
  const documents = documentsQuery.data ?? [];
  const coverage = calculateSourceCoverage(documents, coverageQuery.data, taxonomy.essentialSources, assessmentMode(crva));
  const running = coverageQuery.data?.validation === "running";
  const validationPending = clima && (dirty || coverageQuery.data?.validation !== "completed");
  const complete = documents.length > 0 && documents.every(doc => sourceDetailsComplete(doc.details));
  const ready = complete && !running && !validationPending && !documentsQuery.isError && !coverageQuery.isError;
  const startTip = !documents.length
    ? t("upload-at-least-one-document-to-continue")
    : running
      ? t("the-coverage-check-is-running-you-can")
      : !complete
        ? t("complete-each-documents-details-to-continue")
        : t("run-the-source-coverage-check-to-continue");

  useEffect(() => {
    if (!running || pollExpired) return;
    const timer = window.setTimeout(() => setPollExpired(true), 90000);
    return () => window.clearTimeout(timer);
  }, [running, pollExpired]);

  function show(next: Modal | null) {
    setError(null);
    setModal(next);
  }
  function close() {
    if (!busy) show(null);
  }

  function selectFiles(files: File[]) {
    const issues: string[] = [], valid: PendingSource[] = [];
    for (const file of files) {
      const issue = sourceFileIssue(file);
      if (issue) issues.push(issue);
      else valid.push({ id: newRecordId(file.name), file, details: { covers: [] } });
    }
    if (documents.length + pending.length + valid.length > MAX_SOURCE_DOCUMENTS) {
      setError(t("an-assessment-can-hold-at-most-documents-remove", { MAX_SOURCE_DOCUMENTS }));
      return;
    }
    setPending(previous => [...previous, ...valid]);
    setError(issues.length ? issues.join(" ") : null);
    if (valid.length) setModal({ kind: "upload" });
  }

  const dropHandlers = {
    onDragOver(event: DragEvent) { event.preventDefault(); setDragging(true); },
    onDragLeave(event: DragEvent) {
      if (!(event.relatedTarget instanceof Node && event.currentTarget.contains(event.relatedTarget))) setDragging(false);
    },
    onDrop(event: DragEvent) {
      event.preventDefault();
      event.stopPropagation();
      setDragging(false);
      if (!busy && !documentsQuery.isPending) selectFiles(Array.from(event.dataTransfer.files));
    },
  };

  function updateDocuments(update: (previous: SourceDocument[]) => SourceDocument[]) {
    queryClient.setQueryData<SourceDocument[]>(documentKey, (previous = []) => update(previous));
    markDirty(true);
    documentPollingStarted.current = Date.now();
    setPollExpired(false);
    queryClient.setQueryData<SourceCoverage>(coverageKey, (previous) => previous ? { ...previous, validation: "idle" } : previous);
  }

  async function saveChange(change: () => Promise<unknown>, notice: string | null) {
    setBusy(true);
    setError(null);
    try {
      await change();
      await queryClient.invalidateQueries({ queryKey: coverageKey });
      if (notice) {
        setModal(null);
        setNotice(notice);
      }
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
        updateDocuments(previous => [document, ...previous]);
        setPending((previous) => previous.filter((item) => item.id !== source.id));
      }
    }, t("sources-added-your-checklist-has-been-updated"));
  }

  async function saveDetails(details: SourceDetails) {
    if (modal?.kind === "details") {
      setPending((previous) => previous.map((item) => (item.id === modal.source.id ? { ...item, details } : item)));
      setModal({ kind: "upload" });
      return;
    }
    if (modal?.kind !== "edit") return;
    return saveChange(async () => {
      const updated = await api.update(modal.document.documentId, details);
      updateDocuments(previous => previous.map(doc => doc.documentId === updated.documentId ? updated : doc));
    }, t("source-details-saved"));
  }

  async function removeDocument() {
    if (modal?.kind !== "remove") return;
    return saveChange(async () => {
      await api.remove(modal.document.documentId);
      updateDocuments(previous => previous.filter(doc => doc.documentId !== modal.document.documentId));
    }, t("document-removed-your-checklist-has-been-updated"));
  }

  function validate() {
    setPollExpired(false);
    return saveChange(async () => {
      await api.validate();
      markDirty(false);
      queryClient.setQueryData<SourceCoverage>(coverageKey, (previous) => previous ? { ...previous, validation: "running" } : previous);
    }, null); // Validation shows its notice only after polling completes.
  }

  function download(number: number) {
    const source = providedSourceDownload(number);
    downloadFile(source.content, source.name, source.type);
    setNotice(t("demo-source-downloaded"));
  }

  const rows = new Map(coverage.rows.map(row => [row.n, row]));
  const checked = documents.map(document => ({
    document, warnings: sourceWarnings(document),
    declarations: document.details.covers.map(number => {
      const row = rows.get(number);
      const missing = row?.notFoundIn.includes(document.documentId);
      const matched = row?.matchedDocs.includes(document.documentId);
      return { number, name: shortSource(row?.name ?? t("source")), missing, matched };
    }),
  }));
  const validCount = checked.filter(item => !item.warnings.length).length;
  function coverageMessage() {
    if (!clima) return "";
    if (running) return t("coverage-check-running");
    if (validationPending) return t("to-validate", { documentsCount: documents.length });
    if (coverage.rows.some(row => row.status === "notFound")) return t("some-declarations-have-no-match-review-them");
    const unverified = checked.some(item => item.declarations.some(d => !d.matched && !d.missing));
    return unverified ? t("some-declarations-are-unverified-review-them-or-continue") : t("declared-sources-matched");
  }

  return (
    <div className={styles.page}>
      <nav className={styles.crumb} aria-label={t("breadcrumb")}>
        <span>
          <Button variant="tertiary" size="sm" onClick={onExit}>{t("crva-hub")}</Button>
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
          {demo && clima && (<Alert kind="warning" role="note" title={t("demo-coverage-uses-sample-results")} />)}
        </header>
        {notice && (<span className="sr-only" role="status">{notice}</span>)}
        {(documentsQuery.isError || coverageQuery.isError) && (
          <div className={styles.error} role="alert">
            <span>{t("couldnt-load-your-sources")} {errorText(documentsQuery.error || coverageQuery.error)}</span>
            <Button variant="secondary" onClick={() => { void documentsQuery.refetch(); void coverageQuery.refetch(); }}>
              {t("try-again")}
            </Button>
          </div>
        )}
        {error && !modal && (<div className={styles.error} role="alert">{error}</div>)}
        {pollExpired && (
          <div className={styles.error} role="alert">
            <span>{t("this-check-is-taking-longer-than-expected-your")}</span>
            <Button variant="secondary" onClick={() => { setPollExpired(false); void coverageQuery.refetch(); }}>
              {t("check-again")}
            </Button>
            <Button variant="secondary" disabled={busy} onClick={validate}>{t("restart-validation")}</Button>
          </div>
        )}
        <Card aria-labelledby="sources-documents-heading"><div className="stack">
          <div className="field-title">
            <h2 id="sources-documents-heading">{t("your-documents")}</h2>
            <div className={styles.actions}>
              {clima && documents.length > 0 && (
                <Button variant="secondary" onClick={validate} disabled={busy || (running && !pollExpired) || !validationPending}>
                  {running && !pollExpired ? (<><span className={styles.spinner} /> {t("validating")}</>) : (t("validate-source-coverage"))}
                </Button>
              )}
              <span className={styles.tip} tabIndex={ready ? undefined : 0} title={ready ? undefined : startTip}
                aria-label={ready ? undefined : startTip}>
                <Button variant="primary" onClick={onContinue} disabled={!ready || busy}
                  aria-describedby={ready ? undefined : "sources-start-tip"}>
                  {t("start-with-what-i-have")}
                </Button>
              </span>
              {!ready && (<span className="sr-only" id="sources-start-tip">{startTip}</span>)}
            </div>
          </div>
          <label className={`${styles.dropzone} ${dragging ? styles.dragging : ""}`} {...dropHandlers}>
            <input ref={fileInput} className="sr-only" type="file" multiple accept=".pdf,application/pdf"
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
                {coverageMessage()}
              </p>
              <SourceTable label={t("your-documents-table")} hint={t("swipe-or-scroll-sideways-for-coverage-and-document")}
                headers={[t("document-2"), t("source-details"), t("covers"), <span key="actions" className="sr-only">{t("actions")}</span>]}>
                {checked.map(({ document, warnings, declarations }) => (
                  <Table.Row key={document.documentId}>
                    <Table.Cell>
                      <div className={styles.documentTitle}>
                        <Icon name="file" />
                        <span>
                          {documentName(document)}
                          <span className={styles.fileName}>{document.file}</span>
                        </span>
                      </div>
                    </Table.Cell>
                    <Table.Cell>
                      {warnings.length ? (
                        warnings.map((warning) => (<Tag key={warning} status="warn">{warning}</Tag>))
                      ) : (<Tag status="ok">{t("valid-2")}</Tag>)}
                    </Table.Cell>
                    <Table.Cell>
                      <div className={styles.coverList}>
                        {running ? (<span className={styles.small}><span className={styles.spinner} /> {t("checking-sources")}</span>) : (
                          <>
                            {declarations.map(({ number, name, missing, matched }) => (
                              <div key={number}>
                                {number} · {name}{" "}
                                {clima && !validationPending && (matched && !missing
                                  ? <span className={styles.found} aria-label={t("matched-in-the-document")}>✓</span>
                                  : <Tag status="warn">{missing ? t("not-found-in-documents") : t("not-verified")}</Tag>)}
                              </div>
                            ))}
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
                    </Table.Cell>
                    <Table.Cell>
                      <div className={styles.documentActions}>
                        <Button variant="secondary" size="sm" disabled={busy || running}
                          aria-label={t("edit-details-for", { value1: documentName(document) })}
                          onClick={() => show({ kind: "edit", document })}>
                          {t("edit-details")}
                        </Button>
                        <Button variant="secondary" size="sm" disabled={busy || running}
                          aria-label={t("remove", { value1: documentName(document) })}
                          onClick={() => show({ kind: "remove", document })} iconStart={<Icon name="trash" />}>
                          {t("remove-2")}
                        </Button>
                      </div>
                    </Table.Cell>
                  </Table.Row>
                ))}
              </SourceTable>
            </>
          )}
          {demo && (
            <Button variant="tertiary" size="sm" className={styles.demoEntry} onClick={() => show({ kind: "upload" })}>
              {t("demo-only-try-sample-documents")}
            </Button>
          )}
        </div></Card>
        <SourceChecklist coverage={coverage} documents={documents} provided={city.providedSources} clima={clima}
          download={demo ? download : undefined}
          onRequest={(source) => show({ kind: "request", source })} />
        <nav className={styles.navigation} aria-label={t("step-navigation")}>
          <Button variant="secondary" onClick={onExit}>{t("back-2")}</Button>
        </nav>
      </main>
      {modal?.kind === "upload" && (
        <Dialog title={t("add-sources-and-edit-their-details")} onClose={close} className={styles.dialog}>
          <div className={`${styles.uploadArea} ${dragging ? styles.dragging : ""}`} role="group" aria-label={t("upload-files")} {...dropHandlers}>
            <p className={styles.small}>
              {t("add-each-documents-details-and-the-essential-sources")}
              {clima && ` ${t("then-run-the-coverage-check")}`}
            </p>
            {!pending.length ? (
              <Button variant="secondary" className={styles.dialogDrop} disabled={busy} onClick={() => fileInput.current?.click()} iconStart={<Icon name="upload" />}>
                {t("click-or-drag-to-upload-your-file")}
              </Button>
            ) : (
              <ul className={styles.pendingList}>
                {pending.map((source) => (
                  <li key={source.id}>
                    <span>
                      <Icon name="file" /> {source.file.name}{" "}
                      <span className={styles.small}>· <FileSize file={source.file} /></span>
                    </span>
                    <div className={styles.actions}>
                      <Tag status={sourceDetailsComplete(source.details) ? "ok" : "warn"}>
                        {sourceDetailsComplete(source.details) ? t("details-complete") : t("details-needed")}
                      </Tag>
                      <Button variant="secondary" size="sm" disabled={busy} aria-label={t("edit-details-for-2", { name: source.file.name })}
                        onClick={() => show({ kind: "details", source }) }
                      >
                        {t("edit-details")}
                      </Button>
                      <IconButton variant="tertiary" size="sm" disabled={busy} aria-label={t("discard", { name: source.file.name })}
                        onClick={() => setPending((previous) => previous.filter((item) => item.id !== source.id)) }>
                        <Icon name="trash" />
                      </IconButton>
                    </div>
                  </li>
                ))}
              </ul>
            )}
            <p className={styles.small}>{t("pdf-maximum-size-20-mb-per-document")}</p>
            {demo && (
              <div className={styles.demo}>
                <span className={styles.small}><b>{t("demo-only")}</b> {t("not-part-of-the-product")}</span>
                <Button variant="secondary" disabled={busy || documents.length + pending.length >= MAX_SOURCE_DOCUMENTS}
                  onClick={() => {
                    const used = new Set([...documents.map((document) => document.file), ...pending.map((source) => source.file.name)]);
                    const capacity = MAX_SOURCE_DOCUMENTS - documents.length - pending.length;
                    selectFiles(demoFiles.filter(file => !used.has(file)).slice(0, Math.min(3, capacity)).map(createDemoSourceFile));
                  }}>
                  {t("use-demo-documents")}
                </Button>
              </div>
            )}
            {pending.length > 0 && (
              <Button variant="tertiary" size="sm" disabled={busy} onClick={() => fileInput.current?.click()}>{t("add-another-pdf")}</Button>
            )}
            {error && (<p className={styles.error} role="alert">{error}</p>)}
            <div className="actions">
              <Button variant="secondary" disabled={busy} onClick={() => { setPending([]); close(); }}>
                {t("cancel")}
              </Button>
              <Button variant="primary"
                disabled={ busy || !pending.length || !pending.every((source) => sourceDetailsComplete(source.details)) }
                onClick={addSources}>
                {busy ? t("adding-sources") : t("add-sources")}
              </Button>
            </div>
          </div>
        </Dialog>
      )}
      {(modal?.kind === "details" || modal?.kind === "edit") && (
        <DetailsEditor source={modal.kind === "details" ? modal.source : modal.document}
          taxonomy={taxonomy} clima={clima} demo={demo} busy={busy} error={error} onClose={close}
          onBack={() => (modal.kind === "details" ? show({ kind: "upload" }) : close())} onSave={saveDetails} />
      )}
      {modal?.kind === "remove" && (
        <Dialog title={t("remove-3", { value1: documentName(modal.document) })} onClose={close} className={styles.dialog}>
          <p>
            {t("its-removed-from-this-crva-and-the-essential")}
            {clima ? t("review-any-answers-that-relied-on-it-this") : ""}
          </p>
          {error && (<p className={styles.error} role="alert">{error}</p>)}
          <div className="actions">
            <Button variant="secondary" disabled={busy} onClick={close}>{t("cancel")}</Button>
            <Button variant="destructive" disabled={busy} onClick={removeDocument}>
              {busy ? t("removing") : t("remove-document")}
            </Button>
          </div>
        </Dialog>
      )}
      {modal?.kind === "request" && (
        <RequestEditor source={modal.source} crva={crva} busy={busy} error={error} onClose={close}
          onSave={request => saveChange(() => api.request(request), t("request-saved-no-email-was"))} />
      )}
    </div>
  );
}
