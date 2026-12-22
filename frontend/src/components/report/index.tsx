"use client";

import { downloadReport, type ReportFormat } from "./download";
import { useState } from "react";

import { StepHeading } from "@/components/assessment/fields";
import { Dialog } from "@/components/dialog";
import { SourceUpdateNotice } from "@/components/results/source-update-notice";
import { climateReceptors } from "@domain/climate-model";
import { hazardReportingRows, publicReportForm, reportGaps, reportHazards, reportRisks } from "@domain/report-model";
import type { ReportProps } from "@domain/result-view";
import { isStep } from "@domain/workflow";

import styles from "./report.module.css";
import { AssessmentReport, FactorTable, UnknownAnswers } from "./sections";
import { ReportTable } from "./table";
import { useTranslation } from "react-i18next";

export function Report(props: ReportProps) {
  const { t } = useTranslation("report");
  const { form, progress, version, current, screen, pending, onReady } = props;
  const [menu, setMenu] = useState(false), [sharing, setSharing] = useState(false), [copied, setCopied] = useState(false);
  const [confirming, setConfirming] = useState(false),
    [consent, setConsent] = useState(false),
    [actionPlan, setActionPlan] = useState(false);
  const [copyError, setCopyError] = useState("");
  const outdated = !props.changed || props.changed.length > 0;
  const editable = current && form.crva.status !== "ready_to_report" && !outdated;
  const ready = !!version.readyAt || (current && form.crva.status === "ready_to_report");
  const views = [
    { id: "report", label: t("officials-full-report") }, { id: "report-reviewer", label: t("reviewers") },
    { id: "report-public", label: t("public") },
  ] as const;
  function download(format: ReportFormat) {
    setMenu(false);
    downloadReport(props, format, t("document-title", { title: form.crva.title, version: version.version }));
  }
  async function copyLink() {
    setCopyError("");
    try {
      await navigator.clipboard.writeText(window.location.href);
      setCopied(true);
    } catch {
      setCopyError(t("copy-the-address-below-from-your-browser-clipboard"));
    }
  }
  const toolbar = (
    <div className={styles.toolbar} data-export-exclude>
      <span>{t("view-as")}</span>
      {views.map((view) => (
        <button key={view.id} className={styles.tab} aria-current={screen === view.id ? "page" : undefined}
          onClick={() => form.go(view.id)}>
          {view.label}
        </button>
      ))}
      <select aria-label={t("report-language")} defaultValue="en"><option value="en">{t("report-language-english")}</option></select>
      <button className="secondary" onClick={() => { setSharing(true); setCopied(false); }}>{t("share")}</button>
      <div className={styles.menu} onKeyDown={(event) => {
          if (event.key === "Escape") {
            setMenu(false);
            event.currentTarget.querySelector<HTMLButtonElement>("[aria-haspopup]")?.focus();
          } }}>
        <button className="secondary" aria-haspopup="menu" aria-expanded={menu} onClick={() => setMenu(!menu)}>{t("download")}</button>
        {menu && (
          <div className={styles.menuItems} role="menu" aria-label={t("download-the-report")} onKeyDown={(event) => {
              const buttons = Array.from(event.currentTarget.querySelectorAll<HTMLButtonElement>("[role=menuitem]")),
                index = buttons.indexOf(document.activeElement as HTMLButtonElement);
              if (["ArrowDown", "ArrowUp", "Home", "End"].includes(event.key)) {
                event.preventDefault();
                const last = buttons.length - 1;
                const move = event.key === "ArrowDown" ? 1 : -1;
                const next = event.key === "Home" ? 0 : event.key === "End" ? last : (index + move + buttons.length) % buttons.length;
                buttons[next]?.focus();
              } }}>
            {([
                ["print", t("pdf-print-or-save")], ["doc", t("word-doc")], ["csv", t("csv")], ["json", t("json")],
                ["zip", t("zip-report-and-data")],
            ] as const).map(([format, label], index) => (
              <button key={format} role="menuitem" autoFocus={index === 0} onClick={() => download(format)}>{label}</button>
            ))}
          </div>
        )}
      </div>
      <label className={`${styles.row} ${styles.version}`}>
        <span>{t("version")}</span>
        <select aria-label={t("report-version")} value={version.version}
          onChange={(event) => props.selectVersion(Number(event.target.value))}>
          {form.versions.length ? (
            form.versions.map((item) => (
              <option value={item.version} key={item.version}>
                {item.version}
                {item.version === form.versions[0]?.version ? t("latest") : ""}
              </option>
            ))
          ) : (<option value={version.version}>{version.version}</option>)}
        </select>
      </label>
    </div>
  );
  return (
    <section className={styles.report} data-report-root>
      {!["gcom", "submitted"].includes(screen) && toolbar}
      <SourceUpdateNotice {...props} />
      {!current && (
        <p className={styles.notice}>
          {t("youre-viewing-generated-version")} {version.version}{t("it-stays-as-it-was-when-generated-current")}
        </p>
      )}
      {screen === "report" && (
        <>
          {!progress.ready && (
            <p className="notice">
              {t("generated-with-gaps")} {progress.missing.length} {t("required-steps-and")} {progress.unconfirmed.length}{" "}
              {t("answers-still-need-review")}
            </p>
          )}
          <AssessmentReport props={props} onActionPlan={() => setActionPlan(true)} />
        </>
      )}
      {screen === "report-public" && (<PublicReport props={props} onPrint={() => download("print")} onCsv={() => download("csv")} />)}
      {screen === "report-reviewer" && <ReviewerReport props={props} onDownload={download} ready={ready} />}
      {screen === "gcom" && (
        <>
          <div><button className="link" onClick={() => form.go("dash")}>{t("back-to-results")}</button></div>
          <StepHeading title={t("report-to-gcom")} lead={t("your-crva-answers-are-mapped-to-gcoms-climate")} />
          <ol className={styles.steps} aria-label={t("reporting-handoff")}>
            {[t("check-answers"), t("confirm-handoff"), t("ready")].map((label, index) => (
              <li key={label} className={index === (ready ? 2 : confirming ? 1 : 0) ? styles.active : ""}
                aria-current={index === (ready ? 2 : confirming ? 1 : 0) ? "step" : undefined}>
                <span className={styles.stepDot}>{index + 1}</span>
                {label}
              </li>
            ))}
          </ol>
          <dl className={styles.details}>
            {[
              [t("framework"), t("gcom-common-reporting-framework-adaptation")],
              [t("reporting-year"), String(new Date(version.createdAt).getFullYear())],
              [
                t("version"),
                t("version-2", { version: version.version, value2: new Date(version.createdAt).toLocaleDateString("en-GB") }),
              ],
              [t("filled-from-your-crva"), progress.ready ? t("every-required-answer") : t("incomplete-see-gaps-below")],
            ].map(([label, value]) => (<div key={label}><dt>{label}</dt><dd>{value}</dd></div>))}
          </dl>
          <h2>{t("climate-hazards")}</h2>
          <p className={styles.muted}>{t("gcom-uses-3-levels-so-your-5-are")}</p>
          <GcomHazards form={form} />
          <UnknownAnswers form={form} reporting />
          <h2>{t("adaptive-capacity")}</h2>
          <FactorTable form={form} />
          <h2>{t("priority-risks")}</h2>
          <RiskList props={props} />
          {!progress.ready && (
            <div className="notice">
              <strong>{t("complete-the-required-inputs-before-marking-this-version")}</strong>
              <ul className={styles.plainList}>
                {reportGaps(props).map((gap, index) => (
                  <li key={`${gap.key}-${index}`}>
                    {editable && isStep(gap.step) ? (
                      <button className="link" onClick={() => { if (isStep(gap.step)) form.go(gap.step); }}>{gap.text}</button>
                    ) : (gap.text)}
                  </li>
                ))}
              </ul>
            </div>
          )}
          <div className={styles.footer}>
            <button className="secondary" onClick={() => form.go("dash")}>{t("back-to-results")}</button>
            <div className={styles.row}>
              <span className={styles.muted}>
                {ready ? t("this-version-is-already-ready-to-report") : t("preparing-a-handoff-does-not-submit-or-publish")}
              </span>
              <button className="primary" disabled={!progress.ready || !editable || pending}
                onClick={() => { setConsent(false); setConfirming(true); }}>
                {pending ? t("preparing") : t("mark-ready-to-report")}
              </button>
            </div>
          </div>
        </>
      )}
      {screen === "submitted" && (
        <>
          <div className={styles.completionHeading}>
            <span className={styles.readyIcon} aria-hidden>{ready ? "✓" : "i"}</span>
            <StepHeading title={ready ? t("ready-to-report") : t("reporting-handoff")}
              lead={t("version-3", { version: version.version, value2: version.readyAt ? t("marked-ready", { date: new Date(version.readyAt).toLocaleString("en-GB") }) : "" })}
            />
          </div>
          <p className={styles.notice}>
            {ready ? t("this-version-has-been-marked-ready-for-a") : t("this-version-has-not-been-marked-ready-check")}
          </p>
          <div className={styles.row}>
            <button className="primary" onClick={() => form.go("report-reviewer")}>{t("view-reporting-preview")}</button>
            <button className="secondary" onClick={() => download("json")}>{t("download-handoff-data-json")}</button>
            <button className="secondary" onClick={() => form.go("dash")}>{t("back-to-results-2")}</button>
          </div>
          <div className={`field-card ${styles.nextSteps}`}>
            <h2>{t("what-happens-now")}</h2>
            {[
              [t("keep-this-version-for-reporting"), t("download-the-report-and-data-then-use-your")],
              [t("nothing-is-public"), t("marking-a-version-ready-does-not-publish-it")],
              ready
                ? [t("this-assessment-is-now-locked"), t("answers-and-sources-can-no-longer-be-changed")]
                : [t("changes-become-a-new-version"), t("this-generated-version-stays-as-it-was-a")],
            ].map(([title, detail]) => (<div className={styles.line} key={title}><strong>{title}</strong><p>{detail}</p></div>))}
          </div>
        </>
      )}
      {sharing && (
        <Dialog title={t("share-this-assessment")} onClose={() => setSharing(false)}>
          <p>{t("this-copies-the-address-of-this-assessment-in")}</p>
          <label>
            {t("assessment-link")}
            <input readOnly value={typeof window === "undefined" ? "" : window.location.href} onFocus={(event) => event.target.select()}
            />
          </label>
          <p className="notice">{t("the-public-page-is-a-preview-no-public")}</p>
          {copyError && <p role="alert">{copyError}</p>}
          <div className="actions">
            <button className="secondary" onClick={() => setSharing(false)}>{t("close")}</button>
            <button className="primary" onClick={() => void copyLink()}>{copied ? t("link-copied") : t("copy-link")}</button>
          </div>
          <span className="sr-only" role="status">{copied ? t("link-copied-2") : ""}</span>
        </Dialog>
      )}
      {confirming && (
        <Dialog title={t("mark-this-version-ready-to-report")} onClose={() => setConfirming(false)}>
          <p>
            {t("you-are-preparing-version")} {version.version} {t("of")} {form.crva.title}{t("every-required-item-is-complete-and-confirmed")}
          </p>
          <p>{t("this-records-a-ready-status-in-this-app")}</p>
          <label className={styles.confirm}>
            <input type="checkbox" checked={consent} onChange={(event) => setConsent(event.target.checked)} />
            {t("i-have-checked-this-version-and-want-to")}
          </label>
          <div className="actions">
            <button className="secondary" onClick={() => setConfirming(false)}>{t("cancel")}</button>
            <button className="primary"
              disabled={ !consent || pending || !current || !progress.ready || outdated || form.crva.status === "ready_to_report" }
              onClick={() => { setConfirming(false); onReady(); }}>
              {t("confirm-ready-to-report")}
            </button>
          </div>
        </Dialog>
      )}
      {actionPlan && (
        <Dialog title={t("priority-risks-for-action-planning")} onClose={() => setActionPlan(false)}>
          <p>{t("use-these-priority-risks-in-the-high-impact")}</p>
          <RiskList props={props} />
          <div className="actions">
            <button className="secondary" onClick={() => setActionPlan(false)}>{t("close")}</button>
            <button className="primary" onClick={() => download("csv")}>{t("download-priority-risks-csv")}</button>
          </div>
        </Dialog>
      )}
    </section>
  );
}

