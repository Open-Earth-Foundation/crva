"use client";

import { downloadReportFile, reportZip } from "@/components/report/download";
import { useState } from "react";

import { StepHeading } from "@/components/assessment/fields";
import { Dialog } from "@/components/dialog";
import { SourceUpdateNotice } from "@/components/results/source-update-notice";
import { climateReceptors } from "@domain/climate-model";
import {
  hazardReportingRows,
  publicReportForm,
  redactPrivateSourceNames,
  reportCsv,
  reportExport,
  reportGaps,
  reportHazards,
  reportRisks,
} from "@domain/report-model";
import type { ReportProps } from "@domain/result-view";
import { isStep } from "@domain/workflow";

import styles from "./report.module.css";
import { AssessmentReport, FactorTable, UnknownAnswers } from "./sections";
import { ReportTable } from "./table";
import { i18n } from "@/i18n";

const translate = i18n.getFixedT(null, "report");

export function Report(props: ReportProps) {
  const { form, progress, version, current, screen, pending, onReady } = props;
  const [menu, setMenu] = useState(false),
    [sharing, setSharing] = useState(false),
    [copied, setCopied] = useState(false);
  const [confirming, setConfirming] = useState(false),
    [consent, setConsent] = useState(false),
    [actionPlan, setActionPlan] = useState(false);
  const [copyError, setCopyError] = useState("");
  const staleSources = props.sourceStatus === "changed" || props.sourceStatus === "unverified";
  const editable = current && form.crva.status !== "ready_to_report" && !staleSources;
  const ready = !!version.readyAt || (current && form.crva.status === "ready_to_report");
  const views = [
    { id: "report", label: translate("officials-full-report") },
    { id: "report-reviewer", label: translate("reviewers") },
    { id: "report-public", label: translate("public") },
  ] as const;
  const filename = `riverton-crva-v${version.version}`;
  function documentHtml() {
    const node = document.querySelector("[data-report-document]")?.cloneNode(true) as HTMLElement | undefined;
    node
      ?.querySelectorAll("button, textarea, select, [data-export-exclude]")
      .forEach((element) => element.remove());
    node?.querySelectorAll("details").forEach((element) => {
      element.open = true;
    });
    if (node) {
      const walker = document.createTreeWalker(node, NodeFilter.SHOW_TEXT);
      while (walker.nextNode())
        walker.currentNode.textContent = redactPrivateSourceNames(form, walker.currentNode.textContent);
    }
    const sheetStyles = Array.from(document.styleSheets)
      .map((sheet) => {
        try {
          return Array.from(sheet.cssRules)
            .map((rule) => rule.cssText)
            .join("\n");
        } catch {
          return "";
        }
      })
      .join("\n");
    return `<!doctype html><html lang="en"><head><meta charset="utf-8"><title>${translate("document-title", { version: version.version })}</title><style>${sheetStyles}\nbody{font-family:Arial,sans-serif;line-height:1.6;color:#1c3567;max-width:900px;margin:40px auto;background:white}table{border-collapse:collapse;width:100%;min-width:0!important}td,th{min-width:0!important;border:1px solid #dce0e8;padding:8px}section{margin-top:24px}svg{max-width:100%}</style></head><body>${node?.innerHTML ?? `<h1>${translate("document-title", { version: version.version })}</h1><pre>${JSON.stringify(reportExport(props), null, 2).replaceAll("&", "&amp;").replaceAll("<", "&lt;")}</pre>`}</body></html>`;
  }
  function download(format: "print" | "doc" | "csv" | "json" | "zip") {
    setMenu(false);
    if (format === "print") {
      const collapsed = Array.from(
        document.querySelectorAll<HTMLDetailsElement>("[data-report-document] details:not([open])"),
      );
      collapsed.forEach((element) => {
        element.open = true;
      });
      try {
        window.print();
      } finally {
        collapsed.forEach((element) => {
          element.open = false;
        });
      }
      return;
    }
    if (format === "csv")
      downloadReportFile("\ufeff" + reportCsv(props), `${filename}.csv`, "text/csv;charset=utf-8");
    if (format === "json")
      downloadReportFile(
        JSON.stringify(reportExport(props), null, 2),
        `${filename}.json`,
        "application/json;charset=utf-8",
      );
    if (format === "doc")
      downloadReportFile(documentHtml(), `${filename}.doc`, "application/msword;charset=utf-8");
    if (format === "zip")
      downloadReportFile(
        reportZip([
          { name: "report.html", text: documentHtml() },
          { name: "priority-risks.csv", text: reportCsv(props) },
          { name: "assessment.json", text: JSON.stringify(reportExport(props), null, 2) },
        ]),
        `${filename}.zip`,
        "application/zip",
      );
  }
  async function copyLink() {
    setCopyError("");
    try {
      await navigator.clipboard.writeText(window.location.href);
      setCopied(true);
    } catch {
      setCopyError(translate("copy-the-address-below-from-your-browser-clipboard"));
    }
  }
  const toolbar = (
    <div className={styles.toolbar} data-export-exclude>
      <span>{translate("view-as")}</span>
      {views.map((view) => (
        <button
          key={view.id}
          className={styles.tab}
          aria-current={screen === view.id ? "page" : undefined}
          onClick={() => form.go(view.id)}
        >
          {view.label}
        </button>
      ))}
      <select aria-label={translate("report-language")} defaultValue="en">
        <option value="en">{translate("report-language-english")}</option>
      </select>
      <button
        className="secondary"
        onClick={() => {
          setSharing(true);
          setCopied(false);
        }}
      >
        {translate("share")}
      </button>
      <div
        className={styles.menu}
        onKeyDown={(event) => {
          if (event.key === "Escape") {
            setMenu(false);
            event.currentTarget.querySelector<HTMLButtonElement>("[aria-haspopup]")?.focus();
          }
        }}
      >
        <button
          className="secondary"
          aria-haspopup="menu"
          aria-expanded={menu}
          onClick={() => setMenu(!menu)}
        >
          {translate("download")}
        </button>
        {menu && (
          <div
            className={styles.menuItems}
            role="menu"
            aria-label={translate("download-the-report")}
            onKeyDown={(event) => {
              const buttons = Array.from(
                  event.currentTarget.querySelectorAll<HTMLButtonElement>("[role=menuitem]"),
                ),
                index = buttons.indexOf(document.activeElement as HTMLButtonElement);
              if (["ArrowDown", "ArrowUp", "Home", "End"].includes(event.key)) {
                event.preventDefault();
                const next =
                  event.key === "Home"
                    ? 0
                    : event.key === "End"
                      ? buttons.length - 1
                      : (index + (event.key === "ArrowDown" ? 1 : -1) + buttons.length) % buttons.length;
                buttons[next]?.focus();
              }
            }}
          >
            {(
              [
                ["print", translate("pdf-print-or-save")],
                ["doc", translate("word-doc")],
                ["csv", translate("csv")],
                ["json", translate("json")],
                ["zip", translate("zip-report-and-data")],
              ] as const
            ).map(([format, label], index) => (
              <button key={format} role="menuitem" autoFocus={index === 0} onClick={() => download(format)}>
                {label}
              </button>
            ))}
          </div>
        )}
      </div>
      <label className={`${styles.row} ${styles.version}`}>
        <span>{translate("version")}</span>
        <select
          aria-label={translate("report-version")}
          value={version.version}
          onChange={(event) => props.selectVersion(Number(event.target.value))}
        >
          {form.versions.length ? (
            form.versions.map((item) => (
              <option value={item.version} key={item.version}>
                {item.version}
                {item.version === form.versions[0]?.version ? translate("latest") : ""}
              </option>
            ))
          ) : (
            <option value={version.version}>{version.version}</option>
          )}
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
          {translate("youre-viewing-generated-version")} {version.version}{translate("it-stays-as-it-was-when-generated-current")}
        </p>
      )}
      {screen === "report" && (
        <>
          {!progress.ready && (
            <p className="notice">
              {translate("generated-with-gaps")} {progress.missing.length} {translate("required-steps-and")} {progress.unconfirmed.length}{" "}
              {translate("answers-still-need-review")}
            </p>
          )}
          <AssessmentReport props={props} onActionPlan={() => setActionPlan(true)} />
        </>
      )}
      {screen === "report-public" && (
        <PublicReport props={props} onPrint={() => download("print")} onCsv={() => download("csv")} />
      )}
      {screen === "report-reviewer" && <ReviewerReport props={props} onDownload={download} ready={ready} />}
      {screen === "gcom" && (
        <>
          <div>
            <button className="link" onClick={() => form.go("dash")}>
              {translate("back-to-results")}
            </button>
          </div>
          <StepHeading
            title={translate("report-to-gcom")}
            lead={translate("your-crva-answers-are-mapped-to-gcoms-climate")}
          />
          <ol className={styles.steps} aria-label={translate("reporting-handoff")}>
            {[translate("check-answers"), translate("confirm-handoff"), translate("ready")].map((label, index) => (
              <li
                key={label}
                className={index === (ready ? 2 : confirming ? 1 : 0) ? styles.active : ""}
                aria-current={index === (ready ? 2 : confirming ? 1 : 0) ? "step" : undefined}
              >
                <span className={styles.stepDot}>{index + 1}</span>
                {label}
              </li>
            ))}
          </ol>
          <dl className={styles.details}>
            {[
              [translate("framework"), translate("gcom-common-reporting-framework-adaptation")],
              [translate("reporting-year"), String(new Date(version.createdAt).getFullYear())],
              [
                translate("version"),
                translate("version-2", { version: version.version, value2: new Date(version.createdAt).toLocaleDateString("en-GB") }),
              ],
              [
                translate("filled-from-your-crva"),
                progress.ready ? translate("every-required-answer") : translate("incomplete-see-gaps-below"),
              ],
            ].map(([label, value]) => (
              <div key={label}>
                <dt>{label}</dt>
                <dd>{value}</dd>
              </div>
            ))}
          </dl>
          <h2>{translate("climate-hazards")}</h2>
          <p className={styles.muted}>
            {translate("gcom-uses-3-levels-so-your-5-are")}
          </p>
          <GcomHazards form={form} />
          <UnknownAnswers form={form} reporting />
          <h2>{translate("adaptive-capacity")}</h2>
          <FactorTable form={form} />
          <h2>{translate("priority-risks")}</h2>
          <RiskList props={props} />
          {!progress.ready && (
            <div className="notice">
              <strong>{translate("complete-the-required-inputs-before-marking-this-version")}</strong>
              <ul className={styles.plainList}>
                {reportGaps(props).map((gap, index) => (
                  <li key={`${gap.key}-${index}`}>
                    {editable && isStep(gap.step) ? (
                      <button
                        className="link"
                        onClick={() => {
                          if (isStep(gap.step)) form.go(gap.step);
                        }}
                      >
                        {gap.text}
                      </button>
                    ) : (
                      gap.text
                    )}
                  </li>
                ))}
              </ul>
            </div>
          )}
          <div className={styles.footer}>
            <button className="secondary" onClick={() => form.go("dash")}>
              {translate("back-to-results")}
            </button>
            <div className={styles.row}>
              <span className={styles.muted}>
                {ready
                  ? translate("this-version-is-already-ready-to-report")
                  : translate("preparing-a-handoff-does-not-submit-or-publish")}
              </span>
              <button
                className="primary"
                disabled={!progress.ready || !editable || pending}
                onClick={() => {
                  setConsent(false);
                  setConfirming(true);
                }}
              >
                {pending ? translate("preparing") : translate("mark-ready-to-report")}
              </button>
            </div>
          </div>
        </>
      )}
      {screen === "submitted" && (
        <>
          <div className={styles.completionHeading}>
            <span className={styles.readyIcon} aria-hidden>
              {ready ? "✓" : "i"}
            </span>
            <StepHeading
              title={ready ? translate("ready-to-report") : translate("reporting-handoff")}
              lead={translate("version-3", { version: version.version, value2: version.readyAt ? ` · Marked ready ${new Date(version.readyAt).toLocaleString("en-GB")}` : "" })}
            />
          </div>
          <p className={styles.notice}>
            {ready
              ? translate("this-version-has-been-marked-ready-for-a")
              : translate("this-version-has-not-been-marked-ready-check")}
          </p>
          <div className={styles.row}>
            <button className="primary" onClick={() => form.go("report-reviewer")}>
              {translate("view-reporting-preview")}
            </button>
            <button className="secondary" onClick={() => download("json")}>
              {translate("download-handoff-data-json")}
            </button>
            <button className="secondary" onClick={() => form.go("dash")}>
              {translate("back-to-results-2")}
            </button>
          </div>
          <div className={`field-card ${styles.nextSteps}`}>
            <h2>{translate("what-happens-now")}</h2>
            {[
              [
                translate("keep-this-version-for-reporting"),
                translate("download-the-report-and-data-then-use-your"),
              ],
              [
                translate("nothing-is-public"),
                translate("marking-a-version-ready-does-not-publish-it"),
              ],
              [
                translate("changes-become-a-new-version"),
                translate("this-generated-version-stays-as-it-was-a"),
              ],
            ].map(([title, detail]) => (
              <div className={styles.line} key={title}>
                <strong>{title}</strong>
                <p>{detail}</p>
              </div>
            ))}
          </div>
        </>
      )}
      {sharing && (
        <Dialog title={translate("share-this-assessment")} onClose={() => setSharing(false)}>
          <p>
            {translate("this-copies-the-address-of-this-assessment-in")}
          </p>
          <label>
            {translate("assessment-link")}
            <input
              readOnly
              value={typeof window === "undefined" ? "" : window.location.href}
              onFocus={(event) => event.target.select()}
            />
          </label>
          <p className="notice">
            {translate("the-public-page-is-a-preview-no-public")}
          </p>
          {copyError && <p role="alert">{copyError}</p>}
          <div className="actions">
            <button className="secondary" onClick={() => setSharing(false)}>
              {translate("close")}
            </button>
            <button className="primary" onClick={() => void copyLink()}>
              {copied ? translate("link-copied") : translate("copy-link")}
            </button>
          </div>
          <span className="sr-only" role="status">
            {copied ? translate("link-copied-2") : ""}
          </span>
        </Dialog>
      )}
      {confirming && (
        <Dialog title={translate("mark-this-version-ready-to-report")} onClose={() => setConfirming(false)}>
          <p>
            {translate("you-are-preparing-version")} {version.version} {translate("of")} {form.crva.title}{translate("every-required-item-is-complete-and-confirmed")}
          </p>
          <p>
            {translate("this-records-a-ready-status-in-this-app")}
          </p>
          <label className={styles.confirm}>
            <input type="checkbox" checked={consent} onChange={(event) => setConsent(event.target.checked)} />
            {translate("i-have-checked-this-version-and-want-to")}
          </label>
          <div className="actions">
            <button className="secondary" onClick={() => setConfirming(false)}>
              {translate("cancel")}
            </button>
            <button
              className="primary"
              disabled={
                !consent || pending || !current || !progress.ready || staleSources || form.crva.status === "ready_to_report"
              }
              onClick={() => {
                setConfirming(false);
                onReady();
              }}
            >
              {translate("confirm-ready-to-report")}
            </button>
          </div>
        </Dialog>
      )}
      {actionPlan && (
        <Dialog title={translate("priority-risks-for-action-planning")} onClose={() => setActionPlan(false)}>
          <p>
            {translate("use-these-priority-risks-in-the-high-impact")}
          </p>
          <RiskList props={props} />
          <div className="actions">
            <button className="secondary" onClick={() => setActionPlan(false)}>
              {translate("close")}
            </button>
            <button className="primary" onClick={() => download("csv")}>
              {translate("download-priority-risks-csv")}
            </button>
          </div>
        </Dialog>
      )}
    </section>
  );
}

