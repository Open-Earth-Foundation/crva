"use client";

import { useState } from "react";

import { Dialog } from "@/components/dialog";
import type { Crva } from "@/api/client";
import { demoSourceDetails } from "@/lib/crva/sources-demo";
import { SOURCE_GROUPS, sourceDetailsComplete, sourceGroupTitle, type SourceCoverage, type SourceDetails, type SourceRequest } from "@domain/sources";
import { type Taxonomy } from "@domain/workflow";

import styles from "./sources.module.css";

import { Icon, shortSource, FileSize } from "./shared";
import { useTranslation } from "react-i18next";

export function DetailsEditor({ source, taxonomy, clima, demo, busy, error, onClose, onBack, onSave }: {
  source: { file: File | string; details: SourceDetails }; taxonomy: Taxonomy; clima: boolean; demo: boolean;
  busy: boolean; error: string | null; onClose: () => void; onBack: () => void;
  onSave: (details: SourceDetails) => void;
}) {
  const { t } = useTranslation("sources");
  const [details, setDetails] = useState(source.details);
  const { file } = source;
  const fileName = typeof file === "string" ? file : file.name;
  const year = new Date().getFullYear();
  const area = taxonomy.areas.find((area) => area.id === details.area);
  const licence = taxonomy.licences.find((licence) => licence.id === details.licence);
  function field<K extends keyof SourceDetails>(key: K, value: SourceDetails[K]) {
    setDetails((previous) => ({ ...previous, [key]: value }));
  }
  const textInput = (key: "title" | "publisher") => (
    <label className={styles.field}>
      {t(key)}
      <input required value={details[key] ?? ""} disabled={busy} onChange={event => field(key, event.target.value)} />
    </label>
  );
  function select(key: "area" | "language" | "licence", label: string, options: { id: string; label: string }[]) {
    return (
      <label className={styles.field}>
        {label}
        <select required disabled={busy} value={details[key] ?? ""} onChange={event => field(key, event.target.value)}>
          <option value="">{t("choose")}</option>
          {options.map(item => <option key={item.id} value={item.id}>{item.label}</option>)}
        </select>
      </label>
    );
  }
  return (
    <Dialog title={t("edit-the-sources-details")} onClose={onClose} wide className={styles.dialog}>
      {demo && (
        <div className={styles.demo}>
          <span className={styles.small}><b>{t("demo-only")}</b> {t("not-part-of-the-product")}</span>
          <button className="secondary" disabled={busy}
            onClick={() => setDetails((previous) => demoSourceDetails(fileName, previous, taxonomy))}>
            {t("autofill-the-details")}
          </button>
        </div>
      )}
      <p className={styles.small}>
        {t("fill-in-every-detail-and-say-which-essential")}{" "}
        {clima ? t("clima-looks-for-the-sources-you-tick") : t("they-fill-in-your-checklist")}
      </p>
      <div className={styles.fileBox}>
        <Icon name="file" /> {fileName}
        {typeof file !== "string" && <span className={styles.small}> · <FileSize file={file} /></span>}
      </div>
      <form className={styles.form}
        onSubmit={(event) => { event.preventDefault(); if (!busy && sourceDetailsComplete(details)) onSave(details); }}>
        {textInput("title")}
        <div className="form-grid">
          {textInput("publisher")}
          <div>
            <label className={styles.field}>
              {t("year-of-the-data")}
              <input required inputMode="numeric" type="number" min="1000" max={year} value={details.year ?? ""} disabled={busy}
                onChange={(event) => field("year", event.target.value ? Number(event.target.value) : null)}
                aria-describedby="source-year-hint" />
            </label>
            <p className={`${styles.hint} ${!details.year || details.year < year - 10 || details.year > year ? styles.warningText : ""}`}
              id="source-year-hint">
              {!details.year
                ? t("enter-the-year-of-the-data")
                : details.year > year
                  ? t("the-year-cannot-be-in-the-future")
                  : details.year < year - 10
                    ? t("older-than-10-years-the-guideline-asks-for", { value1: year - 10 })
                    : t("within-the-last-10-years")}
            </p>
          </div>
        </div>
        <div className="form-grid">
          <div>
            {select("area", t("area-the-data-covers"), taxonomy.areas)}
            <p className={`${styles.hint} ${area?.scope === "wider" ? styles.warningText : ""}`}>
              {area?.scope === "wider"
                ? t("limited-use-it-covers-more-than-the-city")
                : t("city-metro-area-province-country-another-city")}
            </p>
          </div>
          {select("language", t("language"), taxonomy.languages)}
        </div>
        <div>
          {select("licence", t("licence-can-this-be-shared"), taxonomy.licences)}
          {licence?.shareable === false && (
            <p className={`${styles.hint} ${styles.warningText}`}>{t("you-can-use-it-in-this-assessment-but")}</p>
          )}
        </div>
        <fieldset className={styles.covers} disabled={busy}>
          <legend>{t("what-this-document-covers")}</legend>
          <p className={styles.small}>{t("tick-every-essential-source-it-has-information-on")}</p>
          <div className={styles.coverGrid}>
            {SOURCE_GROUPS.map((group) => (
              <div key={group.id}>
                <b>{sourceGroupTitle(group.id)}</b>
                {group.numbers.map((number) => {
                  const source = taxonomy.essentialSources.find((source) => source.n === number);
                  if (!source) return null;
                  const covers = details.covers;
                  return (
                    <label className={styles.checkbox} key={number}>
                      <input type="checkbox" checked={covers.includes(number)} onChange={event => field("covers",
                        event.target.checked ? [...covers, number].sort((a, b) => a - b) : covers.filter(n => n !== number)
                      )} />
                      {shortSource(source.name)}
                    </label>
                  );
                })}
              </div>
            ))}
          </div>
        </fieldset>
        {error && (<p className={styles.error} role="alert">{error}</p>)}
        <div className="actions">
          <button type="button" className="secondary" disabled={busy} onClick={onBack}>{typeof file === "string" ? t("cancel") : t("back")}</button>
          <button className="primary" type="submit" disabled={busy || !sourceDetailsComplete(details)}>
            {busy ? t("saving") : t("save-details")}
          </button>
        </div>
      </form>
    </Dialog>
  );
}

