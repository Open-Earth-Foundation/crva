import { useId, type ReactNode } from "react";

import styles from "./report.module.css";

export function ReportTable({
  label,
  wide = false,
  children,
}: {
  label: string;
  wide?: boolean;
  children: ReactNode;
}) {
  const hint = useId();
  return (
    <div className={styles.tableBlock}>
      <p id={hint} className={styles.scrollHint} data-export-exclude>
        ↔ Scroll horizontally to see every column. Use the arrow keys when the table is focused.
      </p>
      <div
        className={`${styles.table} ${wide ? styles.wideTable : ""}`}
        role="region"
        aria-label={label}
        aria-describedby={hint}
        tabIndex={0}
      >
        {children}
      </div>
    </div>
  );
}
