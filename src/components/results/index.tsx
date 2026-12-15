"use client";

import { useState } from "react";

import { Dialog } from "@/components/dialog";
import { climateReceptors } from "@/lib/crva/climate-model";
import {
  CONTEXT_AREA,
  RIVERTON_TEAM,
  RIVERTON_BOUNDARY,
  contextSectors,
  type TeamMember,
} from "@/lib/crva/context-model";
import type { ResultProps } from "@/lib/crva/result-view";
import {
  dashboardCsv,
  dashboardExport,
  dashboardHazards,
  dashboardRiskEntries,
  dashboardSupporting,
  resultBoundedValue,
  resultFigure,
  resultLevelLabel,
  resultLevelRank,
  resultNumber,
  resultReason,
  resultRiskNames,
  resultText,
} from "@/lib/crva/results-model";
import { RIVERTON_POPULATION, isStep, stepNames, type AssessmentForm, type Step } from "@/lib/crva/workflow";

import {
  BarChart,
  GenderChart,
  HazardSummary,
  ImpactHeatmap,
  LevelMeter,
  LevelPill,
  RiskMatrix,
} from "./charts";
import styles from "./results.module.css";
import { SourceUpdateNotice } from "./source-update-notice";

const SECTIONS = [
  ["summary", "Summary"],
  ["about", "About this assessment"],
  ["versions", "Version history"],
  ["matrix", "Risk matrix"],
  ["city", "City context"],
  ["population", "Population profile"],
  ["priorities", "Priority risks"],
  ["climate", "Climate today and in 2050"],
  ["hazards", "Hazards today and in 2050"],
  ["groups", "Impact on vulnerable groups"],
  ["sectors", "Impact on sectors"],
  ["adapt", "Ability to adapt"],
  ["terms", "How terms were converted to IPCC terms"],
  ["improve", "How to improve this assessment"],
] as const;

function saveDownload(content: string, type: string, name: string) {
  const url = URL.createObjectURL(new Blob([content], { type }));
  const link = document.createElement("a");
  link.href = url;
  link.download = name;
  link.click();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}

function displayNumber(value: unknown, suffix = ""): string {
  const number = resultNumber(value);
  return number === null ? "Not provided" : `${number.toLocaleString("en-GB")}${suffix}`;
}

function YearSwitch({
  future,
  onChange,
  label,
}: {
  future: boolean;
  onChange: (future: boolean) => void;
  label: string;
}) {
  return (
    <div className={styles.yearSwitch} role="group" aria-label={`${label}: today or 2050`}>
      <button
        type="button"
        className={future ? "secondary" : "primary"}
        aria-pressed={!future}
        onClick={() => onChange(false)}
      >
        Today
      </button>
      <button
        type="button"
        className={future ? "primary" : "secondary"}
        aria-pressed={future}
        onClick={() => onChange(true)}
      >
        2050
      </button>
    </div>
  );
}

function SourceLabel({ form, name }: { form: AssessmentForm; name: string }) {
  const source = form.answers[name]?.sourceLink;
  const matched = source ? form.documents.find((document) => document.documentId === source) : undefined;
  return source ? (
    <span className={styles.source}>▤ {matched?.details.title || matched?.file || source}</span>
  ) : null;
}

