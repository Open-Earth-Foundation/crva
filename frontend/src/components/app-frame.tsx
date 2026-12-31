"use client";

import { AppShell, Button } from "@open-earth-foundation/gds-react";
import { useState, type ReactNode } from "react";
import { useTranslation } from "react-i18next";
import { useAccount } from "./account";
import { Dialog } from "./dialog";
import styles from "./app-frame.module.css";

export function AppFrame({ children, home = "/", onHome }: { children: ReactNode; home?: string; onHome?: () => void; }) {
  const { t } = useTranslation();
  const [apps, setApps] = useState(false);
  const account = useAccount();
  return (
    <AppShell.Root className={styles.frame}>
      <AppShell.TopBar className={styles.bar} brand={
          <a className={styles.brand} href={home} onClick={ onHome ? (e) => { e.preventDefault(); onHome(); } : undefined }
            aria-label={t("risk-assessment-part-of-digital-service-home")}>
            <svg width="30" height="30" viewBox="0 0 30 30" aria-hidden="true">
              <rect width="30" height="30" fill="currentColor" />
              <path d="M15 8.5 21 11v4.5q0 4-6 6.5-6-2.5-6-6.5V11Z" fill="none" stroke="white" strokeWidth="1.3" strokeLinejoin="round" />
            </svg>
            <span>
              {t("brand")}
              <small>{t("brand-byline")}</small>
            </span>
          </a> } actions={
          <div className={styles.actions}>
          {account && (
            // A form, not fetch: sign-out ends with a redirect to the identity service.
            <form method="post" action="/auth/logout" className={styles.account}>
              <span className={styles.user} title={account.email ?? undefined}>{account.name ?? account.email}</span>
              <Button type="submit" variant="tertiary" size="sm">{t("sign-out")}</Button>
            </form>
          )}
          <button type="button" className={styles.launcher} aria-label={t("digital-service-apps")} onClick={() => setApps(true)}>
            <svg width="30" height="30" viewBox="0 0 30 30" aria-hidden="true">
              {Array.from({ length: 9 }, (_, i) => (
                <rect key={i} x={(i % 3) * 11} y={Math.floor(i / 3) * 11} width="8" height="8" fill="currentColor" rx="1" />
              ))}
            </svg>
          </button>
          </div> } />
      <AppShell.Main className={styles.main}>{children}</AppShell.Main>
      {apps && (
        <Dialog title={t("digital-service-apps")} onClose={() => setApps(false)}>
          <a href={home}>{t("risk-assessment")}</a>
          <p className="muted">{t("other-services-will-be-available-from-your-city")}</p>
        </Dialog>
      )}
    </AppShell.Root>
  );
}
