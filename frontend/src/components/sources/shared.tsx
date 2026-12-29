"use client";

import { Badge, Icon as GdsIcon, Table } from "@open-earth-foundation/gds-react";
import { useId, type ReactNode } from "react";
import { type SourceDocument } from "@domain/sources";

import styles from "./sources.module.css";

/** GDS has the file icon; upload and trash are the app's own until the set has them. */
export function Icon({ name }: { name: "file" | "upload" | "trash" }) {
  if (name === "file") return <GdsIcon name="file" className={styles.icon} />;
  return (
    <svg className={styles.icon} width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7"
      strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      {name === "trash" ? (<><path d="M3 6h18M9 6V3h6v3M5 6l1 15h12l1-15M10 10v7M14 10v7" /></>) : (<><path d="M12 3v12m-5-5 5 5 5-5M4 16v5h16v-5" /></>)}
    </svg>
  );
}

/** A status, so a GDS Badge: GDS's Tag is for categories and provisional labels. */
export function StatusBadge({ status, children }: { status?: "ok" | "warn"; children: React.ReactNode }) {
  return (<Badge kind={status === "ok" ? "good" : status === "warn" ? "warning" : "neutral"}>{children}</Badge>);
}

export function documentName(document: SourceDocument): string {
  return document.details.title || document.file;
}
export function shortSource(name: string): string {
  return name.replace(/[:(].*/, "").trim();
}

export function SourceTable({ label, hint, headers, children, className = "" }: {
  label: string; hint: string; headers: ReactNode[]; children: ReactNode; className?: string;
}) {
  const id = useId();
  return (
    <>
      <p className={styles.tableHint} id={id}>{hint}</p>
      <div className={styles.tableScroll} role="region" aria-label={label} aria-describedby={id} tabIndex={0}>
        <Table.Root className={`${styles.table} ${className}`}>
          <Table.Head><Table.Row>{headers.map((header, i) => <Table.HeaderCell key={i}>{header}</Table.HeaderCell>)}</Table.Row></Table.Head>
          <Table.Body>{children}</Table.Body>
        </Table.Root>
      </div>
    </>
  );
}
