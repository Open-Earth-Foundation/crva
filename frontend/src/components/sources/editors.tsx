"use client";

import { useState } from "react";

import { Dialog } from "@/components/dialog";
import type { Crva } from "@/api/client";
import { demoSourceDetails } from "@/lib/crva/sources-demo";
import {
  SOURCE_GROUPS,
  sourceDetailsComplete,
  type SourceCoverage,
  type SourceDetails,
  type SourceRequest,
} from "@domain/sources";
import { type Taxonomy } from "@domain/workflow";

import styles from "./sources.module.css";

import { Icon, Tag, shortSource, fileSize } from "./shared";
import { i18n } from "@/i18n";

const translate = i18n.getFixedT(null, "sources");

export function DetailsEditor({
  file,
  fileName,
  initial,
  taxonomy,
  clima,
  busy,
  error,
  pending,
  onClose,
  onBack,
  onSave,
}: {
  file?: File;
  fileName: string;
  initial: SourceDetails;
  taxonomy: Taxonomy;
  clima: boolean;
  busy: boolean;
  error: string | null;
  pending: boolean;
  onClose: () => void;
  onBack: () => void;
  onSave: (details: SourceDetails) => void;
}) {
  const [details, setDetails] = useState<SourceDetails>({ ...initial, covers: [...initial.covers] });
  const year = new Date().getFullYear();
  const area = taxonomy.areas.find((area) => area.id === details.area);
  const licence = taxonomy.licences.find((licence) => licence.id === details.licence);
  function field<K extends keyof SourceDetails>(key: K, value: SourceDetails[K]) {
    setDetails((previous) => ({ ...previous, [key]: value }));
  }
  return (
    <Dialog title={translate("edit-the-sources-details")} onClose={onClose} wide className={styles.dialog}>
      <div className={styles.demo}>
        <span className={styles.small}>
          <b>{translate("demo-only")}</b> {translate("not-part-of-the-product")}
        </span>
        <button
          className={styles.secondary}
          disabled={busy}
          onClick={() => setDetails((previous) => demoSourceDetails(fileName, previous, taxonomy))}
        >
          {translate("autofill-the-details")}
        </button>
      </div>
      <p className={styles.small}>
        {translate("fill-in-every-detail-and-say-which-essential")}{" "}
        {clima
          ? translate("the-demo-compares-your-declarations-with-riverton-sample")
          : translate("they-fill-in-your-checklist")}
      </p>
      <div className={styles.fileBox}>
        <Icon name="file" /> {fileName}
        {file && <span className={styles.small}> · {fileSize(file)}</span>}
      </div>
      <form
        className={styles.form}
        onSubmit={(event) => {
          event.preventDefault();
          if (!busy && sourceDetailsComplete(details)) onSave(details);
        }}
      >
        <label className={styles.field}>
          {translate("title")}
          <input
            required
            value={details.title ?? ""}
            disabled={busy}
            onChange={(event) => field("title", event.target.value)}
          />
        </label>
        <div className={styles.formGrid}>
          <label className={styles.field}>
            {translate("publisher")}
            <input
              required
              value={details.publisher ?? ""}
              disabled={busy}
              onChange={(event) => field("publisher", event.target.value)}
            />
          </label>
          <div>
            <label className={styles.field}>
              {translate("year-of-the-data")}
              <input
                required
                inputMode="numeric"
                type="number"
                min="1000"
                max={year}
                value={details.year ?? ""}
                disabled={busy}
                onChange={(event) => field("year", event.target.value ? Number(event.target.value) : null)}
                aria-describedby="source-year-hint"
              />
            </label>
            <p
              className={`${styles.hint} ${!details.year || details.year < year - 10 || details.year > year ? styles.warningText : ""}`}
              id="source-year-hint"
            >
              {!details.year
                ? translate("enter-the-year-of-the-data")
                : details.year > year
                  ? translate("the-year-cannot-be-in-the-future")
                  : details.year < year - 10
                    ? translate("older-than-10-years-the-guideline-asks-for", { value1: year - 10 })
                    : translate("within-the-last-10-years")}
            </p>
          </div>
        </div>
        <div className={styles.formGrid}>
          <div>
            <label className={styles.field}>
              {translate("area-the-data-covers")}
              <select
                required
                value={details.area ?? ""}
                disabled={busy}
                onChange={(event) => field("area", event.target.value)}
              >
                <option value="">{translate("choose")}</option>
                {taxonomy.areas.map((area) => (
                  <option key={area.id} value={area.id}>
                    {area.label}
                  </option>
                ))}
              </select>
            </label>
            <p className={`${styles.hint} ${area?.scope === "wider" ? styles.warningText : ""}`}>
              {area?.scope === "wider"
                ? translate("limited-use-it-covers-more-than-the-city")
                : translate("city-metro-area-province-country-another-city")}
            </p>
          </div>
          <label className={styles.field}>
            {translate("language")}
            <select
              required
              value={details.language ?? ""}
              disabled={busy}
              onChange={(event) => field("language", event.target.value)}
            >
              <option value="">{translate("choose")}</option>
              {taxonomy.languages.map((language) => (
                <option key={language.id} value={language.id}>
                  {language.label}
                </option>
              ))}
            </select>
          </label>
        </div>
        <div>
          <label className={styles.field}>
            {translate("licence-can-this-be-shared")}
            <select
              required
              value={details.licence ?? ""}
              disabled={busy}
              onChange={(event) => field("licence", event.target.value)}
            >
              <option value="">{translate("choose")}</option>
              {taxonomy.licences.map((licence) => (
                <option key={licence.id} value={licence.id}>
                  {licence.label}
                </option>
              ))}
            </select>
          </label>
          {licence?.shareable === false && (
            <p className={`${styles.hint} ${styles.warningText}`}>
              {translate("you-can-use-it-in-this-assessment-but")}
            </p>
          )}
        </div>
        <fieldset className={styles.covers} disabled={busy}>
          <legend>{translate("what-this-document-covers")}</legend>
          <p className={styles.small}>{translate("tick-every-essential-source-it-has-information-on")}</p>
          <div className={styles.coverGrid}>
            {SOURCE_GROUPS.map((group) => (
              <div key={group.title}>
                <b>{group.title}</b>
                {group.numbers.map((number) => {
                  const source = taxonomy.essentialSources.find((source) => source.n === number);
                  return (
                    source && (
                      <label className={styles.checkbox} key={number}>
                        <input
                          type="checkbox"
                          checked={details.covers.includes(number)}
                          onChange={(event) =>
                            field(
                              "covers",
                              event.target.checked
                                ? [...details.covers, number].sort((a, b) => a - b)
                                : details.covers.filter((value) => value !== number),
                            )
                          }
                        />
                        {shortSource(source.name)}
                      </label>
                    )
                  );
                })}
              </div>
            ))}
          </div>
        </fieldset>
        {error && (
          <p className={styles.error} role="alert">
            {error}
          </p>
        )}
        <div className={styles.dialogActions}>
          <button type="button" className={styles.secondary} disabled={busy} onClick={onBack}>
            {pending ? translate("back") : translate("cancel")}
          </button>
          <button className={styles.primary} type="submit" disabled={busy || !sourceDetailsComplete(details)}>
            {busy ? translate("saving") : translate("save-details")}
          </button>
        </div>
      </form>
    </Dialog>
  );
}

