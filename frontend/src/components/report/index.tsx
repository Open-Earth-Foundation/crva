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
    { id: "report", label: "Officials · full report" },
    { id: "report-reviewer", label: "Reviewers" },
    { id: "report-public", label: "Public" },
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
    return `<!doctype html><html lang="en"><head><meta charset="utf-8"><title>Riverton CRVA · Version ${version.version}</title><style>${sheetStyles}\nbody{font-family:Arial,sans-serif;line-height:1.6;color:#1c3567;max-width:900px;margin:40px auto;background:white}table{border-collapse:collapse;width:100%;min-width:0!important}td,th{min-width:0!important;border:1px solid #dce0e8;padding:8px}section{margin-top:24px}svg{max-width:100%}</style></head><body>${node?.innerHTML ?? `<h1>Riverton CRVA · Version ${version.version}</h1><pre>${JSON.stringify(reportExport(props), null, 2).replaceAll("&", "&amp;").replaceAll("<", "&lt;")}</pre>`}</body></html>`;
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
      setCopyError("Copy the address below from your browser. Clipboard access is unavailable.");
    }
  }
  const toolbar = (
    <div className={styles.toolbar} data-export-exclude>
      <span>View as:</span>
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
      <select aria-label="Report language" defaultValue="en">
        <option value="en">Report language: English</option>
      </select>
      <button
        className="secondary"
        onClick={() => {
          setSharing(true);
          setCopied(false);
        }}
      >
        Share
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
          ⤓ Download ▾
        </button>
        {menu && (
          <div
            className={styles.menuItems}
            role="menu"
            aria-label="Download the report"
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
                ["print", "PDF · print or save"],
                ["doc", "Word (.doc)"],
                ["csv", "CSV"],
                ["json", "JSON"],
                ["zip", "ZIP · report and data"],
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
        <span>Version</span>
        <select
          aria-label="Report version"
          value={version.version}
          onChange={(event) => props.selectVersion(Number(event.target.value))}
        >
          {form.versions.length ? (
            form.versions.map((item) => (
              <option value={item.version} key={item.version}>
                {item.version}
                {item.version === form.versions[0]?.version ? " · latest" : ""}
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
          You’re viewing generated version {version.version}. It stays as it was when generated; current edits
          appear in a later version.
        </p>
      )}
      {screen === "report" && (
        <>
          {!progress.ready && (
            <p className="notice">
              Generated with gaps: {progress.missing.length} required steps and {progress.unconfirmed.length}{" "}
              answers still need review.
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
              ← Back to results
            </button>
          </div>
          <StepHeading
            title="Report to GCoM"
            lead="Your CRVA answers are mapped to GCoM’s climate risk questions. Check the answers and prepare this version for reporting. This demo does not send anything to GCoM."
          />
          <ol className={styles.steps} aria-label="Reporting handoff">
            {["Check answers", "Confirm handoff", "Ready"].map((label, index) => (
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
              ["Framework", "GCoM Common Reporting Framework · adaptation"],
              ["Reporting year", String(new Date(version.createdAt).getFullYear())],
              [
                "Version",
                `Version ${version.version} · ${new Date(version.createdAt).toLocaleDateString("en-GB")}`,
              ],
              [
                "Filled from your CRVA",
                progress.ready ? "Every required answer" : "Incomplete · see gaps below",
              ],
            ].map(([label, value]) => (
              <div key={label}>
                <dt>{label}</dt>
                <dd>{value}</dd>
              </div>
            ))}
          </dl>
          <h2>Climate hazards</h2>
          <p className={styles.muted}>
            GCoM uses 3 levels, so your 5 are grouped: Very low and Low → Low · Medium → Moderate · High and
            Very high → High.
          </p>
          <GcomHazards form={form} />
          <UnknownAnswers form={form} reporting />
          <h2>Adaptive capacity</h2>
          <FactorTable form={form} />
          <h2>Priority risks</h2>
          <RiskList props={props} />
          {!progress.ready && (
            <div className="notice">
              <strong>Complete the required inputs before marking this version ready.</strong>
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
              ← Back to results
            </button>
            <div className={styles.row}>
              <span className={styles.muted}>
                {ready
                  ? "This version is already ready to report."
                  : "Preparing a handoff does not submit or publish anything."}
              </span>
              <button
                className="primary"
                disabled={!progress.ready || !editable || pending}
                onClick={() => {
                  setConsent(false);
                  setConfirming(true);
                }}
              >
                {pending ? "Preparing…" : "Mark ready to report"}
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
              title={ready ? "Ready to report" : "Reporting handoff"}
              lead={`Version ${version.version}${version.readyAt ? ` · Marked ready ${new Date(version.readyAt).toLocaleString("en-GB")}` : ""}`}
            />
          </div>
          <p className={styles.notice}>
            {ready
              ? "This version has been marked ready for a reporting handoff. No submission to GCoM has been made, and nothing has been published."
              : "This version has not been marked ready. Check its required answers before preparing the handoff."}
          </p>
          <div className={styles.row}>
            <button className="primary" onClick={() => form.go("report-reviewer")}>
              View reporting preview
            </button>
            <button className="secondary" onClick={() => download("json")}>
              Download handoff data (JSON)
            </button>
            <button className="secondary" onClick={() => form.go("dash")}>
              Back to results
            </button>
          </div>
          <div className={`field-card ${styles.nextSteps}`}>
            <h2>What happens now</h2>
            {[
              [
                "Keep this version for reporting",
                "Download the report and data, then use your organisation’s GCoM reporting process to submit them.",
              ],
              [
                "Nothing is public",
                "Marking a version ready does not publish it. Public and reviewer pages here are previews.",
              ],
              [
                "Changes become a new version",
                "This generated version stays as it was. A later assessment update can be generated and checked separately.",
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
        <Dialog title="Share this assessment" onClose={() => setSharing(false)}>
          <p>
            This copies the address of this assessment in the demo. Access still depends on the application
            and its permissions; copying a link does not publish it.
          </p>
          <label>
            Assessment link
            <input
              readOnly
              value={typeof window === "undefined" ? "" : window.location.href}
              onFocus={(event) => event.target.select()}
            />
          </label>
          <p className="notice">
            The public page is a preview. No public sharing link or external delivery is created.
          </p>
          {copyError && <p role="alert">{copyError}</p>}
          <div className="actions">
            <button className="secondary" onClick={() => setSharing(false)}>
              Close
            </button>
            <button className="primary" onClick={() => void copyLink()}>
              {copied ? "✓ Link copied" : "Copy link"}
            </button>
          </div>
          <span className="sr-only" role="status">
            {copied ? "Link copied" : ""}
          </span>
        </Dialog>
      )}
      {confirming && (
        <Dialog title="Mark this version ready to report?" onClose={() => setConfirming(false)}>
          <p>
            You are preparing version {version.version} of {form.crva.title}. Every required item is complete
            and confirmed.
          </p>
          <p>
            This records a ready status in this app. It does not submit anything to GCoM or publish the
            assessment.
          </p>
          <label className={styles.confirm}>
            <input type="checkbox" checked={consent} onChange={(event) => setConsent(event.target.checked)} />
            I have checked this version and want to mark it ready for our reporting handoff.
          </label>
          <div className="actions">
            <button className="secondary" onClick={() => setConfirming(false)}>
              Cancel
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
              Confirm ready to report
            </button>
          </div>
        </Dialog>
      )}
      {actionPlan && (
        <Dialog title="Priority risks for action planning" onClose={() => setActionPlan(false)}>
          <p>
            Use these priority risks in the High Impact Action Prioritizer or your Climate Action Plan.
            Downloading this list does not create an action plan in another service.
          </p>
          <RiskList props={props} />
          <div className="actions">
            <button className="secondary" onClick={() => setActionPlan(false)}>
              Close
            </button>
            <button className="primary" onClick={() => download("csv")}>
              Download priority risks (CSV)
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
    ? ["GCoM hazard · yours", "Probability", "Consequence", "Frequency", "Intensity"]
    : [
        "GCoM hazard · yours",
        "Probability today",
        "Probability in 2050",
        "Consequence today",
        "Frequency",
        "Intensity",
        "When",
        "Groups most affected today",
      ];
  const groups = (row: (typeof rows)[number]) =>
    row.assessedToday ? row.groups.join(", ") || "None rated High or Very high" : "Not assessed today";
  return (
    <>
      <ReportTable
        label={compact ? "Climate hazard summary" : "Climate hazard reporting answers"}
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
        {!rows.length && <p className="muted">No climate hazards have been selected.</p>}
      </ReportTable>
      {compact && rows.length > 0 && (
        <details className={styles.hazardDetails}>
          <summary>More hazard details · 2050, timescale and affected groups</summary>
          <p className={styles.muted}>
            The summary above shows probability and consequence today, followed by the change in frequency and
            intensity by 2050.
          </p>
          {rows.map((row) => (
            <section key={row.id} className={styles.line}>
              <h3>
                {row.label} · {row.yours}
              </h3>
              <dl className={styles.details}>
                <div>
                  <dt>Probability in 2050</dt>
                  <dd>{row.probabilityIn2050}</dd>
                </div>
                <div>
                  <dt>When</dt>
                  <dd>{row.when}</dd>
                </div>
                <div>
                  <dt>Groups most affected today</dt>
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
    <p className="muted">No priority risks have been selected.</p>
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
        Preview: this page appears only if the city publishes it. Nothing is published by this demo. Drafts,
        chat, source documents and reviewer notes are excluded from the public data export.
      </p>
      <article className={styles.public} data-report-document>
        <span className={styles.kicker}>
          Climate risk profile · {new Date(version.createdAt).getFullYear()}
        </span>
        <h1>How climate change affects Riverton</h1>
        <p className="muted">
          Prepared by the City of Riverton · Version {version.version} · Generated{" "}
          {new Date(version.createdAt).toLocaleDateString("en-GB")} · Unpublished preview
        </p>
        <div className={styles.map}>Map · Riverton and its main hazard areas</div>
        <p>
          Riverton assessed {hazards.map((hazard) => hazard.label).join(", ") || "no hazards yet"}. This
          profile summarises the hazards, vulnerable groups and priority risks recorded by the city.
        </p>
        <h2>Main climate hazards</h2>
        <div className={styles.three}>
          {hazardReportingRows(form).map((hazard) => (
            <div className="field-card" key={hazard.id}>
              <strong>{hazard.yours}</strong>
              <p>
                Probability today: {hazard.probability}. Probability in 2050: {hazard.probabilityIn2050}.
                Frequency change: {hazard.frequency.toLowerCase()}; intensity:{" "}
                {hazard.intensity.toLowerCase()}.
              </p>
            </div>
          ))}
        </div>
        <h2>Who is most at risk</h2>
        <div className={styles.row}>
          {groups.map((group) => (
            <span className="tag" key={group.id}>
              {group.label}
            </span>
          ))}
          {!groups.length && <p className="muted">No vulnerable groups have been selected.</p>}
        </div>
        <h2>What the city will act on first</h2>
        <RiskList props={publicProps} />
        <div className={`${styles.row} ${styles.noPrint}`}>
          <button className="secondary" onClick={onPrint}>
            Read this profile (PDF)
          </button>
          <button className="secondary" onClick={onCsv}>
            Download the data (CSV)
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
        Reviewer preview · version {version.version}. No version has been sent to GCoM or C40 reviewers from
        this demo. The preview uses the selected generated version and excludes chat and source documents.
      </p>
      <div className={styles.reviewer}>
        <article className="field-card" data-report-document>
          <h2>
            Riverton · Climate risk and vulnerability assessment {new Date(version.createdAt).getFullYear()}
          </h2>
          <GcomHazards form={form} compact />
          <UnknownAnswers form={form} reporting />
          <h3>Adaptive capacity</h3>
          <FactorTable form={form} />
          <h3>Priority risks</h3>
          <RiskList props={props} />
          <div>
            <button className="secondary" onClick={() => form.go("report")}>
              Open the full report →
            </button>
          </div>
        </article>
        <aside className={styles.side}>
          <section className="field-card">
            <h3>Reporting handoff</h3>
            <dl className={styles.details}>
              {[
                ["Status", ready ? "Ready to report · not submitted" : "Not submitted"],
                ["Generated", new Date(version.createdAt).toLocaleString("en-GB")],
                ["Version", `Version ${version.version}`],
                ["GCoM reference", "Not available · no submission"],
              ].map(([label, value]) => (
                <div key={label}>
                  <dt>{label}</dt>
                  <dd>{value}</dd>
                </div>
              ))}
            </dl>
          </section>
          <section className="field-card">
            <h3>C40 guideline check</h3>
            <ul className={styles.checklist}>
              <li>{progress.ready ? "✓" : "○"} Required inputs complete and confirmed</li>
              <li>{form.terms.confirmed ? "✓" : "○"} IPCC terminology confirmed</li>
              <li>
                {form.coverage.covered} of {form.coverage.total} essential sources covered
              </li>
              <li>
                {new Set(reportRisks(form).map((risk) => risk.hazardId)).size} of {reportHazards(form).length}{" "}
                hazards covered by priority risks
              </li>
            </ul>
          </section>
          <section className="field-card">
            <h3>Download this version</h3>
            <div className={styles.row}>
              <button className="secondary" onClick={() => onDownload("print")}>
                PDF
              </button>
              <button className="secondary" onClick={() => onDownload("json")}>
                JSON
              </button>
              <button className="secondary" onClick={() => onDownload("csv")}>
                CSV
              </button>
            </div>
          </section>
          <section className="field-card">
            <label>
              Status
              <select disabled value="preview" onChange={() => undefined}>
                <option value="preview">Preview · not submitted</option>
              </select>
            </label>
            <textarea
              aria-label="Comment for the city"
              placeholder="Reviewer comments require a connected reporting service."
              rows={3}
              disabled
            />
            <button className="primary" disabled>
              Send to city
            </button>
            <p className="muted">No comment is sent from this demo.</p>
          </section>
        </aside>
      </div>
    </>
  );
}
