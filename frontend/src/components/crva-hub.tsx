"use client";

import { Alert } from "@open-earth-foundation/gds-react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { useTranslation } from "react-i18next";

import { crvaClient, type Crva } from "@/api/client";
import { progressKey } from "@domain/answers";
import { result } from "@/api/assessment-api";
import { assessmentMode, parts, required, stepNames } from "@domain/workflow";
import { AppFrame } from "./app-frame";
import { Dialog } from "./dialog";
import { MethodDialog } from "./method-dialog";
import styles from "./crva-hub.module.css";
import { i18n } from "@/i18n";

const translate = i18n.getFixedT(null, "hub");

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
  const city = cityId.replaceAll(/[-_]/g, " ").replace(/^./, (c) => c.toUpperCase());
  const crvas = useQuery({
    queryKey,
    queryFn: async () => {
      const { data, error } = await api.GET("/crva");
      if (error) throw error;
      return data;
    },
  });
  const create = useMutation({
    mutationFn: async (mode: Crva["mode"]) => {
      const { data, error } = await api.POST("/crva", {
        body: {
          cityId,
          mode,
          aiConsent: mode === "clima",
          title: t("new-crva-title", { city, year: new Date().getFullYear() }),
        },
      });
      if (error) throw error;
      return data;
    },
    onSuccess: (crva) => {
      window.location.assign(assessmentPath(cityId, crva.id));
    },
  });
  const remove = useMutation({
    mutationFn: async (id: string) => {
      const { error } = await api.DELETE("/crva/{crva_id}", { params: { path: { crva_id: id } } });
      if (error) throw error;
    },
    onSuccess: async () => {
      setDialog(null);
      await client.invalidateQueries({ queryKey });
    },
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
        <nav aria-label={translate("breadcrumb")}>
          <button className="link" onClick={() => setDialog("city")}>
            ← {t("breadcrumb-city")}
          </button>{" "}
          / {t("breadcrumb-crva")}
        </nav>
        <header className={styles.intro}>
          <h1>{t("hub-title")}</h1>
          <p>{t("hub-subtitle")}</p>
        </header>
        <section className={styles.section}>
          <h2>{t("what-you-do")}</h2>
          <ol className={styles.overview}>
            {[0, 1, 2, 3, 4].map((i) => (
              <li className="field-card" key={i}>
                <div className={styles.stage}>
                  <span>{i + 1}</span>
                  <strong>{t(`intro.${i}.name`)}</strong>
                </div>
                <p className="muted">{t(`intro.${i}.details`)}</p>
              </li>
            ))}
          </ol>
        </section>
        <section className={styles.section}>
          <div className="field-title">
            <h2>{t("your-assessments")}</h2>
            <p className="muted">{t("update-guidance")}</p>
          </div>
          {crvas.isPending && <p role="status">{t("loading")}</p>}
          {crvas.isError && (
            <Alert
              kind="critical"
              title={t("load-error")}
              action={
                <button className="secondary" onClick={() => crvas.refetch()}>
                  {t("try-again")}
                </button>
              }
            />
          )}
          {crvas.data
            ?.slice()
            .reverse()
            .map((assessment) => (
              <CrvaCard
                key={assessment.id}
                cityId={cityId}
                crva={assessment}
                onRemove={() => setDialog(assessment)}
              />
            ))}
          <div className={styles.empty}>
            <button className="primary" onClick={() => setDialog("method")}>
              <span aria-hidden>+</span> {t("start-new-crva")}
            </button>
            {crvas.data?.length === 0 && <span className="muted">{t("hub-empty-title")}</span>}
          </div>
        </section>
      </div>
      {dialog === "method" && (
        <MethodDialog
          onClose={close}
          onStart={(mode) => create.mutate(mode)}
          pending={create.isPending}
          failed={create.isError}
        />
      )}
      {dialog === "city" && (
        <Dialog title={city} onClose={close}>
          <p>{t("dashboard-integration")}</p>
          <button className="primary" onClick={close}>
            {t("back-to-hub")}
          </button>
        </Dialog>
      )}
      {dialog && typeof dialog === "object" && (
        <Dialog title={t("delete-title")} onClose={close}>
          <p>{t("delete-confirm", { title: dialog.title })}</p>
          {remove.isError && (
            <p role="alert" className="notice">
              {t("delete-error")}
            </p>
          )}
          <div className="actions">
            <button className="secondary" disabled={remove.isPending} onClick={close}>
              {t("cancel")}
            </button>
            <button
              className={`primary ${styles.danger}`}
              disabled={remove.isPending}
              onClick={() => remove.mutate(dialog.id)}
            >
              {t("delete-confirm-button")}
            </button>
          </div>
        </Dialog>
      )}
    </AppFrame>
  );
}

