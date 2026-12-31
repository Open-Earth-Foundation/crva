"use client";

import { AppShell, Button } from "@open-earth-foundation/gds-react";
import { useTranslation } from "react-i18next";

import { AppFrame } from "./app-frame";

/** After sign-out, and when a sign-in fails. Signing in again shows the identity sign-in page. */
export function SignedOut({ failed }: { failed: boolean }) {
  const { t } = useTranslation();
  return (
    <AppFrame>
      <AppShell.Empty title={t(failed ? "sign-in-failed-title" : "signed-out-title")}>
        <p>{t(failed ? "sign-in-failed-text" : "signed-out-text")}</p>
        <Button variant="primary" nativeButton={false} render={<a href="/auth/login?prompt=login" />}>{t("sign-in")}</Button>
      </AppShell.Empty>
    </AppFrame>
  );
}