function RiskDetail({
  form,
  selectedId,
  future,
}: {
  form: AssessmentForm;
  selectedId: string;
  future: boolean;
}) {
  const today = dashboardRiskEntries(form, false).find((entry) => entry.risk.id === selectedId);
  const later = dashboardRiskEntries(form, true).find((entry) => entry.risk.id === selectedId);
  const selected = future ? later : today;
  if (!selected || !today || !later)
    return (
      <div className={styles.empty}>Select a risk in the matrix to see the city’s levels and reasons.</div>
    );
  const { risk } = selected;
  const names = resultRiskNames(form, risk);
  const period = future ? "in_2050" : "today";
  const riskKey = `e1.${risk.id}.${period}`;
  const whyRisk = `e1.${risk.id}.${future ? "why_2050" : "why_today"}`;
  return (
    <div className={styles.riskDetail} aria-live="polite">
      <span className={styles.kicker}>
        {selected.priority ? `Priority risk ${selected.number}` : "Key risk · not prioritised"}
      </span>
      <h3>{risk.name}</h3>
      <p className={styles.small}>
        {names.hazard} → {names.receptors.join(" · ") || "No receptor selected"}
      </p>
      <p>{resultText(form, `e1.${risk.id}.description`) || risk.expertNote || "No description given"}</p>
      <div className={styles.riskMetrics}>
        {[
          {
            title: `How likely · ${names.hazard}`,
            now: today.likelihood?.value,
            future: later.likelihood?.value,
          },
          {
            title: `Impact on ${names.receptors.join(" · ") || "selected receptors"}`,
            now: today.impact?.value,
            future: later.impact?.value,
          },
          {
            title: "Risk level",
            now: form.levels[`e1.${risk.id}.today`]?.value,
            future: form.levels[`e1.${risk.id}.in_2050`]?.value,
          },
        ].map((metric, index) => (
          <div key={metric.title}>
            <span className={styles.kicker}>{metric.title}</span>
            <span className={styles.small}>Today</span>
            {index === 2 ? (
              <LevelPill form={form} value={metric.now} />
            ) : (
              <>
                <b>{resultLevelLabel(form, metric.now)}</b>
                <LevelMeter form={form} value={metric.now} label={`${metric.title} today`} />
              </>
            )}
            <span className={styles.small}>By 2050</span>
            {index === 2 ? (
              <LevelPill form={form} value={metric.future} />
            ) : (
              <>
                <b>
                  {resultLevelLabel(form, metric.future)}
                  {resultLevelRank(metric.now) >= 0 &&
                  resultLevelRank(metric.future) > resultLevelRank(metric.now)
                    ? " ↑"
                    : ""}
                </b>
                <LevelMeter form={form} value={metric.future} label={`${metric.title} by 2050`} />
              </>
            )}
          </div>
        ))}
      </div>
      <p className={styles.small}>
        Placed by your answers: how likely in part B, impact in part C. The risk level is the one you set in
        part E.
        {names.receptors.length > 1
          ? " The matrix uses the highest applicable impact across this risk’s receptors."
          : ""}
      </p>
      {[
        {
          title: `Why this likelihood · ${names.hazard} ${future ? "in 2050" : "today"}`,
          key: selected.likelihoodKey,
        },
        { title: `Why this impact · ${future ? "in 2050" : "today"}`, key: selected.impactKey },
        { title: `Why this risk level · ${future ? "in 2050" : "today"}`, key: riskKey, answer: whyRisk },
      ].map((item) => (
        <div className={styles.reason} key={item.title}>
          <span className={styles.kicker}>{item.title}</span>
          <p>{item.key ? resultReason(form, item.key, item.answer) : "No applicable impact rated"}</p>
          {item.key && form.levels[item.key]?.confidence && (
            <span className="tag">{form.levels[item.key].confidence} confidence</span>
          )}
          {item.key && <SourceLabel form={form} name={item.answer ?? item.key} />}
        </div>
      ))}
    </div>
  );
}

