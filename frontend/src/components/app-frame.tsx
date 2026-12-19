"use client";

import { AppShell } from "@open-earth-foundation/gds-react";
import { useState, type ReactNode } from "react";
import { useTranslation } from "react-i18next";
import { Dialog } from "./dialog";
import styles from "./app-frame.module.css";
import { i18n } from "@/i18n";

const translate = i18n.getFixedT(null, "hub");

export function AppFrame({
  children,
  home = "/",
  onHome,
}: {
  children: ReactNode;
  home?: string;
  onHome?: () => void;
}) {
  const { t } = useTranslation();
  const [apps, setApps] = useState(false);
  return (
    <AppShell.Root className={styles.frame}>
      <AppShell.TopBar
        className={styles.bar}
        brand={
          <a
            className={styles.brand}
            href={home}
            onClick={
              onHome
                ? (e) => {
                    e.preventDefault();
                    onHome();
                  }
                : undefined
            }
            aria-label={translate("risk-assessment-part-of-digital-service-home")}
          >
            <svg width="30" height="30" viewBox="0 0 30 30" aria-hidden="true">
              <rect width="30" height="30" fill="currentColor" />
              <path
                d="M15 8.5 21 11v4.5q0 4-6 6.5-6-2.5-6-6.5V11Z"
                fill="none"
                stroke="white"
                strokeWidth="1.3"
                strokeLinejoin="round"
              />
            </svg>
            <span>
              {t("brand")}
              <small>{t("brand-byline")}</small>
            </span>
          </a>
        }
        actions={
          <>
            <span className={styles.avatar} title={translate("elena-vidal-riverton-demo")} aria-label={translate("elena-vidal")}>
              {translate("ev")}
            </span>
            <button
              type="button"
              className={styles.launcher}
              aria-label={translate("digital-service-apps")}
              onClick={() => setApps(true)}
            >
              <svg width="30" height="30" viewBox="0 0 30 30" aria-hidden="true">
                {Array.from({ length: 9 }, (_, i) => (
                  <rect
                    key={i}
                    x={(i % 3) * 11}
                    y={Math.floor(i / 3) * 11}
                    width="8"
                    height="8"
                    fill="currentColor"
                    rx="1"
                  />
                ))}
              </svg>
            </button>
          </>
        }
      />
      <AppShell.Main className={styles.main}>{children}</AppShell.Main>
      {apps && (
        <Dialog title={translate("digital-service-apps")} onClose={() => setApps(false)}>
          <a href={home}>{translate("risk-assessment")}</a>
          <p className="muted">{translate("other-services-will-be-available-from-your-city")}</p>
        </Dialog>
      )}
    </AppShell.Root>
  );
}