function GcomHazards({ form, compact = false }: Pick<ReportProps, "form"> & { compact?: boolean }) {
  const { t } = useTranslation("report");
  const rows = hazardReportingRows(form);
  const columns = compact
    ? [t("gcom-hazard-yours"), t("probability"), t("consequence"), t("frequency"), t("intensity")]
    : [
        t("gcom-hazard-yours"), t("probability-today"), t("probability-in-2050"), t("consequence-today"),
        t("frequency"), t("intensity"), t("when"), t("groups-most-affected-today"),
      ];
  const groups = (row: (typeof rows)[number]) =>
    row.assessedToday ? row.groups.join(", ") || t("none-rated-high-or-very-high") : t("not-assessed-today");
  return (
    <>
      <ReportTable label={compact ? t("climate-hazard-summary") : t("climate-hazard-reporting-answers")} wide={!compact}>
        <table>
          <thead><tr>{columns.map((label) => (<th scope="col" key={label}>{label}</th>))}</tr></thead>
          <tbody>
            {rows.map((row) => (
              <tr key={row.id}>
                <td><strong>{row.label}</strong><div className="muted">↳ {row.yours}</div></td>
                <td>{row.probability}</td>
                {!compact && <td>{row.probabilityIn2050}</td>}
                <td>{row.consequence}</td>
                <td>{row.frequency}</td>
                <td>{row.intensity}</td>
                {!compact && (<><td>{row.when}</td><td>{groups(row)}</td></>)}
              </tr>
            ))}
          </tbody>
        </table>
        {!rows.length && <p className="muted">{t("no-climate-hazards-have-been-selected")}</p>}
      </ReportTable>
      {compact && rows.length > 0 && (
        <details className={styles.hazardDetails}>
          <summary>{t("more-hazard-details-2050-timescale-and-affected-groups")}</summary>
          <p className={styles.muted}>{t("the-summary-above-shows-probability-and-consequence-today")}</p>
          {rows.map((row) => (
            <section key={row.id} className={styles.line}>
              <h3>{row.label} · {row.yours}</h3>
              <dl className={styles.details}>
                <div><dt>{t("probability-in-2050")}</dt><dd>{row.probabilityIn2050}</dd></div>
                <div><dt>{t("when")}</dt><dd>{row.when}</dd></div>
                <div><dt>{t("groups-most-affected-today")}</dt><dd>{groups(row)}</dd></div>
              </dl>
            </section>
          ))}
        </details>
      )}
    </>
  );
}

