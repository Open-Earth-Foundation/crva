"use client";

import { Alert, Badge, Button, Card, ProgressBar } from "@open-earth-foundation/gds-react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { useTranslation } from "react-i18next";

import { CrvaApiError, crvaClient, errorDetail, result, type Crva } from "@/api/client";
import { assessmentMode, partTitle, parts, required, stepName } from "@domain/workflow";
import { AppFrame } from "./app-frame";
import { Dialog } from "./dialog";
import { MethodDialog } from "./method-dialog";
import styles from "./crva-hub.module.css";

function hubPath(city: string) {
  return `/cities/${encodeURIComponent(city)}/crva`;
}

function assessmentPath(city: string, id: string) {
  return `${hubPath(city)}/${encodeURIComponent(id)}`;
}

export function CrvaHub({ cityId }: { cityId: string }) {
  const { t } = useTranslation();
  const client = useQueryClient();
  const api = crvaClient(cityId);
  const queryKey = ["crvas", cityId];
  const [dialog, setDialog] = useState<"method" | "city" | Crva | null>(null);
  const intro = t("intro", { returnObjects: true }) as { name: string; details: string }[];
  const crvas = useQuery({
    queryKey,
    queryFn: () => result(api.GET("/crva")),
  });
  const profile = useQuery({
    queryKey: ["crva", cityId, "city"],
    queryFn: () => result(api.GET("/crva/city")),
    staleTime: Infinity, retry: false,
  });
  // The service knows the city's name; the id is only a fallback while it loads or when it has none.
  const city = profile.data?.name || cityId.replaceAll(/[-_]/g, " ").replace(/^./, (c) => c.toUpperCase());
  const create = useMutation({
    mutationFn: (mode: Crva["mode"]) => result(api.POST("/crva", {
      body: { cityId, mode, aiConsent: mode === "clima", title: t("new-crva-title", { city, year: new Date().getFullYear() }) },
    })),
    onSuccess: (crva) => { window.location.assign(assessmentPath(cityId, crva.id)); },
  });
  const remove = useMutation({
    mutationFn: async (id: string) => {
      const { error, response } = await api.DELETE("/crva/{crva_id}", { params: { path: { crva_id: id } } });
      if (!response.ok) throw new CrvaApiError(response.status, errorDetail(error));
    },
    onSuccess: async () => { setDialog(null); await client.invalidateQueries({ queryKey }); },
  });

  function close() {
    if (remove.isPending || create.isPending) return;
    setDialog(null);
    create.reset();
    remove.reset();
  }

  return (
    <AppFrame home={hubPath(cityId)}>
      <div className={styles.hub}>
        <nav aria-label={t("breadcrumb")}>
          <Button variant="tertiary" size="sm" onClick={() => setDialog("city")}>
            ← {t("breadcrumb-city")}
          </Button>{" "}
          / {t("breadcrumb-crva")}
        </nav>
        <header className={styles.intro}><h1>{t("hub-title")}</h1><p>{t("hub-subtitle")}</p></header>
        <section className={styles.section}>
          <h2>{t("what-you-do")}</h2>
          <ol className={styles.overview}>
            {intro.map(({ name, details }, i) => (
              <li key={i}><Card><div className="stack">
                <div className={styles.stage}><span>{i + 1}</span><strong>{name}</strong></div>
                <p className="muted">{details}</p>
              </div></Card></li>
            ))}
          </ol>
        </section>
        <section className={styles.section}>
          <div className="field-title"><h2>{t("your-assessments")}</h2><p className="muted">{t("update-guidance")}</p></div>
          {crvas.isPending && <p role="status">{t("loading")}</p>}
          {crvas.isError && (
            <Alert kind="critical" title={t("load-error")}
              action={<Button variant="secondary" onClick={() => crvas.refetch()}>{t("try-again")}</Button>} />
          )}
          {crvas.data?.slice().reverse()
            .map((assessment) => (
              <CrvaCard key={assessment.id} cityId={cityId} crva={assessment} onRemove={() => setDialog(assessment)} />
            ))}
          <div className={styles.empty}>
            <Button variant="primary" onClick={() => setDialog("method")}><span aria-hidden>+</span> {t("start-new-crva")}</Button>
            {crvas.data?.length === 0 && <span className="muted">{t("hub-empty-title")}</span>}
          </div>
        </section>
      </div>
      {dialog === "method" && (
        <MethodDialog onClose={close} onStart={(mode) => create.mutate(mode)} pending={create.isPending} failed={create.isError} />
      )}
      {dialog === "city" && (
        <Dialog title={city} onClose={close}>
          <p>{t("dashboard-integration")}</p>
          <Button variant="primary" onClick={close}>{t("back-to-hub")}</Button>
        </Dialog>
      )}
      {dialog && typeof dialog === "object" && (
        <Dialog title={t("delete-title")} onClose={close}>
          <p>{t("delete-confirm", { title: dialog.title })}</p>
          {remove.isError && (
            <Alert kind="critical" title={t("delete-error")}>
              {remove.error instanceof CrvaApiError ? remove.error.detail : null}
            </Alert>
          )}
          <div className="actions">
            <Button variant="secondary" disabled={remove.isPending} onClick={close}>{t("cancel")}</Button>
            <Button variant="destructive" disabled={remove.isPending} onClick={() => remove.mutate(dialog.id)}>
              {t("delete-confirm-button")}
            </Button>
          </div>
        </Dialog>
      )}
    </AppFrame>
  );
}

