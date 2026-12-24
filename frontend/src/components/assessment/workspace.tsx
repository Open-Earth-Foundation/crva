import { Alert, Button } from "@open-earth-foundation/gds-react";
import { useQuery } from "@tanstack/react-query";
import { useEffect, useMemo, useRef, useState } from "react";
import { CrvaApiError, crvaClient, result } from "@/api/client";
import { versionValues } from "@domain/version-data";
import { progressFor } from "@domain/progress";
import { isScreen, isStep, type AssessmentData, type AssessmentForm, type Inputs, type Screen } from "@domain/workflow";
import { AppFrame } from "../app-frame";
import { CityContext } from "../context";
import { ClimateSteps } from "../climate";
import { PrioritySteps } from "../priorities";
import { Dashboard } from "../results";
import { Report } from "../report";
import { ClimaChat } from "../clima/chat";
import { Help } from "./help";
import { Demo, StepFooter, Stepper } from "./navigation";
import { Review } from "./review";
import { useAnswers } from "./use-answers";
import styles from "./workspace.module.css";
import { useTranslation } from "react-i18next";

type WorkspaceProps = {
  data: AssessmentData; saved: Inputs; home: string; initial: Screen; initialVersion?: number;
  initialImpact?: string; demo?: boolean;
};

type Location = { screen: Screen; version?: number; impactKey?: string };

function viewFor(requested: Screen, data: AssessmentData): Screen {
  if (!data.versions.length) return isStep(requested) || requested === "review" ? requested : "a1";
  if (
    data.crva.status === "ready_to_report" && (isStep(requested) || requested === "review" || requested === "sources")
  )
    return "dash";
  if (requested === "submitted" && data.crva.status !== "ready_to_report") return "gcom";
  return requested;
}

function viewUrl({ screen, version, impactKey }: Location) {
  const params = new URLSearchParams({ step: screen });
  if (impactKey) params.set("impact", impactKey);
  if (version) params.set("version", String(version));
  return `?${params}`;
}

