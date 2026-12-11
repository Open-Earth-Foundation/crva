"use client";

import { AppShell } from "@open-earth-foundation/gds-react";
import type { ReactNode } from "react";
import { useTranslation } from "react-i18next";

/** The shell every CRVA page sits in: top bar and main area. */
export function AppFrame({ children }: { children: ReactNode }) {
  const { t } = useTranslation();
  return (
    <AppShell.Root>
      <AppShell.TopBar brand={t("brand")} />
      <AppShell.Main>{children}</AppShell.Main>
    </AppShell.Root>
  );
}