export function RequestEditor({
  source,
  crva,
  busy,
  error,
  onClose,
  onSave,
}: {
  source: SourceCoverage["rows"][number];
  crva: Crva;
  busy: boolean;
  error: string | null;
  onClose: () => void;
  onSave: (request: SourceRequest) => void;
}) {
  const [request, setRequest] = useState<SourceRequest>({
    coreSource: source.n,
    toName: source.helper.replace(/\s*\(.*/, ""),
    toEmail: translate("riverton-example", { value1: source.helper
      .split(" (")[0]
      .toLowerCase()
      .normalize("NFD")
      .replace(/[\u0300-\u036f]/g, "")
      .replace(/\s+/g, ".") }),
    message: translate("hi-were-preparing-following-the-c40-guideline-could", { value1: source.helper.split(" ")[0], title: crva.title, value3: shortSource(source.name).toLowerCase(), name: source.name, value5: new Date().getFullYear() - 10, value6: source.usualNames.join(", ") }),
  });
  const [attachment, setAttachment] = useState("");
  return (
    <Dialog title={translate("new-message")} onClose={onClose} wide className={styles.dialog}>
      <p className={styles.small}>{translate("demo-only-saves-a-source-request-no-email")}</p>
      <form
        className={styles.form}
        onSubmit={(event) => {
          event.preventDefault();
          if (!busy) onSave(request);
        }}
      >
        <dl className={styles.messageSummary}>
          <div>
            <dt>{translate("from-2")}</dt>
            <dd>{translate("elena-vidal-elena-vidal-riverton-example")}</dd>
          </div>
          <div>
            <dt>{translate("subject")}</dt>
            <dd>{shortSource(source.name)} {translate("for-the-riverton-climate-risk-assessment")}</dd>
          </div>
        </dl>
        <div className={styles.formGrid}>
          <label className={styles.field}>
            {translate("to-name")}
            <input
              required
              value={request.toName}
              disabled={busy}
              onChange={(event) => setRequest((previous) => ({ ...previous, toName: event.target.value }))}
            />
          </label>
          <label className={styles.field}>
            {translate("to-email")}
            <input
              type="email"
              required
              value={request.toEmail}
              disabled={busy}
              onChange={(event) => setRequest((previous) => ({ ...previous, toEmail: event.target.value }))}
            />
          </label>
        </div>
        <label className={styles.field}>
          <span className={styles.sr}>{translate("message")}</span>
          <textarea
            rows={12}
            required
            value={request.message}
            disabled={busy}
            onChange={(event) => setRequest((previous) => ({ ...previous, message: event.target.value }))}
          />
        </label>
        {attachment && (
          <Tag>
            <Icon name="file" /> {attachment} {translate("demo-attachment")}
          </Tag>
        )}
        {error && (
          <p className={styles.error} role="alert">
            {error}
          </p>
        )}
        <div className={styles.dialogActions}>
          <label className={styles.secondary}>
            <input
              className={styles.sr}
              type="file"
              disabled={busy}
              onChange={(event) => setAttachment(event.target.files?.[0]?.name ?? "")}
            />
            {translate("attach")}
          </label>
          <button
            className={styles.primary}
            disabled={busy || !request.message.trim() || !request.toName.trim() || !request.toEmail.trim()}
          >
            {busy ? translate("saving") : translate("save-demo-request")}
          </button>
        </div>
      </form>
    </Dialog>
  );
}
