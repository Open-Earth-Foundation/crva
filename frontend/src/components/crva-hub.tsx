"use client";

import { Alert, AppShell, Badge, Button, Card } from "@open-earth-foundation/gds-react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useTranslation } from "react-i18next";

import { crvaClient, type Crva } from "@/lib/crva/client";

import { AppFrame } from "./app-frame";
import styles from "./crva-hub.module.css";

const STATUS_KIND = { draft: "neutral", generated: "good", ready_to_report: "info" } as const;

/** The CRVA hub: the city's assessments, and a way to start a new one. */
export function CrvaHub({ cityId }: { cityId: string }) {
  const { t } = useTranslation();
  const queryClient = useQueryClient();
  const api = crvaClient(cityId);
  const queryKey = ["crvas", cityId];

  const crvas = useQuery({
    queryKey,
    queryFn: async () => {
      const { data, error } = await api.GET("/crva");
      if (error) throw error;
      return data;
    },
  });

  const create = useMutation({
    mutationFn: async () => {
      const { data, error } = await api.POST("/crva", {
        body: {
          cityId,
          title: t("new-crva-title", { year: new Date().getFullYear() }),
          mode: "manual",
          aiConsent: false,
        },
      });
      if (error) throw error;
      return data;
    },
    onSuccess: () => queryClient.invalidateQueries({ queryKey }),
  });

  return (
    <AppFrame>
      <AppShell.Breadcrumb items={[t("breadcrumb-city"), t("breadcrumb-crva")]} />
      <AppShell.PageHeader
        title={t("hub-title")}
        subtitle={t("hub-subtitle")}
        actions={
          <Button onClick={() => create.mutate()} disabled={create.isPending}>
            {t("start-new-crva")}
          </Button>
        }
      />
      {create.isError && <Alert kind="critical" title={t("create-error")} />}
      {crvas.isPending && <p>{t("loading")}</p>}
      {crvas.isError && (
        <Alert
          kind="critical"
          title={t("load-error")}
          action={
            <Button variant="secondary" size="sm" onClick={() => crvas.refetch()}>
              {t("try-again")}
            </Button>
          }
        />
      )}
      {crvas.data?.length === 0 && (
        <AppShell.Empty title={t("hub-empty-title")}>
          <p>{t("hub-empty-text")}</p>
        </AppShell.Empty>
      )}
      {!!crvas.data?.length && (
        <ul className={styles.list}>
          {crvas.data.map((crva) => (
            <li key={crva.id}>
              <CrvaCard crva={crva} />
            </li>
          ))}
        </ul>
      )}
    </AppFrame>
  );
}

function CrvaCard({ crva }: { crva: Crva }) {
  const { t } = useTranslation();
  return (
    <Card
      title={crva.title}
      actions={<Badge kind={STATUS_KIND[crva.status]}>{t(`status-${crva.status}`)}</Badge>}
    >
      <p>{t(`mode-${crva.mode}`)}</p>
    </Card>
  );
}
