"use client";

import { skipToken, useQuery } from "@tanstack/react-query";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { sourceDetailsComplete } from "@domain/sources";
import { loadAssessment, loadWorkspace } from "@/api/assessment-api";
import { isScreen } from "@domain/workflow";
import { AppFrame } from "../app-frame";
import { Sources } from "../sources";
import { Workspace } from "./workspace";
import { i18n } from "@/i18n";

const t = i18n.getFixedT(null, "assessment");

type Props = { cityId: string; id: string; step: string; version?: number; impactKey?: string };

export function Assessment({ cityId, id, step, version, impactKey }: Props) {
  const router = useRouter();
  const home = `/cities/${encodeURIComponent(cityId)}/crva`;
  const assessment = useQuery({
    queryKey: ["crva", cityId, id],
    queryFn: ({ signal }) => loadAssessment(cityId, id, signal),
    refetchOnWindowFocus: false, retry: 1,
  });
  const [entered, setEntered] = useState(false);
  const crva = assessment.data?.crva;
  const draft = crva?.status === "draft";
  const target = isScreen(step) ? step : draft ? (crva.resumeStep ?? "sources") : "dash";
  const startAtSources = !entered && crva?.status !== "ready_to_report" &&
    (target === "sources" || (draft && !crva.resumeStep));
  const taxonomy = assessment.data?.taxonomy;
  const workspace = useQuery({
    queryKey: ["crva", cityId, id, "workspace"],
    queryFn: crva && taxonomy && !startAtSources
      ? ({ signal }) => loadWorkspace(cityId, crva, taxonomy, signal)
      : skipToken,
    staleTime: Infinity, gcTime: 0, retry: 1,
  });
  const data = workspace.data?.data;
  const incomplete = draft && data && (
    !data.documents.length || data.documents.some(doc => !sourceDetailsComplete(doc.details)) ||
    (data.clima && data.coverage.validation !== "completed")
  );
  if (crva && taxonomy && (startAtSources || incomplete)) {
    return (
      <AppFrame home={home}>
        <Sources cityId={cityId} crva={crva} taxonomy={taxonomy}
          onExit={() => router.push(home)}
          onContinue={() => {
            if (startAtSources) setEntered(true);
            else void workspace.refetch();
            window.scrollTo(0, 0);
          }} />
      </AppFrame>
    );
  }
  if (!crva || !workspace.data) {
    const pending = crva ? workspace : assessment;
    return <AppFrame home={home}><Loading failed={pending.isError} retry={pending.refetch} home={home} /></AppFrame>;
  }
  const initial = target === "sources" ? (crva.resumeStep ?? "a1") : target;
  return <Workspace key={crva.id} {...workspace.data} initial={initial} home={home} initialVersion={version} initialImpact={impactKey} />;
}

function Loading({ failed, retry, home }: { failed: boolean; retry: () => void; home: string }) {
  return failed ? (
    <div className="field-card" role="alert">
      <h1>{t("we-couldnt-open-this-assessment")}</h1>
      <p>{t("check-that-the-crva-service-is-available-and")}</p>
      <div className="actions">
        <a href={home} className="secondary">{t("crva-hub")}</a>
        <button className="primary" onClick={retry}>{t("try-again")}</button>
      </div>
    </div>
  ) : (<p role="status">{t("opening-your-assessment")}</p>);
}
