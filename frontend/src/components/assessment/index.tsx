"use client";

import { useQuery } from "@tanstack/react-query";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { sourceDetailsComplete } from "@domain/sources";
import { loadAssessment, loadWorkspace } from "@/api/assessment-api";
import type { Crva } from "@/api/client";
import { isScreen, type Screen, type Taxonomy } from "@domain/workflow";
import { AppFrame } from "../app-frame";
import { Sources } from "../sources";
import { Workspace } from "./workspace";
import { i18n } from "@/i18n";

const translate = i18n.getFixedT(null, "assessment");

type Props = { cityId: string; id: string; step: string; version?: number; impactKey?: string };

export function Assessment({ cityId, id, step, version, impactKey }: Props) {
  const router = useRouter();
  const home = `/cities/${encodeURIComponent(cityId)}/crva`;
  const assessment = useQuery({
    queryKey: ["crva", cityId, id],
    queryFn: ({ signal }) => loadAssessment(cityId, id, signal),
    refetchOnWindowFocus: false,
    retry: 1,
  });
  const [entered, setEntered] = useState(false);
  if (!assessment.data)
    return (
      <AppFrame home={home}>
        <Loading failed={assessment.isError} retry={assessment.refetch} home={home} />
      </AppFrame>
    );

  const { crva, taxonomy } = assessment.data;
  const canEdit = crva.status !== "ready_to_report";
  const defaultScreen = crva.status === "draft" ? (crva.resumeStep ?? "sources") : "dash";
  const target = isScreen(step) ? step : defaultScreen;
  const sources =
    canEdit && !entered && (target === "sources" || (crva.status === "draft" && !crva.resumeStep));
  if (sources)
    return (
      <AppFrame home={home}>
        <Sources
          cityId={cityId}
          crva={crva}
          taxonomy={taxonomy}
          onExit={() => router.push(home)}
          onContinue={() => {
            setEntered(true);
            window.scrollTo(0, 0);
          }}
        />
      </AppFrame>
    );
  return (
    <LoadWorkspace
      home={home}
      cityId={cityId}
      crva={crva}
      taxonomy={taxonomy}
      initial={target === "sources" ? (crva.resumeStep ?? "a1") : target}
      version={version}
      impactKey={impactKey}
    />
  );
}

function LoadWorkspace({
  cityId,
  crva,
  taxonomy,
  home,
  initial,
  version,
  impactKey,
}: {
  cityId: string;
  crva: Crva;
  taxonomy: Taxonomy;
  home: string;
  initial: Screen;
  version?: number;
  impactKey?: string;
}) {
  const workspace = useQuery({
    queryKey: ["crva", cityId, crva.id, "workspace"],
    queryFn: ({ signal }) => loadWorkspace(cityId, crva, taxonomy, signal),
    staleTime: Infinity,
    retry: 1,
  });
  if (!workspace.data)
    return (
      <AppFrame home={home}>
        <Loading failed={workspace.isError} retry={workspace.refetch} home={home} />
      </AppFrame>
    );
  const { data } = workspace.data;
  if (
    crva.status === "draft" &&
    (!data.documents.length ||
      data.documents.some((doc) => !sourceDetailsComplete(doc.details)) ||
      (data.clima && data.coverage.validation !== "completed"))
  ) {
    return (
      <AppFrame home={home}>
        <Sources
          cityId={cityId}
          crva={crva}
          taxonomy={taxonomy}
          onExit={() => window.location.assign(home)}
          onContinue={() => {
            void workspace.refetch();
            window.scrollTo(0, 0);
          }}
        />
      </AppFrame>
    );
  }
  return (
    <Workspace
      key={crva.id}
      {...workspace.data}
      initial={initial}
      home={home}
      initialVersion={version}
      initialImpact={impactKey}
    />
  );
}

function Loading({ failed, retry, home }: { failed: boolean; retry: () => void; home: string }) {
  return failed ? (
    <div className="field-card" role="alert">
      <h1>{translate("we-couldnt-open-this-assessment")}</h1>
      <p>{translate("check-that-the-crva-service-is-available-and")}</p>
      <div className="actions">
        <a href={home} className="secondary">
          {translate("crva-hub")}
        </a>
        <button className="primary" onClick={retry}>
          {translate("try-again")}
        </button>
      </div>
    </div>
  ) : (
    <p role="status">{translate("opening-your-assessment")}</p>
  );
}