function RiskList({ props }: { props: ReportProps }) {
  const { t } = useTranslation("report");
  const risks = reportRisks(props.form);
  return risks.length ? (
    <ol className={styles.plainList}>{risks.map((risk) => (<li key={risk.id}>{risk.name} · {risk.today} → {risk.future}</li>))}</ol>
  ) : (<p className="muted">{t("no-priority-risks-have-been-selected")}</p>);
}

function PublicReport({ props, onPrint, onCsv }: { props: ReportProps; onPrint: () => void; onCsv: () => void; }) {
  const { t } = useTranslation("report");
  const { version } = props,
    form = publicReportForm(props.form),
    publicProps = { ...props, form },
    groups = climateReceptors(form, false),
    hazards = reportHazards(form),
    city = form.city.name ?? t("the-city");
  return (
    <>
      <p className={`${styles.notice} ${styles.previewNotice}`}>{t("preview-this-page-appears-only-if-the-city")}</p>
      <article className={styles.public} data-report-document>
        <span className={styles.kicker}>{t("climate-risk-profile")} {new Date(version.createdAt).getFullYear()}</span>
        <h1>{t("how-climate-change-affects-the-city", { city })}</h1>
        <p className="muted">
          {t("prepared-by-the-city-version", { city })} {version.version} {t("generated")}{" "}
          {new Date(version.createdAt).toLocaleDateString("en-GB")} {t("unpublished-preview")}
        </p>
        <div className={styles.map}>{t("map-the-city-and-its-main-hazard-areas", { city })}</div>
        <p>
          {t("this-assessment-covers")} {hazards.map((hazard) => hazard.label).join(", ") || t("no-hazards-yet")}{t("this-profile-summarises-the-hazards-vulnerable-groups-and")}
        </p>
        <h2>{t("main-climate-hazards")}</h2>
        <div className={styles.three}>
          {hazardReportingRows(form).map((hazard) => (
            <div className="field-card" key={hazard.id}>
              <strong>{hazard.yours}</strong>
              <p>
                {t("probability-today-2")} {hazard.probability}{t("probability-in-2050-2")} {hazard.probabilityIn2050}{t("frequency-change")} {hazard.frequency.toLowerCase()}{t("intensity-2")}{" "}
                {hazard.intensity.toLowerCase()}.
              </p>
            </div>
          ))}
        </div>
        <h2>{t("who-is-most-at-risk")}</h2>
        <div className={styles.row}>
          {groups.map((group) => (<span className="tag" key={group.id}>{group.label}</span>))}
          {!groups.length && <p className="muted">{t("no-vulnerable-groups-have-been-selected")}</p>}
        </div>
        <h2>{t("what-the-city-will-act-on-first")}</h2>
        <RiskList props={publicProps} />
        <div className={`${styles.row} ${styles.noPrint}`}>
          <button className="secondary" onClick={onPrint}>{t("read-this-profile-pdf")}</button>
          <button className="secondary" onClick={onCsv}>{t("download-the-data-csv")}</button>
        </div>
      </article>
    </>
  );
}

