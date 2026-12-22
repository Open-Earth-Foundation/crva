import { Alert, Button } from "@open-earth-foundation/gds-react";
import { useQuery } from "@tanstack/react-query";
import { useEffect, useMemo, useState } from "react";
import { crvaClient, result } from "@/api/client";
import { versionValues } from "@domain/version-data";
import { progressFor } from "@domain/progress";
import { isScreen, isStep, type AssessmentData, type AssessmentForm, type Inputs, type Screen } from "@domain/workflow";
import { AppFrame } from "../app-frame";
import { CityContext } from "../context";
import { ClimateSteps } from "../climate";
import { PrioritySteps } from "../priorities";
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
  const { crva, versions } = data;
  const [location, setLocation] = useState<Location>({ screen: viewFor(initial, data), version: initialVersion, impactKey: initialImpact });
  const api = useMemo(() => crvaClient(data.cityId), [data.cityId]);
  const path = { crva_id: crva.id };
  const screen = viewFor(location.screen, data);
  const impactKey =
    location.impactKey?.startsWith(screen + ".") && /^c[12][12]\.(?:[\w-]+\.){2,3}impact$/.test(location.impactKey)
      ? location.impactKey
      : undefined;
  const editing = isStep(screen) || screen === "review";
  const version = versions.find((v) => v.version === location.version) ?? versions[0];
  const { inputs, methods, status, flush } = useAnswers(data, saved, isStep(screen) ? screen : undefined);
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
    };
    window.addEventListener("popstate", restore);
    return () => window.removeEventListener("popstate", restore);
  }, [screen, version?.version, editing, initial, flush, impactKey]);

  function navigate(target: Screen, number?: number, impactKey?: string) {
    const next = { screen: target, version: number, impactKey };
    window.history.pushState(null, "", viewUrl(next));
    setLocation(next);
    window.scrollTo(0, 0);
  }

  async function go(target: Screen, impactKey?: string) {
    if (editing && !(await flush())) return;
    if (target === "sources") {
      window.location.assign(viewUrl({ screen: "sources" }));
      return;
    }
    const next = viewFor(target, data);
    navigate(next, isStep(next) || next === "review" ? undefined : version?.version, impactKey);
  }

  async function leave() {
    if (!editing || (await flush())) window.location.assign(home);
  }

  const frozen = !editing && snapshot.data ? versionValues(snapshot.data, crva.status, data.taxonomy) : null;
  const values = frozen ?? inputs;
  const form: AssessmentForm = {
    ...data, ...values, ...methods, crva: frozen?.crva ?? crva, versions,
    step: isStep(screen) ? screen : (crva.resumeStep ?? "a1"),
    value: <T,>(key: string, fallback: T) => (values.answers[key]?.value ?? fallback) as T,
    go, impactKey,
  };
  const progress = progressFor(form);

  const report = screen.startsWith("report");
  const guide = form.clima ? <ClimaChat form={form} screen={screen} progress={progress} /> : <Help />;
  return (
    <AppFrame home={home} onHome={leave}>
      <div className={styles.crumb}>
        <div>
          <Button variant="ghost" size="sm" onClick={leave}>{t("crva-hub")}</Button>{" "}
          / {form.crva.title}
        </div>
        {editing ? (
          <Button variant="ghost" size="sm" onClick={() => go("sources")}>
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
      {editing && form.clima && data.documents.some((doc) => doc.latestRun?.status === "failed") && (
        <Alert kind="warning" role="note" title={t("a-document-could-not-be-read-check-your")} />
      )}
      {editing && form.clima && !!form.suggestions.length && form.suggestions.every((s) => s.noEvidence) && (
        <Alert kind="warning" role="note" title={t("no-supporting-evidence-was-found-enter-the-answers")} />
      )}
      {demo && isStep(screen) && (!form.clima || /^(c[12][12]|d1|e1)$/.test(screen)) && <Demo form={form} />}
      {!report && <Stepper key={screen} screen={screen} form={form} progress={progress} />}
      {editing ? (
        <div className={styles.work} data-clima={form.clima}>
          {form.clima && guide}
          <section className={styles.panel} key={impactKey ?? screen}>
            {isStep(screen) && (
              <>
                {screen.startsWith("a") ? (<CityContext form={form} />) : /^[bc]/.test(screen) ? (<ClimateSteps form={form} />) : (<PrioritySteps form={form} />)}
                <StepFooter form={form} progress={progress} />
              </>
            )}
            {screen === "review" && (<Review form={form} progress={progress} />)}
          </section>
          {!form.clima && guide}
        </div>
      ) : snapshot.isError ? (
        <Alert kind="critical" title={t("couldnt-load-the-saved-version")}
          action={<Button variant="ghost" size="sm" onClick={() => snapshot.refetch()}>{t("retry")}</Button>} />
      ) : !snapshot.data ? (<p role="status">{t("opening-the-saved-version")}</p>) : (<Alert kind="info" role="note" title={t("upcoming-step")} />)}
    </AppFrame>
  );
}