function GcomHazards({ form, compact = false }: Pick<ReportProps, "form"> & { compact?: boolean }) {
  const rows = hazardReportingRows(form);
  const columns = compact
    ? [translate("gcom-hazard-yours"), translate("probability"), translate("consequence"), translate("frequency"), translate("intensity")]
    : [
        translate("gcom-hazard-yours"),
        translate("probability-today"),
        translate("probability-in-2050"),
        translate("consequence-today"),
        translate("frequency"),
        translate("intensity"),
        translate("when"),
        translate("groups-most-affected-today"),
      ];
  const groups = (row: (typeof rows)[number]) =>
    row.assessedToday ? row.groups.join(", ") || translate("none-rated-high-or-very-high") : translate("not-assessed-today");
  return (
    <>
      <ReportTable
        label={compact ? translate("climate-hazard-summary") : translate("climate-hazard-reporting-answers")}
        wide={!compact}
      >
        <table>
          <thead>
            <tr>
              {columns.map((label) => (
                <th scope="col" key={label}>
                  {label}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {rows.map((row) => (
              <tr key={row.id}>
                <td>
                  <strong>{row.label}</strong>
                  <div className="muted">↳ {row.yours}</div>
                </td>
                <td>{row.probability}</td>
                {!compact && <td>{row.probabilityIn2050}</td>}
                <td>{row.consequence}</td>
                <td>{row.frequency}</td>
                <td>{row.intensity}</td>
                {!compact && (
                  <>
                    <td>{row.when}</td>
                    <td>{groups(row)}</td>
                  </>
                )}
              </tr>
            ))}
          </tbody>
        </table>
        {!rows.length && <p className="muted">{translate("no-climate-hazards-have-been-selected")}</p>}
      </ReportTable>
      {compact && rows.length > 0 && (
        <details className={styles.hazardDetails}>
          <summary>{translate("more-hazard-details-2050-timescale-and-affected-groups")}</summary>
          <p className={styles.muted}>
            {translate("the-summary-above-shows-probability-and-consequence-today")}
          </p>
          {rows.map((row) => (
            <section key={row.id} className={styles.line}>
              <h3>
                {row.label} · {row.yours}
              </h3>
              <dl className={styles.details}>
                <div>
                  <dt>{translate("probability-in-2050")}</dt>
                  <dd>{row.probabilityIn2050}</dd>
                </div>
                <div>
                  <dt>{translate("when")}</dt>
                  <dd>{row.when}</dd>
                </div>
                <div>
                  <dt>{translate("groups-most-affected-today")}</dt>
                  <dd>{groups(row)}</dd>
                </div>
              </dl>
            </section>
          ))}
        </details>
      )}
    </>
  );
}

function RiskList({ props }: { props: ReportProps }) {
  const risks = reportRisks(props.form);
  return risks.length ? (
    <ol className={styles.plainList}>
      {risks.map((risk) => (
        <li key={risk.id}>
          {risk.name} · {risk.today} → {risk.future}
        </li>
      ))}
    </ol>
  ) : (
    <p className="muted">{translate("no-priority-risks-have-been-selected")}</p>
  );
}

function PublicReport({
  props,
  onPrint,
  onCsv,
}: {
  props: ReportProps;
  onPrint: () => void;
  onCsv: () => void;
}) {
  const { version } = props,
    form = publicReportForm(props.form),
    publicProps = { ...props, form },
    groups = climateReceptors(form, false),
    hazards = reportHazards(form);
  return (
    <>
      <p className={`${styles.notice} ${styles.previewNotice}`}>
        {translate("preview-this-page-appears-only-if-the-city")}
      </p>
      <article className={styles.public} data-report-document>
        <span className={styles.kicker}>
          {translate("climate-risk-profile")} {new Date(version.createdAt).getFullYear()}
        </span>
        <h1>{translate("how-climate-change-affects-riverton")}</h1>
        <p className="muted">
          {translate("prepared-by-the-city-of-riverton-version")} {version.version} {translate("generated")}{" "}
          {new Date(version.createdAt).toLocaleDateString("en-GB")} {translate("unpublished-preview")}
        </p>
        <div className={styles.map}>{translate("map-riverton-and-its-main-hazard-areas")}</div>
        <p>
          {translate("riverton-assessed")} {hazards.map((hazard) => hazard.label).join(", ") || translate("no-hazards-yet")}{translate("this-profile-summarises-the-hazards-vulnerable-groups-and")}
        </p>
        <h2>{translate("main-climate-hazards")}</h2>
        <div className={styles.three}>
          {hazardReportingRows(form).map((hazard) => (
            <div className="field-card" key={hazard.id}>
              <strong>{hazard.yours}</strong>
              <p>
                {translate("probability-today-2")} {hazard.probability}{translate("probability-in-2050-2")} {hazard.probabilityIn2050}{translate("frequency-change")} {hazard.frequency.toLowerCase()}{translate("intensity-2")}{" "}
                {hazard.intensity.toLowerCase()}.
              </p>
            </div>
          ))}
        </div>
        <h2>{translate("who-is-most-at-risk")}</h2>
        <div className={styles.row}>
          {groups.map((group) => (
            <span className="tag" key={group.id}>
              {group.label}
            </span>
          ))}
          {!groups.length && <p className="muted">{translate("no-vulnerable-groups-have-been-selected")}</p>}
        </div>
        <h2>{translate("what-the-city-will-act-on-first")}</h2>
        <RiskList props={publicProps} />
        <div className={`${styles.row} ${styles.noPrint}`}>
          <button className="secondary" onClick={onPrint}>
            {translate("read-this-profile-pdf")}
          </button>
          <button className="secondary" onClick={onCsv}>
            {translate("download-the-data-csv")}
          </button>
        </div>
      </article>
    </>
  );
}

function ReviewerReport({
  props,
  ready,
  onDownload,
}: {
  props: ReportProps;
  ready: boolean;
  onDownload: (format: "print" | "csv" | "json") => void;
}) {
  const { form, progress, version } = props;
  return (
    <>
      <p className={`${styles.notice} ${styles.previewNotice}`}>
        {translate("reviewer-preview-version")} {version.version}{translate("no-version-has-been-sent-to-gcom-or")}
      </p>
      <div className={styles.reviewer}>
        <article className="field-card" data-report-document>
          <h2>
            {translate("riverton-climate-risk-and-vulnerability-assessment")} {new Date(version.createdAt).getFullYear()}
          </h2>
          <GcomHazards form={form} compact />
          <UnknownAnswers form={form} reporting />
          <h3>{translate("adaptive-capacity")}</h3>
          <FactorTable form={form} />
          <h3>{translate("priority-risks")}</h3>
          <RiskList props={props} />
          <div>
            <button className="secondary" onClick={() => form.go("report")}>
              {translate("open-the-full-report")}
            </button>
          </div>
        </article>
        <aside className={styles.side}>
          <section className="field-card">
            <h3>{translate("reporting-handoff")}</h3>
            <dl className={styles.details}>
              {[
                [translate("status"), ready ? translate("ready-to-report-not-submitted") : translate("not-submitted")],
                [translate("generated-2"), new Date(version.createdAt).toLocaleString("en-GB")],
                [translate("version"), translate("version-4", { version: version.version })],
                [translate("gcom-reference"), translate("not-available-no-submission")],
              ].map(([label, value]) => (
                <div key={label}>
                  <dt>{label}</dt>
                  <dd>{value}</dd>
                </div>
              ))}
            </dl>
          </section>
          <section className="field-card">
            <h3>{translate("c40-guideline-check")}</h3>
            <ul className={styles.checklist}>
              <li>{progress.ready ? "✓" : "○"} {translate("required-inputs-complete-and-confirmed")}</li>
              <li>{form.terms.confirmed ? "✓" : "○"} {translate("ipcc-terminology-confirmed")}</li>
              <li>
                {form.coverage.covered} {translate("of")} {form.coverage.total} {translate("essential-sources-covered")}
              </li>
              <li>
                {new Set(reportRisks(form).map((risk) => risk.hazardId)).size} {translate("of")} {reportHazards(form).length}{" "}
                {translate("hazards-covered-by-priority-risks")}
              </li>
            </ul>
          </section>
          <section className="field-card">
            <h3>{translate("download-this-version")}</h3>
            <div className={styles.row}>
              <button className="secondary" onClick={() => onDownload("print")}>
                {translate("pdf")}
              </button>
              <button className="secondary" onClick={() => onDownload("json")}>
                {translate("json")}
              </button>
              <button className="secondary" onClick={() => onDownload("csv")}>
                {translate("csv")}
              </button>
            </div>
          </section>
          <section className="field-card">
            <label>
              {translate("status")}
              <select disabled value="preview" onChange={() => undefined}>
                <option value="preview">{translate("preview-not-submitted")}</option>
              </select>
            </label>
            <textarea
              aria-label={translate("comment-for-the-city")}
              placeholder={translate("reviewer-comments-require-a-connected-reporting-service")}
              rows={3}
              disabled
            />
            <button className="primary" disabled>
              {translate("send-to-city")}
            </button>
            <p className="muted">{translate("no-comment-is-sent-from-this-demo")}</p>
          </section>
        </aside>
      </div>
    </>
  );
}