function ReviewerReport({ props, ready, onDownload }: {
  props: ReportProps; ready: boolean;
  onDownload: (format: "print" | "csv" | "json") => void;
}) {
  const { t } = useTranslation("report");
  const { form, progress, version } = props;
  return (
    <>
      <p className={`${styles.notice} ${styles.previewNotice}`}>
        {t("reviewer-preview-version")} {version.version}{t("no-version-has-been-sent-to-gcom-or")}
      </p>
      <div className={styles.reviewer}>
        <article className="field-card" data-report-document>
          <h2>{form.city.name ?? form.crva.title} · {t("climate-risk-and-vulnerability-assessment")} {new Date(version.createdAt).getFullYear()}</h2>
          <GcomHazards form={form} compact />
          <UnknownAnswers form={form} reporting />
          <h3>{t("adaptive-capacity")}</h3>
          <FactorTable form={form} />
          <h3>{t("priority-risks")}</h3>
          <RiskList props={props} />
          <div><button className="secondary" onClick={() => form.go("report")}>{t("open-the-full-report")}</button></div>
        </article>
        <aside className={styles.side}>
          <section className="field-card">
            <h3>{t("reporting-handoff")}</h3>
            <dl className={styles.details}>
              {[
                [t("status"), ready ? t("ready-to-report-not-submitted") : t("not-submitted")],
                [t("generated-2"), new Date(version.createdAt).toLocaleString("en-GB")],
                [t("version"), t("version-4", { version: version.version })],
                [t("gcom-reference"), t("not-available-no-submission")],
              ].map(([label, value]) => (<div key={label}><dt>{label}</dt><dd>{value}</dd></div>))}
            </dl>
          </section>
          <section className="field-card">
            <h3>{t("c40-guideline-check")}</h3>
            <ul className={styles.checklist}>
              <li>{progress.ready ? "✓" : "○"} {t("required-inputs-complete-and-confirmed")}</li>
              <li>{form.terms.confirmed ? "✓" : "○"} {t("ipcc-terminology-confirmed")}</li>
              <li>{form.coverage.covered} {t("of")} {form.coverage.total} {t("essential-sources-covered")}</li>
              <li>
                {new Set(reportRisks(form).map((risk) => risk.hazardId)).size} {t("of")} {reportHazards(form).length}{" "}
                {t("hazards-covered-by-priority-risks")}
              </li>
            </ul>
          </section>
          <section className="field-card">
            <h3>{t("download-this-version")}</h3>
            <div className={styles.row}>
              <button className="secondary" onClick={() => onDownload("print")}>{t("pdf")}</button>
              <button className="secondary" onClick={() => onDownload("json")}>{t("json")}</button>
              <button className="secondary" onClick={() => onDownload("csv")}>{t("csv")}</button>
            </div>
          </section>
          <section className="field-card">
            <label>
              {t("status")}
              <select disabled value="preview" onChange={() => undefined}>
                <option value="preview">{t("preview-not-submitted")}</option>
              </select>
            </label>
            <textarea aria-label={t("comment-for-the-city")} placeholder={t("reviewer-comments-require-a-connected-reporting-service")}
              rows={3} disabled />
            <button className="primary" disabled>{t("send-to-city")}</button>
            <p className="muted">{t("no-comment-is-sent-from-this-demo")}</p>
          </section>
        </aside>
      </div>
    </>
  );
}
