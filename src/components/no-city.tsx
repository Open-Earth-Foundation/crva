"use client";

import { AppShell } from "@open-earth-foundation/gds-react";
import { useTranslation } from "react-i18next";

import { AppFrame } from "./app-frame";

export function NoCity() {
  const { t } = useTranslation();
  return (
    <AppFrame>
      <AppShell.Empty title={t("no-city-title")}>
        <p>{t("no-city-text")}</p>
      </AppShell.Empty>
    </AppFrame>
  );
}
