import { useId, type ReactNode } from "react";

import styles from "./report.module.css";
import { i18n } from "@/i18n";

const t = i18n.getFixedT(null, "report");

export function ReportTable({ label, wide = false, children }: { label: string; wide?: boolean; children: ReactNode; }) {
  const hint = useId();
  return (
    <div className={styles.tableBlock}>
      <p id={hint} className={styles.scrollHint} data-export-exclude>{t("scroll-horizontally-to-see-every-column-use-the")}</p>
      <div className={`${styles.table} ${wide ? styles.wideTable : ""}`} role="region" aria-label={label} aria-describedby={hint}
        tabIndex={0}>
        {children}
      </div>
    </div>
  );
}