export function Workspace({ data, saved, home, initial, initialVersion, initialImpact, demo = false }: WorkspaceProps) {
  const { t } = useTranslation("assessment");
  const [crva, setCrva] = useState(data.crva);
  const [versions, setVersions] = useState(data.versions);
  const [location, setLocation] = useState<Location>({ screen: viewFor(initial, data), version: initialVersion, impactKey: initialImpact });
  const [error, setError] = useState("");
  // The service's own reason, e.g. which steps are missing. English until the API sends codes.
  const [reason, setReason] = useState<string | null>(null);
  const [pending, setPending] = useState(false);
  const [rail, setRail] = useState(false);
  const busy = useRef(false);
  const api = useMemo(() => crvaClient(data.cityId), [data.cityId]);
  const path = { crva_id: crva.id };
  const screen = viewFor(location.screen, { ...data, crva, versions });
  const impactKey =
    location.impactKey?.startsWith(screen + ".") && /^c[12][12]\.(?:[\w-]+\.){2,3}impact$/.test(location.impactKey)
      ? location.impactKey
      : undefined;
  const editing = isStep(screen) || screen === "review";
  const version = versions.find((v) => v.version === location.version) ?? versions[0];
  const current = version === versions[0];
  const { inputs, methods, status, flush } = useAnswers(data, saved, isStep(screen) ? screen : undefined);
  // Asked again each time the results open: an edit or a new document may have outdated them.
  const live = useQuery({
    queryKey: ["crva", data.cityId, crva.id, "live", versions[0]?.version], enabled: !editing && versions.length > 0,
    queryFn: ({ signal }) => result(api.GET("/crva/{crva_id}", { params: { path }, signal })),
    staleTime: 0, retry: 1,
  });

  const snapshot = useQuery({
    queryKey: ["crva", data.cityId, crva.id, "version", version?.version], enabled: !editing && !!version,
    queryFn: ({ signal }) =>
      result(api.GET("/crva/{crva_id}/versions/{version}", { params: { path: { ...path, version: version.version } }, signal })),
    staleTime: Infinity, retry: 1,
  });

  useEffect(() => {
    window.history.replaceState(null, "", viewUrl({ screen, impactKey, version: editing ? undefined : version?.version }));
    const restore = () => {
      const params = new URLSearchParams(window.location.search);
      const target = params.get("step") ?? "";
      if (target === "sources") {
        void flush().then((ok) => { if (ok) window.location.reload(); });
        return;
      }
      if (editing) void flush();
      setLocation({
        screen: isScreen(target) ? target : initial, impactKey: params.get("impact") ?? undefined,
        version: Number(params.get("version")) || undefined,
      });
      setError("");
    };
    window.addEventListener("popstate", restore);
    return () => window.removeEventListener("popstate", restore);
  }, [screen, version?.version, editing, initial, flush, impactKey]);

  function navigate(target: Screen, number?: number, impactKey?: string) {
    const next = { screen: target, version: number, impactKey };
    window.history.pushState(null, "", viewUrl(next));
    setLocation(next);
    setError("");
    setRail(false);
    window.scrollTo(0, 0);
  }

  async function go(target: Screen, impactKey?: string) {
    if (pending) return;
    if (editing && !(await flush())) return;
    if (target === "sources") {
      window.location.assign(viewUrl({ screen: "sources" }));
      return;
    }
    const next = viewFor(target, { ...data, crva, versions });
    navigate(next, isStep(next) || next === "review" ? undefined : version?.version, impactKey);
  }

  async function leave() {
    if (!pending && (!editing || (await flush()))) window.location.assign(home);
  }

  const frozen = !editing && snapshot.data ? versionValues(snapshot.data, crva.status, data.taxonomy) : null;
  // Until the service has answered, assume nothing changed; `null` means it could not tell.
  const changed = live.isError ? null : (live.data?.changedSinceVersion ?? []);
  const values = frozen ?? inputs;
  const form: AssessmentForm = {
    ...data, ...values, ...methods, crva: frozen?.crva ?? crva, versions,
    step: isStep(screen) ? screen : (crva.resumeStep ?? "a1"),
    value: <T,>(key: string, fallback: T) => (values.answers[key]?.value ?? fallback) as T,
    go, impactKey,
  };
  const progress = progressFor(form);

  async function updateVersion(action: "generate" | "ready") {
    if (busy.current || crva.status === "ready_to_report") return;
    if (action === "ready" && (!progress.ready || !current || crva.status !== "generated" || !changed || changed.length)) return;
    busy.current = true;
    setPending(true);
    setError("");
    try {
      if (action === "generate" && !(await flush())) return;
      if (action === "generate") {
        const generated = await result(api.POST("/crva/{crva_id}/generate", { params: { path } }));
        setVersions(previous => [generated, ...previous]);
        setCrva(previous => ({ ...previous, status: "generated" }));
        navigate("dash", generated.version);
        return;
      }
      const latest = await result(api.GET("/crva/{crva_id}/versions", { params: { path } }));
      if (latest[0]?.version !== version.version) {
        setError(t("a-newer-version-is-available-refresh-to-review"));
        return;
      }
      const marked = await result(api.POST("/crva/{crva_id}/ready-to-report", { params: { path } }));
      setVersions(previous => previous.map(v => v.version === marked.version ? { ...v, readyAt: marked.readyAt } : v));
      setCrva(previous => ({ ...previous, status: "ready_to_report" }));
      navigate("submitted", marked.version);
    } catch (failure) {
      if (action === "ready") void live.refetch();
      setReason(failure instanceof CrvaApiError ? failure.detail : null);
      setError(t(action === "ready" ? "this-version-could-not-be-marked-ready-to" : "we-couldnt-generate-the-results-your-answers-are"));
    } finally {
      busy.current = false;
      setPending(false);
    }
  }

  const createVersion = () => updateVersion("generate");
  const resultProps = {
    form, progress, version, current, changed, onGenerate: createVersion, generating: pending,
    selectVersion: (n: number) => navigate(screen, n),
  };
  const fullPageReport = screen.startsWith("report");
  const report = !editing && screen !== "sources" && screen !== "dash" ? (
    <Report key={screen} {...resultProps} screen={screen} onReady={() => updateVersion("ready")} pending={pending} />
  ) : null;
  const guide = form.clima ? <ClimaChat form={form} screen={screen} progress={progress} /> : <Help />;
  return (
    <AppFrame home={home} onHome={leave}>
      <div className={styles.crumb}>
        <div>
          <Button variant="tertiary" size="sm" onClick={leave}>{t("crva-hub")}</Button>{" "}
          / {form.crva.title}
        </div>
        {editing ? (
          <Button variant="tertiary" size="sm" onClick={() => go("sources")}>
            <span role="status">{status === "saving" ? t("saving") : status === "failed" ? t("not-saved") : t("autosaved")}</span>{" "}
            · {data.coverage.covered} {t("of")} {data.coverage.total} {t("essential-sources-covered")}
          </Button>
        ) : (
          version && (
            <span>
              {t("version")} {version.version} ·{" "}
              {new Date(version.createdAt).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" })}
            </span>
          )
        )}
      </div>
      {status === "failed" && (
        <div role="alert" className={styles.failure}>
          {t("some-changes-havent-been-saved-your-edits-are")}
          <Button variant="secondary" onClick={() => flush()}>{t("retry-saving")}</Button>
        </div>
      )}
      {error && (<Alert kind="critical" title={error}>{reason}</Alert>)}
      {editing && form.clima && data.documents.some((doc) => doc.latestRun?.status === "failed") && (
        <Alert kind="warning" role="note" title={t("a-document-could-not-be-read-check-your")} />
      )}
      {editing && form.clima && !!form.suggestions.length && form.suggestions.every((s) => s.noEvidence) && (
        <Alert kind="warning" role="note" title={t("no-supporting-evidence-was-found-enter-the-answers")} />
      )}
      {editing && versions.length > 0 && (
        <div className={styles.improve}>
          <div><strong>{t("improving-your-crva")}</strong><p>{t("changes-are-saved-to-the-draft-generate-a")}</p></div>
          <div className="actions">
            <Button variant="secondary" onClick={() => go("dash")}>{t("back-to-results")}</Button>
            <Button variant="primary" disabled={pending} onClick={createVersion}>{t("save-as-new-version")}</Button>
          </div>
        </div>
      )}
      {demo && isStep(screen) && (!form.clima || /^(c[12][12]|d1|e1)$/.test(screen)) && <Demo form={form} />}
      {!fullPageReport && <Stepper key={screen} screen={screen} form={form} progress={progress} />}
      {editing ? (
        <div className={styles.work} data-clima={form.clima}>
          {form.clima && guide}
          <section className={styles.panel} key={impactKey ?? screen} aria-busy={pending}>
            {isStep(screen) && (
              <>
                {screen.startsWith("a") ? (<CityContext form={form} />) : /^[bc]/.test(screen) ? (<ClimateSteps form={form} />) : (<PrioritySteps form={form} />)}
                <StepFooter form={form} progress={progress} />
              </>
            )}
            {screen === "review" && (<Review form={form} progress={progress} onGenerate={createVersion} pending={pending} />)}
          </section>
          {!form.clima && guide}
        </div>
      ) : snapshot.isError ? (
        <Alert kind="critical" title={t("couldnt-load-the-saved-version")}
          action={<Button variant="tertiary" size="sm" onClick={() => snapshot.refetch()}>{t("retry")}</Button>} />
      ) : !snapshot.data ? (<p role="status">{t("opening-the-saved-version")}</p>) : screen === "dash" ? (
        <div className={styles.results} data-expanded={rail}>
          <div className={styles.rail}>
            <Button variant="secondary" aria-expanded={rail} onClick={() => setRail(!rail)}>
              {rail ? t("hide") : ""}
              {form.clima ? t("clima") : t("help")}
            </Button>
            {rail && guide}
          </div>
          <div className={styles.panel}><Dashboard {...resultProps} /></div>
        </div>
      ) : fullPageReport ? (report) : (
        report && (
          <div className={styles.work} data-clima={form.clima}>
            {form.clima && guide}
            <div className={styles.panel}>{report}</div>
            {!form.clima && guide}
          </div>
        )
      )}
    </AppFrame>
  );
}