export function Dashboard(props: ResultProps) {
  const { form, progress, version, current, selectVersion, sourceStatus } = props;
  const staleSources = current && (sourceStatus === "changed" || sourceStatus === "unverified");
  const [dialog, setDialog] = useState<"contents" | "share" | "hiap" | null>(null);
  const [futureMatrix, setFutureMatrix] = useState(false);
  const [futureGroups, setFutureGroups] = useState(false);
  const [futureSectors, setFutureSectors] = useState(false);
  const [selectedRiskId, setSelectedRiskId] = useState("");
  const [chartSelection, setChartSelection] = useState("");
  const [copyState, setCopyState] = useState("");
  const [exportMessage, setExportMessage] = useState("");
  const risks = dashboardRiskEntries(form, false);
  const selected = risks.some((entry) => entry.risk.id === selectedRiskId)
    ? selectedRiskId
    : (risks[0]?.risk.id ?? "");
  const priorities = form.priorityRiskIds
    .map((id) => form.keyRisks.find((risk) => risk.id === id))
    .filter((risk) => !!risk);
  const hazards = dashboardHazards(form),
    groups = climateReceptors(form, false),
    sectors = climateReceptors(form, true);
  const supporting = dashboardSupporting(form);
  const addedSupporting = supporting.filter((item) => item.added).length;
  const readOnly = !current || form.crva.status === "ready_to_report" || !!version.readyAt;
  const lowConfidence = Object.entries(form.levels).filter(
    ([, level]) => level.confidence === "low" && level.value !== "N/A",
  );
  const notApplicable = Object.entries(form.levels).filter(([, level]) => level.value === "N/A");
  const team = form.value<TeamMember[]>(`a1.${CONTEXT_AREA}.team`, RIVERTON_TEAM);
  const lead = team[0];
  const monitoring = resultText(form, `a1.${CONTEXT_AREA}.monitoring_team`, "same");
  const gender = form.value<Record<string, unknown>>(`a22.${CONTEXT_AREA}.gender`, {});
  const age = form.value<{ bands?: { band: string; percent: unknown }[]; year?: unknown }>(
    `a22.${CONTEXT_AREA}.age_profile`,
    {},
  );
  const life = form.value<Record<string, unknown>>(`a22.${CONTEXT_AREA}.life_expectancy`, {});
  const nextUpdate = new Date(version.createdAt).getFullYear() + 5;
  const exports = (kind: "json" | "csv") => {
    saveDownload(
      kind === "json" ? JSON.stringify(dashboardExport(form, version.version), null, 2) : dashboardCsv(form),
      kind === "json" ? "application/json" : "text/csv;charset=utf-8",
      `crva-version-${version.version}.${kind}`,
    );
    setExportMessage(`${kind.toUpperCase()} export downloaded for version ${version.version}.`);
  };
  const jump = (id: string) => {
    setDialog(null);
    window.setTimeout(
      () =>
        document.getElementById(`results-${id}`)?.scrollIntoView({
          behavior: window.matchMedia("(prefers-reduced-motion: reduce)").matches ? "instant" : "smooth",
          block: "start",
        }),
      0,
    );
  };
  const edit = (step: Step, label = "Review →") => (
    <button type="button" className="link" disabled={readOnly} onClick={() => form.go(step)}>
      {label}
    </button>
  );

  return (
    <div className={styles.dashboard} id="results-summary">
      <SourceUpdateNotice {...props} />
      <header className={styles.dashboardHead}>
        <div className={styles.titleRow}>
          <button
            className={`secondary ${styles.contentsButton}`}
            aria-label="Contents"
            onClick={() => setDialog("contents")}
          >
            ☷
          </button>
          <div>
            <h1>{form.crva.title} · Results</h1>
            <p className={styles.small}>
              Based on {form.documents.length} uploaded document{form.documents.length === 1 ? "" : "s"},
              provided sources and your answers.
              {Number.isFinite(nextUpdate) ? ` Next update recommended by ${nextUpdate}.` : ""}
            </p>
          </div>
        </div>
        <div className={styles.actions}>
          <button
            className="secondary"
            onClick={() => {
              setCopyState("");
              setDialog("share");
            }}
          >
            Share
          </button>
          <button className={`secondary ${styles.reportButton}`} onClick={() => form.go("report")}>
            View report
          </button>
          <button
            className="primary"
            disabled={staleSources || (!progress.ready && form.crva.status !== "ready_to_report")}
            title={!progress.ready ? "Finish and confirm every required item before reporting" : undefined}
            onClick={() => form.go("gcom")}
          >
            Report to GCoM →
          </button>
          <details className={styles.exportMenu}>
            <summary className="secondary">Download ▾</summary>
            <div>
              <button className="link" onClick={() => exports("json")}>
                Assessment data (JSON)
              </button>
              <button className="link" onClick={() => exports("csv")}>
                Levels and reasons (CSV)
              </button>
              <button className="link" onClick={() => window.print()}>
                Print / save PDF
              </button>
            </div>
          </details>
        </div>
      </header>
      {(!current || readOnly) && (
        <p className="notice">
          {!current
            ? `Viewing saved version ${version.version}. This snapshot is read-only.`
            : "This version is Ready to Report and is read-only."}
        </p>
      )}
      {exportMessage && (
        <p className={styles.small} role="status">
          {exportMessage}
        </p>
      )}
      <section className={styles.section} id="results-about">
        <h2>About this assessment</h2>
        <dl className={styles.about}>
          {[
            [
              "Led by",
              lead
                ? `${lead.name} · ${lead.occupation}${team.length > 1 ? ` · team of ${team.length}` : ""}`
                : "Not provided",
            ],
            [
              "Monitoring and reporting",
              monitoring === "same"
                ? "Same team as the CRVA"
                : monitoring === "other"
                  ? "A different team"
                  : monitoring === "tbd"
                    ? "Not decided yet"
                    : "Not provided",
            ],
            ["Assessment area", resultText(form, `a1.${CONTEXT_AREA}.description`, RIVERTON_BOUNDARY)],
            ["Time frame", "Today and 2050 (medium scenario, SSP2-4.5)"],
            [
              "Sources",
              `${form.documents.length} document${form.documents.length === 1 ? "" : "s"} · ${form.coverage.covered} of ${form.coverage.total} essential sources covered`,
            ],
            [
              "Terminology",
              form.terms.confirmed ? "IPCC terminology confirmed by the city" : "Not confirmed yet",
            ],
          ].map(([label, text]) => (
            <div key={label}>
              <dt>{label}</dt>
              <dd>{text}</dd>
            </div>
          ))}
        </dl>
      </section>
      <section className={styles.section} id="results-versions">
        <div className={styles.sectionHead}>
          <h2>Version history</h2>
          <span className={styles.small}>Generated versions stay as they were saved.</span>
        </div>
        <div className={styles.versionList}>
          {form.versions.map((saved, index) => (
            <article className={styles.card} key={saved.version}>
              <div className={styles.sectionHead}>
                <div className={styles.actions}>
                  <b>Version {saved.version}</b>
                  {index === 0 && <span className="tag">Current</span>}
                  {saved.readyAt && (
                    <span className="tag" data-tone="good">
                      Ready to Report
                    </span>
                  )}
                  {version.version === saved.version && <span className="tag">Viewing</span>}
                </div>
                <span className={styles.small}>
                  {new Date(saved.createdAt).toLocaleDateString("en-GB", {
                    day: "numeric",
                    month: "short",
                    year: "numeric",
                  })}
                </span>
              </div>
              <div className={styles.sectionHead}>
                <p className={styles.small}>
                  {saved.readyAt
                    ? "Marked Ready to Report. No submission has been sent."
                    : `Generated assessment snapshot${saved.unconfirmed.length ? ` · ${saved.unconfirmed.length} unconfirmed answers, including optional items` : ""}.`}
                </p>
                <button
                  className="link"
                  disabled={version.version === saved.version}
                  onClick={() => selectVersion(saved.version)}
                >
                  {version.version === saved.version ? "Selected" : "View version →"}
                </button>
              </div>
            </article>
          ))}
        </div>
      </section>
      <section className={styles.overview} aria-label="At a glance">
        <div className={styles.counts}>
          {[
            [hazards.length, "hazards", "across today and 2050"],
            [sectors.length, "sectors", `in ${contextSectors(form).length} key sectors`],
            [groups.length, "groups", "vulnerable groups"],
            [priorities.length, "priority risks", `from ${form.keyRisks.length} key risks`],
          ].map(([count, label, caption]) => (
            <article className={styles.card} key={label}>
              <strong className={styles.big}>{count}</strong>
              <b>{label}</b>
              <span className={styles.small}>{caption}</span>
            </article>
          ))}
        </div>
        <div className={styles.readiness}>
          <article className={styles.card}>
            <span className={styles.kicker}>GCoM reporting</span>
            <b>{staleSources ? "Generate a new version" : progress.ready ? "✓ Ready to report" : "Not ready yet"}</b>
            <p className={styles.small}>
              {staleSources ? "Source documents changed or could not be verified against this version. Generate an updated report before preparing it for reporting." : progress.ready
                ? "Core inputs are complete and confirmed. Review the GCoM mapping before marking this version ready."
                : `${progress.missing.length} required steps and ${progress.unconfirmed.length} answer confirmations need attention. You can still export your results.`}
            </p>
            <button
              className="secondary"
              disabled={staleSources || (readOnly && !progress.ready)}
              onClick={() => form.go(progress.ready ? "gcom" : "review")}
            >
              {progress.ready ? "Report to GCoM →" : "See what’s missing →"}
            </button>
          </article>
          <article className={styles.card}>
            <span className={styles.kicker}>C40 guideline</span>
            <b>
              {addedSupporting} of {supporting.length} tracked supporting inputs
            </b>
            <p className={styles.small}>
              Supporting and context inputs strengthen the written assessment. Check the remaining inputs
              below.
            </p>
            <button className="secondary" onClick={() => jump("improve")}>
              See what’s missing ↓
            </button>
          </article>
          <article className={styles.card}>
            <span className={styles.kicker}>Next module</span>
            <b>Prioritise actions</b>
            <p className={styles.small}>
              Prepare your {priorities.length} priority risks for the High Impact Action Prioritizer.
            </p>
            <button className="secondary" onClick={() => setDialog("hiap")}>
              Open HIAP →
            </button>
          </article>
        </div>
      </section>
      <section className={styles.section} id="results-matrix">
        <div className={styles.sectionHead}>
          <h2>Risk matrix</h2>
          <YearSwitch future={futureMatrix} onChange={setFutureMatrix} label="Risk matrix" />
        </div>
        <div className={styles.matrixPair}>
          <div className={styles.card}>
            <RiskMatrix
              form={form}
              future={futureMatrix}
              selectedId={selected}
              onSelect={setSelectedRiskId}
            />
          </div>
          <div className={styles.card}>
            <RiskDetail form={form} selectedId={selected} future={futureMatrix} />
          </div>
        </div>
      </section>
      <section className={styles.section} id="results-city">
        <h2>City context</h2>
        <div className={styles.card}>
          <span className={styles.kicker}>Population</span>
          <p>
            <b>{displayNumber(RIVERTON_POPULATION, " people")}</b> (Census 2022 · provided by OEF)
          </p>
          <p className={styles.small}>
            Women {displayNumber(gender.women, "%")} · Men {displayNumber(gender.men, "%")}
          </p>
          <p className={styles.small}>
            Life expectancy: {displayNumber(life.average, " years")} (women {displayNumber(life.women)}, men{" "}
            {displayNumber(life.men)})
          </p>
          <SourceLabel form={form} name={`a22.${CONTEXT_AREA}.gender`} />
        </div>
        <div className={styles.card}>
          <span className={styles.kicker}>
            {sectors.length} sectors · {contextSectors(form).length} key sectors
          </span>
          {contextSectors(form).map((selected) => (
            <p className={styles.small} key={selected.keySector}>
              <b>
                {form.taxonomy.keySectors.find((sector) => sector.id === selected.keySector)?.label ??
                  selected.keySector}
                :
              </b>{" "}
              {selected.subSectors
                .map((id) => sectors.find((sector) => sector.id === id)?.label ?? id)
                .join(" · ")}
            </p>
          ))}
          {!sectors.length && <p className={styles.small}>No sectors selected.</p>}
        </div>
        <div className={styles.card}>
          <span className={styles.kicker}>Vulnerable groups · {groups.length}</span>
          {groups.map((group) => (
            <p key={group.id} className={styles.small}>
              {group.label}
            </p>
          ))}
          {!groups.length && <p className={styles.small}>No vulnerable groups selected.</p>}
        </div>
      </section>
      <section className={styles.section} id="results-population">
        <h2>Population profile</h2>
        <div className={styles.twoColumns}>
          <div className={styles.card}>
            <h3>Gender</h3>
            <GenderChart
              data={[
                { label: "Women", value: resultNumber(gender.women) },
                { label: "Men", value: resultNumber(gender.men) },
                {
                  label: "Other",
                  value: resultNumber(gender.otherOrNotReported),
                  displayValue: resultBoundedValue(gender.otherOrNotReported),
                },
              ]}
            />
          </div>
          <div className={styles.card}>
            <h3>Life expectancy</h3>
            <BarChart
              label="Life expectancy in years"
              unit=" years"
              data={[
                { label: "Women", value: resultNumber(life.women) },
                { label: "Men", value: resultNumber(life.men) },
              ]}
            />
          </div>
        </div>
        <div className={styles.card}>
          <div className={styles.sectionHead}>
            <h3>Age</h3>
            <span className={styles.small}>{age.year ? `Census year ${age.year}` : "Year not provided"}</span>
          </div>
          <BarChart
            label="Age profile: share of residents in each age band"
            unit="%"
            selected={chartSelection}
            onSelect={setChartSelection}
            data={(age.bands ?? []).map((band) => ({ label: band.band, value: resultNumber(band.percent) }))}
          />
          {chartSelection && (
            <p role="status" className={styles.small}>
              {chartSelection}:{" "}
              {displayNumber(
                age.bands?.find((band) => band.band === chartSelection)?.percent,
                "% of residents",
              )}
            </p>
          )}
        </div>
      </section>
      <section className={styles.section} id="results-priorities">
        <h2>Priority risks</h2>
        <div className={styles.tableScroll}>
          <table>
            <thead>
              <tr>
                <th>#</th>
                <th>Risk</th>
                <th>Today</th>
                <th>In 2050</th>
                <th>Why it matters</th>
              </tr>
            </thead>
            <tbody>
              {priorities.map((risk, index) => {
                const names = resultRiskNames(form, risk);
                return (
                  <tr key={risk.id}>
                    <td>{index + 1}</td>
                    <td>
                      <b>{risk.name}</b>
                      <div className={styles.small}>
                        {names.hazard} → {names.receptors.join(" · ")}
                      </div>
                    </td>
                    <td>
                      <LevelPill form={form} value={form.levels[`e1.${risk.id}.today`]?.value} />
                    </td>
                    <td>
                      <LevelPill form={form} value={form.levels[`e1.${risk.id}.in_2050`]?.value} />
                    </td>
                    <td>{resultText(form, `e2.${risk.id}.why_it_matters`, "No reason given")}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
        {!priorities.length && (
          <p className={styles.empty}>No priority risks selected. Choose and order them in part E.</p>
        )}
      </section>
      <section className={styles.section} id="results-climate">
        <div className={styles.sectionHead}>
          <h2>Climate today and in 2050</h2>
          <span className={styles.small}>Low, medium and high scenarios</span>
        </div>
        <div className={styles.twoColumns}>
          <div className={styles.card}>
            <span className={styles.kicker}>Temperature</span>
            <p>
              <b>{displayNumber(form.value(`b11.${CONTEXT_AREA}.temperature_average`, null), " °C")}</b>{" "}
              <span className={styles.small}>yearly average today</span>
            </p>
            <BarChart
              label="Very hot days a year, today and in 2050 by scenario"
              unit=""
              data={[
                { label: "Today", value: resultFigure(form, `b21.${CONTEXT_AREA}.very_hot_days_today`) },
                ...["low", "medium", "high"].map((scenario) => ({
                  label: scenario[0].toUpperCase() + scenario.slice(1),
                  value: resultFigure(form, `b21.${scenario}.very_hot_days`),
                })),
              ]}
            />
            <p className={styles.small}>Very hot days a year · 2050 by scenario</p>
            <SourceLabel form={form} name="b21.medium.temperature_change" />
          </div>
          <div className={styles.card}>
            <span className={styles.kicker}>Rainfall</span>
            <p>
              <b>{displayNumber(form.value(`b11.${CONTEXT_AREA}.rainfall_year`, null), " mm")}</b>{" "}
              <span className={styles.small}>a year today</span>
            </p>
            <BarChart
              label="Change in yearly rainfall by 2050, by scenario"
              unit="%"
              data={["low", "medium", "high"].map((scenario) => ({
                label: scenario[0].toUpperCase() + scenario.slice(1),
                value: resultFigure(form, `b21.${scenario}.rainfall_change`),
              }))}
            />
            <p className={styles.small}>Change in yearly rain by 2050 · by scenario</p>
            <SourceLabel form={form} name="b21.medium.rainfall_change" />
          </div>
        </div>
      </section>
      <section className={styles.section} id="results-hazards">
        <div className={styles.sectionHead}>
          <h2>Hazards today and in 2050</h2>
          <span className={styles.small}>Levels set by the city</span>
        </div>
        <HazardSummary form={form} />
      </section>
      {[
        [false, "groups", "Impact on vulnerable groups", futureGroups, setFutureGroups],
        [true, "sectors", "Impact on sectors", futureSectors, setFutureSectors],
      ].map(([isSectors, id, title, future, change]) => (
        <section className={styles.section} key={String(id)} id={`results-${id}`}>
          <div className={styles.sectionHead}>
            <h2>{String(title)}</h2>
            <div className={styles.actions}>
              <span className={styles.small}>Impact level · set by the city</span>
              <YearSwitch
                future={future as boolean}
                onChange={change as (future: boolean) => void}
                label={String(title)}
              />
            </div>
          </div>
          <ImpactHeatmap form={form} sectors={isSectors as boolean} future={future as boolean} />
          <p className={styles.small}>
            {future ? "" : "↑ higher by 2050 · "}? low confidence · N/A left out of the results
          </p>
        </section>
      ))}
      <section className={styles.section} id="results-adapt">
        <h2>Ability to adapt</h2>
        <div className={styles.twoColumns}>
          {(["helps", "holds"] as const).map((effect) => (
            <div className={styles.card} key={effect}>
              <div className={styles.sectionHead}>
                <h3>{effect === "helps" ? "Helps the city adapt" : "Holds the city back"}</h3>
                <span className={styles.small}>
                  {effect === "helps" ? "↑ helps" : "↓ holds back"} · by strength
                </span>
              </div>
              {form.adaptiveFactors
                .filter((factor) => factor.effect === effect)
                .sort(
                  (a, b) =>
                    resultLevelRank(form.levels[`d1.${b.id}.strength`]?.value) -
                    resultLevelRank(form.levels[`d1.${a.id}.strength`]?.value),
                )
                .map((factor) => (
                  <article className={styles.factor} key={factor.id}>
                    <div className={styles.sectionHead}>
                      <b>{factor.name}</b>
                      <span className="tag">
                        {form.taxonomy.factorCategories.find((category) => category.id === factor.categoryId)
                          ?.label ?? factor.categoryId}
                      </span>
                    </div>
                    <div className={styles.actions}>
                      <LevelMeter
                        form={form}
                        value={form.levels[`d1.${factor.id}.strength`]?.value}
                        label={`${factor.name} strength`}
                      />
                      <span className={styles.small}>
                        {resultLevelLabel(form, form.levels[`d1.${factor.id}.strength`]?.value)}
                      </span>
                    </div>
                    <p>{resultText(form, `d1.${factor.id}.description`, "No description given")}</p>
                    <SourceLabel form={form} name={`d1.${factor.id}.description`} />
                  </article>
                ))}
              {!form.adaptiveFactors.some((factor) => factor.effect === effect) && (
                <p className={styles.empty}>No factors added.</p>
              )}
            </div>
          ))}
        </div>
        <div className={styles.card}>
          <span className={styles.kicker}>By category</span>
          <div className={styles.categoryGrid}>
            {form.taxonomy.factorCategories.map((category) => (
              <div className={styles.softCard} key={category.id}>
                <b>{category.label}</b>
                {form.adaptiveFactors
                  .filter((factor) => factor.categoryId === category.id)
                  .map((factor) => (
                    <p className={styles.small} key={factor.id}>
                      {factor.effect === "helps" ? "↑" : "↓"} {factor.name} ·{" "}
                      {resultLevelLabel(form, form.levels[`d1.${factor.id}.strength`]?.value)}
                    </p>
                  ))}
                {!form.adaptiveFactors.some((factor) => factor.categoryId === category.id) && (
                  <p className={styles.small}>No factors added</p>
                )}
              </div>
            ))}
          </div>
        </div>
      </section>
      {notApplicable.length > 0 && (
        <section className={styles.section}>
          <h2>Not applicable</h2>
          <p className={styles.small}>
            {notApplicable.length} data points are left out of the matrix and heatmaps.
          </p>
          <ul>
            {notApplicable.map(([key, level]) => (
              <li key={key}>
                <code>{key}</code> · {level.naReason || "No reason given"}
              </li>
            ))}
          </ul>
        </section>
      )}
      <section className={styles.section} id="results-terms">
        <details className={styles.improvement}>
          <summary>
            <h2>How terms were converted to IPCC terms</h2>
            <span className={styles.small}>
              {form.terms.mappings.length} terms ·{" "}
              {form.terms.confirmed ? "confirmed by the city" : "confirmation pending"}
            </span>
          </summary>
          <div className={styles.improvementBody}>
            <p className={styles.small}>
              The assessment keeps the original wording and its mapped IPCC term. Review mappings in part A,
              Baseline.
            </p>
            <div className={styles.tableScroll}>
              <table>
                <thead>
                  <tr>
                    <th>Term in your sources</th>
                    <th>Where it appears</th>
                    <th>IPCC term</th>
                    <th>Kind</th>
                    <th>Status</th>
                  </tr>
                </thead>
                <tbody>
                  {form.terms.mappings.map((mapping, index) => (
                    <tr key={`${mapping.term}-${index}`}>
                      <td>{mapping.term}</td>
                      <td>
                        {form.documents.find((document) => document.documentId === mapping.where.documentId)
                          ?.details.title ||
                          (mapping.where.documentId ? "Source document" : "Added by the city")}
                        {mapping.where.page ? ` · p. ${mapping.where.page}` : ""}
                      </td>
                      <td>
                        {form.taxonomy.ipccTerms.find((term) => term.id === mapping.ipccTerm)?.label ||
                          mapping.ipccTerm ||
                          "Needs your choice"}
                      </td>
                      <td>{mapping.kind === "riskConcept" ? "Risk concept" : "Hazard type"}</td>
                      <td>{form.terms.confirmed && mapping.ipccTerm ? "✓ Confirmed" : "Review needed"}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </details>
      </section>
      <section className={styles.section} id="results-improve">
        <h2>How to improve this assessment</h2>
        <p className="notice">
          {progress.ready
            ? "Core inputs are complete and confirmed. Supporting and context inputs strengthen the written report."
            : "Complete and confirm required inputs before marking the assessment Ready to Report."}
          {readOnly
            ? " Open the current editable assessment to make changes."
            : " Add missing inputs at any time, then generate a new version to update these saved results."}
        </p>
        {lowConfidence.length > 0 && (
          <details className={styles.improvement} open>
            <summary>
              <b>Answers with low confidence</b>
              <span>{lowConfidence.length} to review</span>
            </summary>
            <ul className={styles.improvementList}>
              {lowConfidence.map(([key]) => (
                <li key={key}>
                  <code>{key}</code>
                  <span className="tag" data-tone="warn">
                    Low confidence
                  </span>
                  {isStep(key.split(".")[0]) && edit(key.split(".")[0] as Step)}
                </li>
              ))}
            </ul>
          </details>
        )}
        {progress.progress.map((part) => (
          <details className={styles.improvement} key={part.id} open={part.done < part.total || undefined}>
            <summary>
              <b>
                {part.id} · {part.title}
              </b>
              <span>
                {part.done} of {part.total} core steps done
              </span>
            </summary>
            <ul className={styles.improvementList}>
              {part.steps.map((step) => (
                <li key={step}>
                  <code>{step.toUpperCase().replace(/^([A-Z])(\d)(\d)$/, "$1$2.$3")}</code>
                  <span>{stepNames[step]}</span>
                  {progress.complete.includes(step) ? (
                    <span className="tag" data-tone="good">
                      ✓ Added
                    </span>
                  ) : (
                    <span className="tag" data-tone="warn">
                      Missing
                    </span>
                  )}
                  {edit(step, progress.complete.includes(step) ? "Review →" : "Add →")}
                </li>
              ))}
              {supporting
                .filter((item) => item.step.startsWith(part.id.toLowerCase()))
                .map((item) => (
                  <li key={item.title}>
                    <span>{item.title}</span>
                    <span className="tag">Supporting</span>
                    {item.added ? (
                      <span className="tag" data-tone="good">
                        ✓ Added
                      </span>
                    ) : (
                      edit(item.step, "Add →")
                    )}
                  </li>
                ))}
            </ul>
          </details>
        ))}
        <details className={styles.improvement}>
          <summary>
            <b>Across the assessment</b>
            <span>{form.coverage.total - form.coverage.covered} source gaps</span>
          </summary>
          <ul className={styles.improvementList}>
            <li>
              <span>Essential source coverage</span>
              <span>
                {form.coverage.covered} of {form.coverage.total} covered
              </span>
              <button className="link" disabled={readOnly} onClick={() => form.go("sources")}>
                Review sources →
              </button>
            </li>
            <li>
              <span>IPCC terminology</span>
              <span>{form.terms.confirmed ? "Confirmed" : "Not confirmed"}</span>
              {edit("a1")}
            </li>
          </ul>
        </details>
      </section>
      {dialog === "contents" && (
        <Dialog title="Contents" onClose={() => setDialog(null)} className={styles.contentsDialog}>
          <nav className={styles.contents} aria-label="Dashboard contents">
            {SECTIONS.map(([id, title]) => (
              <button className="link" key={id} onClick={() => jump(id)}>
                {title}
              </button>
            ))}
          </nav>
        </Dialog>
      )}
      {dialog === "share" && (
        <Dialog title="Share this assessment" onClose={() => setDialog(null)} wide>
          <p>Share a link to this assessment with someone who already has access.</p>
          <p className="muted">
            Copying a link does not change permissions, publish the assessment, or send an invitation.
          </p>
          <div className={styles.shareRows}>
            <div>
              <b>Your CRVA team</b>
              <span>Assessment answers, drafts and version history</span>
            </div>
            <div>
              <b>Reviewers</b>
              <span>Use the reviewer report preview to inspect the saved version.</span>
              <button className="link" onClick={() => form.go("report-reviewer")}>
                Preview reviewer report →
              </button>
            </div>
            <div>
              <b>Public</b>
              <span>Nothing is published. The public report is a local preview.</span>
              <button className="link" onClick={() => form.go("report-public")}>
                Preview public report →
              </button>
            </div>
          </div>
          <div className={styles.actions}>
            <button
              className="secondary"
              onClick={async () => {
                try {
                  await navigator.clipboard.writeText(window.location.href);
                  setCopyState("✓ Link copied");
                } catch {
                  setCopyState("Couldn’t copy automatically. Copy the address from your browser.");
                }
              }}
            >
              Copy link
            </button>
            <button className="primary" onClick={() => setDialog(null)}>
              Done
            </button>
          </div>
          {copyState && (
            <p role="status" className="muted">
              {copyState}
            </p>
          )}
        </Dialog>
      )}
      {dialog === "hiap" && (
        <Dialog title="Send priority risks to HIAP" onClose={() => setDialog(null)} wide>
          <p className="notice">Demo preview · no connection to HIAP is configured. No data has been sent.</p>
          <p>These {priorities.length} priority risks are ready to include in a local handoff file:</p>
          <ol>
            {priorities.map((risk) => (
              <li key={risk.id}>{risk.name}</li>
            ))}
          </ol>
          {!priorities.length && <p>No priority risks selected yet.</p>}
          <div className={styles.actions}>
            <button className="secondary" onClick={() => setDialog(null)}>
              Cancel
            </button>
            <button
              className="primary"
              disabled={!priorities.length}
              onClick={() => {
                saveDownload(
                  JSON.stringify(
                    { title: form.crva.title, version: version.version, priorityRisks: priorities },
                    null,
                    2,
                  ),
                  "application/json",
                  `crva-hiap-version-${version.version}.json`,
                );
                setExportMessage("HIAP handoff downloaded. No data was sent.");
                setDialog(null);
              }}
            >
              Download handoff JSON
            </button>
          </div>
        </Dialog>
      )}
    </div>
  );
}
