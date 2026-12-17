"use client";

import { Dialog as GdsDialog } from "@open-earth-foundation/gds-react";
import type { ReactNode } from "react";
import styles from "./dialog.module.css";

export function Dialog({
  title,
  children,
  onClose,
  wide,
  className,
}: {
  title: ReactNode;
  children: ReactNode;
  onClose: () => void;
  wide?: boolean;
  className?: string;
}) {
  return (
    <GdsDialog.Root
      open
      onOpenChange={(open) => {
        if (!open) onClose();
      }}
    >
      <GdsDialog.Popup
        className={[styles.dialog, wide && styles.wide, className].filter(Boolean).join(" ")}
        title={title}
      >
        <div className="stack">{children}</div>
      </GdsDialog.Popup>
    </GdsDialog.Root>
  );
}