function CrvaCard({ cityId, crva, onRemove }: { cityId: string; crva: Crva; onRemove: () => void }) {
  const { t } = useTranslation();
  const draft = crva.status === "draft";
  const progress = parts.map((part) => {
    const total = part.steps.filter(required).length;
    const done = Math.round(((crva.partProgress[part.id] ?? 0) / 100) * total);
    return { ...part, total, done };
  });
  const total = progress.reduce((n, p) => n + p.total, 0);
  const done = progress.reduce((n, p) => n + p.done, 0);
  const url = assessmentPath(cityId, crva.id);
  return (
    <article><Card><div className="stack">
      <div className="field-title">
        <div>
          <div className={styles.stage}>
            <strong>{crva.title}</strong>
            <Badge kind={draft ? undefined : "good"}>{t(`status-${crva.status}`)}</Badge>
          </div>
          <p className="muted">
            <span>{t(`mode-${assessmentMode(crva)}`)}</span> ·{" "}
            {draft ? t("resume-at", { step: crva.resumeStep ? stepName(crva.resumeStep) : t("intro.0.name") }) : t("generated-details")}
          </p>
        </div>
        <div className="actions">
          {draft && (<Button variant="secondary" onClick={onRemove}>{t("delete")}</Button>)}
          <Button variant="primary" nativeButton={false} render={<a href={url} />}>
            {draft ? t("continue") : t("open-results")} →
          </Button>
        </div>
      </div>
      <div className="field-title"><strong>{t("required-steps")}</strong><span>{t("done-count", { done, total })}</span></div>
      <ProgressBar aria-label={t("required-steps")} value={done} max={Math.max(total, 1)} />
      <div className={styles.counts}>
        {progress.map((p) => (
          <span className="muted" key={p.id}>{p.done === p.total ? "✓" : `${p.done}/${p.total}`} {p.id} · {partTitle(p.id)}</span>
        ))}
      </div>
      <details>
        <summary>{t("about-assessment")}</summary>
        <p>{t("assessment-dates", { created: crva.createdAt.slice(0, 10), next: Number(crva.createdAt.slice(0, 4)) + 5 })}</p>
        {crva.status !== "ready_to_report" && (<Button variant="tertiary" size="sm" nativeButton={false} render={<a href={url + "?step=sources"} />}>{t("manage-sources")} →</Button>)}
      </details>
    </div></Card></article>
  );
}