export function RequestEditor({ source, crva, busy, error, onClose, onSave }: {
  source: SourceCoverage["rows"][number]; crva: Crva; busy: boolean; error: string | null;
  onClose: () => void;
  onSave: (request: SourceRequest) => void;
}) {
  const { t } = useTranslation("sources");
  const [request, setRequest] = useState<SourceRequest>({
    coreSource: source.n, toName: source.helper.replace(/\s*\(.*/, ""),
    toEmail: "",
    message: t("hi-were-preparing-following-the-c40-guideline-could", { title: crva.title, value3: shortSource(source.name).toLowerCase(), name: source.name, value5: new Date().getFullYear() - 10, value6: source.usualNames.join(", ") }),
  });
  return (
    <Dialog title={t("new-message")} onClose={onClose} wide className={styles.dialog}>
      <p className={styles.small}>{t("saves-the-request-no-email-is-sent")}</p>
      <form className={styles.form} onSubmit={(event) => { event.preventDefault(); if (!busy) onSave(request); }}>
        <dl className={styles.messageSummary}>
          <div><dt>{t("subject")}</dt><dd>{t("source-for-assessment", { source: shortSource(source.name), title: crva.title })}</dd></div>
        </dl>
        <div className="form-grid">
          {(["toName", "toEmail"] as const).map(key => (
            <label key={key} className={styles.field}>
              {key === "toName" ? t("to-name") : t("to-email")}
              <input type={key === "toName" ? "text" : "email"} required value={request[key]} disabled={busy}
                onChange={event => setRequest({ ...request, [key]: event.target.value })} />
            </label>
          ))}
        </div>
        <label className={styles.field}>
          <span className="sr-only">{t("message")}</span>
          <textarea rows={12} required value={request.message} disabled={busy}
            onChange={(event) => setRequest((previous) => ({ ...previous, message: event.target.value }))} />
        </label>
        {error && (<p className={styles.error} role="alert">{error}</p>)}
        <div className="actions">
          <button type="button" className="secondary" disabled={busy} onClick={onClose}>{t("cancel")}</button>
          <button className="primary"
            disabled={busy || !request.message.trim() || !request.toName.trim() || !request.toEmail.trim()}>
            {busy ? t("saving") : t("save-request")}
          </button>
        </div>
      </form>
    </Dialog>
  );
}
