import { useQuery } from "@tanstack/react-query";
import { useEffect, useMemo, useRef, useState } from "react";
import { crvaClient } from "@/api/client";
import { result } from "@/api/assessment-api";
import { currentSourceInventory, generateVersion } from "@/api/versions";
import { versionValues } from "@domain/version-data";
import { sourceVersionStatus } from "@domain/source-version";
import { progressFor } from "@domain/progress";
import {
  isScreen,
  isStep,
  type AssessmentData,
  type AssessmentForm,
  type Inputs,
  type Screen,
} from "@domain/workflow";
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
import { i18n } from "@/i18n";

const translate = i18n.getFixedT(null, "assessment");

type WorkspaceProps = {
  data: AssessmentData;
  saved: Inputs;
  home: string;
  initial: Screen;
  initialVersion?: number;
  initialImpact?: string;
};

type Location = { screen: Screen; version?: number; impactKey?: string };

function viewFor(requested: Screen, data: AssessmentData): Screen {
  if (!data.versions.length) return isStep(requested) || requested === "review" ? requested : "a1";
  if (
    data.crva.status === "ready_to_report" &&
    (isStep(requested) || requested === "review" || requested === "sources")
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

export function Workspace({ data, saved, home, initial, initialVersion, initialImpact }: WorkspaceProps) {
  const [crva, setCrva] = useState(data.crva);
  const [versions, setVersions] = useState(data.versions);
  const [location, setLocation] = useState<Location>({
    screen: viewFor(initial, data),
    version: initialVersion,
    impactKey: initialImpact,
  });
  const [error, setError] = useState("");
  const [pending, setPending] = useState(false);
  const [rail, setRail] = useState(false);
  const busy = useRef(false);
  const api = useMemo(() => crvaClient(data.cityId), [data.cityId]);
  const path = { crva_id: crva.id };
  const screen = viewFor(location.screen, { ...data, crva, versions });
  const impactKey =
    location.impactKey?.startsWith(screen + ".") &&
    /^c[12][12]\.(?:[\w-]+\.){2,3}impact$/.test(location.impactKey)
      ? location.impactKey
      : undefined;
  const editing = isStep(screen) || screen === "review";
  const version = versions.find((v) => v.version === location.version) ?? versions[0];
  const current = version === versions[0];
  const { inputs, methods, status, flush } = useAnswers(data, saved, isStep(screen) ? screen : undefined);
  const inventory = useQuery({
    queryKey: ["crva", data.cityId, crva.id, "current-source-inventory"],
    queryFn: ({ signal }) => currentSourceInventory(api, crva.id, data, signal),
    initialData: { documents: data.documents, coverage: data.coverage },
    enabled: versions.length > 0,
    staleTime: 0,
    retry: 1,
  });

  const snapshot = useQuery({
    queryKey: ["crva", data.cityId, crva.id, "version", version?.version],
    enabled: !editing && !!version,
    queryFn: ({ signal }) =>
      result(
        api.GET("/crva/{crva_id}/versions/{version}", {
          params: { path: { ...path, version: version.version } },
          signal,
        }),
      ),
    staleTime: Infinity,
    retry: 1,
  });

  useEffect(() => {
    window.history.replaceState(
      null,
      "",
      viewUrl({ screen, impactKey, version: editing ? undefined : version?.version }),
    );
    const restore = () => {
      const params = new URLSearchParams(window.location.search);
      const target = params.get("step") ?? "";
      if (target === "sources") {
        void flush().then((ok) => {
          if (ok) window.location.reload();
        });
        return;
      }
      if (editing) void flush();
      setLocation({
        screen: isScreen(target) ? target : initial,
        impactKey: params.get("impact") ?? undefined,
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

  const frozen = !editing && snapshot.data ? versionValues(snapshot.data, crva) : null;
  const sourceStatus = snapshot.data
    ? sourceVersionStatus(snapshot.data, inventory.data.documents)
    : "unverified";
  const values = frozen ?? inputs;
  const form: AssessmentForm = {
    ...data,
    ...values,
    ...methods,
    crva: frozen?.crva ?? crva,
    versions,
    step: isStep(screen) ? screen : (crva.resumeStep ?? "a1"),
    value: <T,>(key: string, fallback: T) => (values.answers[key]?.value ?? fallback) as T,
    go,
    impactKey,
  };
  const progress = progressFor(form);

  async function createVersion() {
    if (busy.current || crva.status === "ready_to_report") return;
    busy.current = true;
    setPending(true);
    setError("");
    try {
      if (!(await flush())) return;
      const currentSources = await inventory.refetch();
      if (currentSources.isError || !currentSources.data)
        throw new Error(translate("could-not-verify-source-documents"));
      const generated = await generateVersion(api, crva.id, currentSources.data);
      setVersions((previous) => [generated, ...previous]);
      setCrva((previous) => ({ ...previous, status: "generated" }));
      navigate("dash", generated.version);
    } catch {
      setError(translate("we-couldnt-generate-the-results-your-answers-are"));
    } finally {
      setPending(false);
      busy.current = false;
    }
  }

  async function ready() {
    if (
      busy.current ||
      !progress.ready ||
      !current ||
      crva.status !== "generated" ||
      sourceStatus !== "current"
    )
      return;
    busy.current = true;
    setPending(true);
    setError("");
    try {
      const currentSources = await inventory.refetch();
      if (currentSources.isError || !currentSources.data)
        throw new Error(translate("could-not-verify-source-documents"));
      if (!snapshot.data || sourceVersionStatus(snapshot.data, currentSources.data.documents) !== "current") {
        setError(translate("source-documents-have-changed-generate-a-new-version"));
        return;
      }
      const latest = await result(api.GET("/crva/{crva_id}/versions", { params: { path } }));
      if (latest[0]?.version !== version.version) {
        setError(translate("a-newer-version-is-available-refresh-to-review"));
        return;
      }
      const marked = await result(api.POST("/crva/{crva_id}/ready-to-report", { params: { path } }));
      setVersions((previous) =>
        previous.map((v) => (v.version === marked.version ? { ...v, readyAt: marked.readyAt } : v)),
      );
      setCrva((previous) => ({ ...previous, status: "ready_to_report" }));
      navigate("submitted", marked.version);
    } catch {
      void inventory.refetch();
      setError(
        translate("this-version-could-not-be-marked-ready-to"),
      );
    } finally {
      busy.current = false;
      setPending(false);
    }
  }

  const resultProps = {
    form,
    progress,
    version,
    current,
    sourceStatus,
    onGenerate: createVersion,
    generating: pending,
    selectVersion: (n: number) => navigate(screen, n),
  };
  const report = screen.startsWith("report");
  const guide = form.clima ? <ClimaChat form={form} screen={screen} progress={progress} /> : <Help />;
  return (
    <AppFrame home={home} onHome={leave}>
      <div className={styles.crumb}>
        <div>
          <button className="link" onClick={leave}>
            {translate("crva-hub")}
          </button>{" "}
          / {form.crva.title}
        </div>
        {editing ? (
          <button className="link" onClick={() => go("sources")}>
            <span role="status">
              {status === "saving" ? translate("saving") : status === "failed" ? translate("not-saved") : translate("autosaved")}
            </span>
            · {data.coverage.covered} {translate("of")} {data.coverage.total} {translate("essential-sources-covered")}
          </button>
        ) : (
          version && (
            <span>
              {translate("version")} {version.version} ·{" "}
              {new Date(version.createdAt).toLocaleDateString("en-GB", {
                day: "numeric",
                month: "short",
                year: "numeric",
              })}
            </span>
          )
        )}
      </div>
      {status === "failed" && (
        <div role="alert" className={styles.failure}>
          {translate("some-changes-havent-been-saved-your-edits-are")}
          <button className="secondary" onClick={() => flush()}>
            {translate("retry-saving")}
          </button>
        </div>
      )}
      {error && (
        <div className="notice" role="alert">
          {error}
        </div>
      )}
      {frozen && !frozen.hasInventory && (
        <p className="notice">
          {translate("this-version-was-generated-before-source-details-were")}
        </p>
      )}
      {editing && form.clima && data.documents.some((doc) => doc.latestRun?.status === "failed") && (
        <p className="notice">
          {translate("a-document-could-not-be-read-check-your")}
        </p>
      )}
      {editing && form.clima && !!form.suggestions.length && form.suggestions.every((s) => s.noEvidence) && (
        <p className="notice">
          {translate("no-supporting-evidence-was-found-enter-the-answers")}
        </p>
      )}
      {editing && versions.length > 0 && (
        <div className={styles.improve}>
          <div>
            <strong>{translate("improving-your-crva")}</strong>
            <p>{translate("changes-are-saved-to-the-draft-generate-a")}</p>
          </div>
          <div className="actions">
            <button className="secondary" onClick={() => go("dash")}>
              {translate("back-to-results")}
            </button>
            <button className="primary" disabled={pending} onClick={createVersion}>
              {translate("save-as-new-version")}
            </button>
          </div>
        </div>
      )}
      {isStep(screen) && (!form.clima || /^(c[12][12]|d1|e1)$/.test(screen)) && <Demo form={form} />}
      {!report && <Stepper key={screen} screen={screen} form={form} progress={progress} />}
      {editing ? (
        <div className={styles.work} data-clima={form.clima}>
          {form.clima && guide}
          <section className={styles.panel} key={impactKey ?? screen} aria-busy={pending}>
            {isStep(screen) && (
              <>
                {screen.startsWith("a") ? (
                  <CityContext form={form} />
                ) : /^[bc]/.test(screen) ? (
                  <ClimateSteps form={form} />
                ) : (
                  <PrioritySteps form={form} />
                )}
                <StepFooter form={form} progress={progress} />
              </>
            )}
            {screen === "review" && (
              <Review form={form} progress={progress} onGenerate={createVersion} pending={pending} />
            )}
          </section>
          {!form.clima && guide}
        </div>
      ) : snapshot.isError ? (
        <div className="notice" role="alert">
          {translate("couldnt-load-the-saved-version")}{" "}
          <button className="link" onClick={() => snapshot.refetch()}>
            {translate("retry")}
          </button>
        </div>
      ) : !snapshot.data ? (
        <p role="status">{translate("opening-the-saved-version")}</p>
      ) : screen === "dash" ? (
        <div className={styles.results} data-expanded={rail}>
          <div className={styles.rail}>
            <button className="secondary" aria-expanded={rail} onClick={() => setRail(!rail)}>
              {rail ? translate("hide") : ""}
              {form.clima ? translate("clima") : translate("help")}
            </button>
            {rail && guide}
          </div>
          <div className={styles.panel}>
            <Dashboard {...resultProps} />
          </div>
        </div>
      ) : (
        screen !== "sources" &&
        !isStep(screen) &&
        (report ? (
          <Report key={screen} {...resultProps} screen={screen} onReady={ready} pending={pending} />
        ) : (
          <div className={styles.work} data-clima={form.clima}>
            {form.clima && guide}
            <div className={styles.panel}>
              <Report key={screen} {...resultProps} screen={screen} onReady={ready} pending={pending} />
            </div>
            {!form.clima && guide}
          </div>
        ))
      )}
    </AppFrame>
  );
}