function CrvaCard({ cityId, crva, onRemove }: { cityId: string; crva: Crva; onRemove: () => void }) {
  const { t } = useTranslation();
  const draft = crva.status === "draft";
  const savedProgress = useQuery({
    queryKey: ["crva", cityId, crva.id, "part-progress"],
    enabled: !!crva.resumeStep && Object.values(crva.partProgress).every((value) => !value),
    queryFn: async ({ signal }) => {
      const answers = await result(
        crvaClient(cityId).GET("/crva/{crva_id}/answers", {
          params: { path: { crva_id: crva.id }, query: { step: "a1" } },
          signal,
        }),
      );
      const summary = answers[progressKey]?.value;
      if (!summary || typeof summary !== "object") return null;
      return Object.fromEntries(
        Object.entries(summary).filter(([, n]) => typeof n === "number" && n >= 0 && n <= 100),
      ) as Crva["partProgress"];
    },
    retry: 1,
    staleTime: 30_000,
  });
  const progress = parts.map((part) => {
    const total = part.steps.filter(required).length;
    const done = Math.round((((savedProgress.data ?? crva.partProgress)[part.id] ?? 0) / 100) * total);
    return { ...part, total, done };
  });
  const total = progress.reduce((n, p) => n + p.total, 0);
  const done = progress.reduce((n, p) => n + p.done, 0);
  const url = assessmentPath(cityId, crva.id);
  return (
    <article className="field-card">
      <div className="field-title">
        <div>
          <div className={styles.stage}>
            <strong>{crva.title}</strong>
            <span className="tag" data-tone={draft ? undefined : "good"}>
              {t(`status-${crva.status}`)}
            </span>
          </div>
          <p className="muted">
            <span>{t(`mode-${assessmentMode(crva)}`)}</span> ·{" "}
            {draft
              ? t("resume-at", { step: crva.resumeStep ? stepNames[crva.resumeStep] : t("intro.0.name") })
              : t("generated-details")}
          </p>
        </div>
        <div className="actions">
          {draft && (
            <button className="secondary" onClick={onRemove}>
              {t("delete")}
            </button>
          )}
          <a className="primary" href={url}>
            {draft ? t("continue") : t("open-results")} →
          </a>
        </div>
      </div>
      <div className="field-title">
        <strong>{t("required-steps")}</strong>
        <span>{t("done-count", { done, total })}</span>
      </div>
      <progress aria-label={t("required-steps")} value={done} max={total} />
      <div className={styles.counts}>
        {progress.map((p) => (
          <span className="muted" key={p.id}>
            {p.done === p.total ? "✓" : `${p.done}/${p.total}`} {p.id} · {p.title}
          </span>
        ))}
      </div>
      <details>
        <summary>{t("about-assessment")}</summary>
        <p>
          {t("assessment-dates", {
            created: crva.createdAt.slice(0, 10),
            next: Number(crva.createdAt.slice(0, 4)) + 5,
          })}
        </p>
        {crva.status !== "ready_to_report" && (
          <a className="link" href={url + "?step=sources"}>
            {t("manage-sources")} →
          </a>
        )}
      </details>
    </article>
  );
}
