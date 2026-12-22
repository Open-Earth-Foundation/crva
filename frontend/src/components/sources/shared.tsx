"use client";

import { Badge, Table } from "@open-earth-foundation/gds-react";
import { useId, type ReactNode } from "react";
import { type SourceDocument } from "@domain/sources";

import styles from "./sources.module.css";
import { useTranslation } from "react-i18next";

export function Icon({ name }: { name: "file" | "upload" | "trash" }) {
  return (
    <svg className={styles.icon} width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7"
      strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      {name === "file" ? (
        <><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z" /><path d="M14 2v6h6M8 13h8M8 17h6" /></>
      ) : name === "trash" ? (<><path d="M3 6h18M9 6V3h6v3M5 6l1 15h12l1-15M10 10v7M14 10v7" /></>) : (<><path d="M12 3v12m-5-5 5 5 5-5M4 16v5h16v-5" /></>)}
    </svg>
  );
}

export function Tag({ status, children }: { status?: "ok" | "warn"; children: React.ReactNode }) {
  return (<Badge kind={status === "ok" ? "good" : status === "warn" ? "warning" : "neutral"}>{children}</Badge>);
}

export function documentName(document: SourceDocument): string {
  return document.details.title || document.file;
}
export function shortSource(name: string): string {
  return name.replace(/[:(].*/, "").trim();
}
export function FileSize({ file }: { file: File }) {
  const { t } = useTranslation("sources");
  return file.size < 1024 * 1024
    ? t("kb", { value1: Math.max(1, Math.round(file.size / 1024)) })
    : t("mb", { value1: (file.size / (1024 * 1024)).toFixed(1) });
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
