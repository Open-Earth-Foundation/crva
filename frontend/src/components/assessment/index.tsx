"use client";

import { Button, Card } from "@open-earth-foundation/gds-react";
import { skipToken, useQuery } from "@tanstack/react-query";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { sourceDetailsComplete } from "@domain/sources";
import { loadAssessment, loadWorkspace } from "@/api/assessment-api";
import { isScreen } from "@domain/workflow";
import { AppFrame } from "../app-frame";
import { Sources } from "../sources";
import { Workspace } from "./workspace";
import { useTranslation } from "react-i18next";

type Props = { cityId: string; id: string; step: string; version?: number; impactKey?: string; demo?: boolean };

export function Assessment({ cityId, id, step, version, impactKey, demo = false }: Props) {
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
  const { taxonomy, city } = assessment.data ?? {};
  const workspace = useQuery({
    queryKey: ["crva", cityId, id, "workspace"],
    queryFn: crva && taxonomy && city && !startAtSources
      ? ({ signal }) => loadWorkspace(cityId, crva, taxonomy, city, signal)
      : skipToken,
    staleTime: Infinity, gcTime: 0, retry: 1,
  });
  const data = workspace.data?.data;
  const incomplete = draft && data && (
    !data.documents.length || data.documents.some(doc => !sourceDetailsComplete(doc.details)) ||
    (data.clima && data.coverage.validation !== "completed")
  );
  if (crva && taxonomy && city && (startAtSources || incomplete)) {
    return (
      <AppFrame home={home}>
        <Sources cityId={cityId} crva={crva} taxonomy={taxonomy} city={city} demo={demo}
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
  return (
    <Workspace key={crva.id} {...workspace.data} initial={initial} home={home} initialVersion={version}
      initialImpact={impactKey} demo={demo} />
  );
}

function Loading({ failed, retry, home }: { failed: boolean; retry: () => void; home: string }) {
  const { t } = useTranslation("assessment");
  return failed ? (
    <Card role="alert"><div className="stack">
      <h1>{t("we-couldnt-open-this-assessment")}</h1>
      <p>{t("check-that-the-crva-service-is-available-and")}</p>
      <div className="actions">
        <Button nativeButton={false} render={<a href={home} />} variant="secondary">{t("crva-hub")}</Button>
        <Button variant="primary" onClick={retry}>{t("try-again")}</Button>
      </div>
    </div></Card>
  ) : (<p role="status">{t("opening-your-assessment")}</p>);
}
