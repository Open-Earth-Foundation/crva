"use client";

import { useState } from "react";

import { Dialog } from "@/components/dialog";
import { climateReceptors } from "@domain/climate-model";
import {
  CONTEXT_AREA,
  RIVERTON_TEAM,
  RIVERTON_BOUNDARY,
  contextSectors,
  type TeamMember,
} from "@domain/context-model";
import type { ResultProps } from "@domain/result-view";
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
  resultRiskNames,
  resultText,
} from "@domain/results-model";
import { RIVERTON_POPULATION, isStep, stepNames, type Step } from "@domain/workflow";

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
import { RiskDetail, SourceLabel, YearSwitch, displayNumber } from "./risk-detail";
import { downloadFile } from "@/lib/download";
import { i18n } from "@/i18n";

const translate = i18n.getFixedT(null, "results");

const SECTIONS = [
  ["summary", translate("summary")],
  ["about", translate("about-this-assessment")],
  ["versions", translate("version-history")],
  ["matrix", translate("risk-matrix-2")],
  ["city", translate("city-context")],
  ["population", translate("population-profile")],
  ["priorities", translate("priority-risks")],
  ["climate", translate("climate-today-and-in-2050")],
  ["hazards", translate("hazards-today-and-in-2050")],
  ["groups", translate("impact-on-vulnerable-groups")],
  ["sectors", translate("impact-on-sectors")],
  ["adapt", translate("ability-to-adapt")],
  ["terms", translate("how-terms-were-converted-to-ipcc-terms")],
  ["improve", translate("how-to-improve-this-assessment")],
] as const;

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
    downloadFile(
      kind === "json" ? JSON.stringify(dashboardExport(form, version.version), null, 2) : dashboardCsv(form),
      `crva-version-${version.version}.${kind}`,
      kind === "json" ? "application/json" : "text/csv;charset=utf-8",
    );
    setExportMessage(translate("export-downloaded-for-version", { value1: kind.toUpperCase(), version: version.version }));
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
  const edit = (step: Step, label = translate("review")) => (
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
            aria-label={translate("contents")}
            onClick={() => setDialog("contents")}
          >
            ☷
          </button>
          <div>
            <h1>{form.crva.title} {translate("results")}</h1>
            <p className={styles.small}>
              {translate("based-on")} {form.documents.length} {translate("uploaded-document")}{form.documents.length === 1 ? "" : "s"}{translate("provided-sources-and-your-answers")}
              {Number.isFinite(nextUpdate) ? translate("next-update-recommended-by", { nextUpdate }) : ""}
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
            {translate("share")}
          </button>
          <button className={`secondary ${styles.reportButton}`} onClick={() => form.go("report")}>
            {translate("view-report")}
          </button>
          <button
            className="primary"
            disabled={staleSources || (!progress.ready && form.crva.status !== "ready_to_report")}
            title={!progress.ready ? translate("finish-and-confirm-every-required-item-before-reporting") : undefined}
            onClick={() => form.go("gcom")}
          >
            {translate("report-to-gcom")}
          </button>
          <details className={styles.exportMenu}>
            <summary className="secondary">{translate("download")}</summary>
            <div>
              <button className="link" onClick={() => exports("json")}>
                {translate("assessment-data-json")}
              </button>
              <button className="link" onClick={() => exports("csv")}>
                {translate("levels-and-reasons-csv")}
              </button>
              <button className="link" onClick={() => window.print()}>
                {translate("print-save-pdf")}
              </button>
            </div>
          </details>
        </div>
      </header>
      {(!current || readOnly) && (
        <p className="notice">
          {!current
            ? translate("viewing-saved-version-this-snapshot-is-read-only", { version: version.version })
            : translate("this-version-is-ready-to-report-and-is")}
        </p>
      )}
      {exportMessage && (
        <p className={styles.small} role="status">
          {exportMessage}
        </p>
      )}
      <section className={styles.section} id="results-about">
        <h2>{translate("about-this-assessment")}</h2>
        <dl className={styles.about}>
          {[
            [
              translate("led-by"),
              lead
                ? `${lead.name} · ${lead.occupation}${team.length > 1 ? translate("team-of", { teamCount: team.length }) : ""}`
                : translate("not-provided"),
            ],
            [
              translate("monitoring-and-reporting"),
              monitoring === "same"
                ? translate("same-team-as-the-crva")
                : monitoring === "other"
                  ? translate("a-different-team")
                  : monitoring === "tbd"
                    ? translate("not-decided-yet")
                    : translate("not-provided"),
            ],
            [translate("assessment-area"), resultText(form, `a1.${CONTEXT_AREA}.description`, RIVERTON_BOUNDARY)],
            [translate("time-frame"), translate("today-and-2050-medium-scenario-ssp2-4-5")],
            [
              translate("sources"),
              translate("document-of-essential-sources-covered", { documentsCount: form.documents.length, value2: form.documents.length === 1 ? "" : "s", covered: form.coverage.covered, total: form.coverage.total }),
            ],
            [
              translate("terminology"),
              form.terms.confirmed ? translate("ipcc-terminology-confirmed-by-the-city") : translate("not-confirmed-yet"),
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
          <h2>{translate("version-history")}</h2>
          <span className={styles.small}>{translate("generated-versions-stay-as-they-were-saved")}</span>
        </div>
        <div className={styles.versionList}>
          {form.versions.map((saved, index) => (
            <article className={styles.card} key={saved.version}>
              <div className={styles.sectionHead}>
                <div className={styles.actions}>
                  <b>{translate("version")} {saved.version}</b>
                  {index === 0 && <span className="tag">{translate("current")}</span>}
                  {saved.readyAt && (
                    <span className="tag" data-tone="good">
                      {translate("ready-to-report")}
                    </span>
                  )}
                  {version.version === saved.version && <span className="tag">{translate("viewing")}</span>}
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
                    ? translate("marked-ready-to-report-no-submission-has-been")
                    : translate("generated-assessment-snapshot", { value1: saved.unconfirmed.length ? ` · ${saved.unconfirmed.length} unconfirmed answers, including optional items` : "" })}
                </p>
                <button
                  className="link"
                  disabled={version.version === saved.version}
                  onClick={() => selectVersion(saved.version)}
                >
                  {version.version === saved.version ? translate("selected") : translate("view-version")}
                </button>
              </div>
            </article>
          ))}
        </div>
      </section>
      <section className={styles.overview} aria-label={translate("at-a-glance")}>
        <div className={styles.counts}>
          {[
            [hazards.length, "hazards", translate("across-today-and-2050")],
            [sectors.length, "sectors", translate("in-key-sectors", { value1: contextSectors(form).length })],
            [groups.length, "groups", translate("vulnerable-groups")],
            [priorities.length, translate("priority-risks-2"), translate("from-key-risks", { keyRisksCount: form.keyRisks.length })],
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
            <span className={styles.kicker}>{translate("gcom-reporting")}</span>
            <b>{staleSources ? translate("generate-a-new-version") : progress.ready ? translate("ready-to-report-2") : translate("not-ready-yet")}</b>
            <p className={styles.small}>
              {staleSources ? translate("source-documents-changed-or-could-not-be-verified") : progress.ready
                ? translate("core-inputs-are-complete-and-confirmed-review-the")
                : translate("required-steps-and-answer-confirmations-need-attention-you", { missingCount: progress.missing.length, unconfirmedCount: progress.unconfirmed.length })}
            </p>
            <button
              className="secondary"
              disabled={staleSources || (readOnly && !progress.ready)}
              onClick={() => form.go(progress.ready ? "gcom" : "review")}
            >
              {progress.ready ? translate("report-to-gcom") : translate("see-whats-missing")}
            </button>
          </article>
          <article className={styles.card}>
            <span className={styles.kicker}>{translate("c40-guideline")}</span>
            <b>
              {addedSupporting} {translate("of")} {supporting.length} {translate("tracked-supporting-inputs")}
            </b>
            <p className={styles.small}>
              {translate("supporting-and-context-inputs-strengthen-the-written-assessment")}
            </p>
            <button className="secondary" onClick={() => jump("improve")}>
              {translate("see-whats-missing-2")}
            </button>
          </article>
          <article className={styles.card}>
            <span className={styles.kicker}>{translate("next-module")}</span>
            <b>{translate("prioritise-actions")}</b>
            <p className={styles.small}>
              {translate("prepare-your")} {priorities.length} {translate("priority-risks-for-the-high-impact-action-prioritizer")}
            </p>
            <button className="secondary" onClick={() => setDialog("hiap")}>
              {translate("open-hiap")}
            </button>
          </article>
        </div>
      </section>
      <section className={styles.section} id="results-matrix">
        <div className={styles.sectionHead}>
          <h2>{translate("risk-matrix-2")}</h2>
          <YearSwitch future={futureMatrix} onChange={setFutureMatrix} label={translate("risk-matrix-2")} />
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
        <h2>{translate("city-context")}</h2>
        <div className={styles.card}>
          <span className={styles.kicker}>{translate("population")}</span>
          <p>
            <b>{displayNumber(RIVERTON_POPULATION, translate("people"))}</b> {translate("census-2022-provided-by-oef")}
          </p>
          <p className={styles.small}>
            {translate("women")} {displayNumber(gender.women, "%")} {translate("men")} {displayNumber(gender.men, "%")}
          </p>
          <p className={styles.small}>
            {translate("life-expectancy")} {displayNumber(life.average, translate("years"))} {translate("women-2")} {displayNumber(life.women)}{translate("men-2")}{" "}
            {displayNumber(life.men)})
          </p>
          <SourceLabel form={form} name={`a22.${CONTEXT_AREA}.gender`} />
        </div>
        <div className={styles.card}>
          <span className={styles.kicker}>
            {sectors.length} {translate("sectors-2")} {contextSectors(form).length} {translate("key-sectors")}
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
          {!sectors.length && <p className={styles.small}>{translate("no-sectors-selected")}</p>}
        </div>
        <div className={styles.card}>
          <span className={styles.kicker}>{translate("vulnerable-groups-2")} {groups.length}</span>
          {groups.map((group) => (
            <p key={group.id} className={styles.small}>
              {group.label}
            </p>
          ))}
          {!groups.length && <p className={styles.small}>{translate("no-vulnerable-groups-selected")}</p>}
        </div>
      </section>
      <section className={styles.section} id="results-population">
        <h2>{translate("population-profile")}</h2>
        <div className={styles.twoColumns}>
          <div className={styles.card}>
            <h3>{translate("gender")}</h3>
            <GenderChart
              data={[
                { label: translate("women"), value: resultNumber(gender.women) },
                { label: translate("men-3"), value: resultNumber(gender.men) },
                {
                  label: translate("other"),
                  value: resultNumber(gender.otherOrNotReported),
                  displayValue: resultBoundedValue(gender.otherOrNotReported),
                },
              ]}
            />
          </div>
          <div className={styles.card}>
            <h3>{translate("life-expectancy-2")}</h3>
            <BarChart
              label={translate("life-expectancy-in-years")}
              unit=" years"
              data={[
                { label: translate("women"), value: resultNumber(life.women) },
                { label: translate("men-3"), value: resultNumber(life.men) },
              ]}
            />
          </div>
        </div>
        <div className={styles.card}>
          <div className={styles.sectionHead}>
            <h3>{translate("age")}</h3>
            <span className={styles.small}>{age.year ? translate("census-year", { year: age.year }) : translate("year-not-provided")}</span>
          </div>
          <BarChart
            label={translate("age-profile-share-of-residents-in-each-age")}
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
                translate("of-residents"),
              )}
            </p>
          )}
        </div>
      </section>
      <section className={styles.section} id="results-priorities">
        <h2>{translate("priority-risks")}</h2>
        <div className={styles.tableScroll}>
          <table>
            <thead>
              <tr>
                <th>#</th>
                <th>{translate("risk")}</th>
                <th>{translate("today-2")}</th>
                <th>{translate("in-2050-2")}</th>
                <th>{translate("why-it-matters")}</th>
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
                    <td>{resultText(form, `e2.${risk.id}.why_it_matters`, translate("no-reason-given"))}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
        {!priorities.length && (
          <p className={styles.empty}>{translate("no-priority-risks-selected-choose-and-order-them")}</p>
        )}
      </section>
      <section className={styles.section} id="results-climate">
        <div className={styles.sectionHead}>
          <h2>{translate("climate-today-and-in-2050")}</h2>
          <span className={styles.small}>{translate("low-medium-and-high-scenarios")}</span>
        </div>
        <div className={styles.twoColumns}>
          <div className={styles.card}>
            <span className={styles.kicker}>{translate("temperature")}</span>
            <p>
              <b>{displayNumber(form.value(`b11.${CONTEXT_AREA}.temperature_average`, null), " °C")}</b>{" "}
              <span className={styles.small}>{translate("yearly-average-today")}</span>
            </p>
            <BarChart
              label={translate("very-hot-days-a-year-today-and-in")}
              unit=""
              data={[
                { label: translate("today-2"), value: resultFigure(form, `b21.${CONTEXT_AREA}.very_hot_days_today`) },
                ...["low", "medium", "high"].map((scenario) => ({
                  label: scenario[0].toUpperCase() + scenario.slice(1),
                  value: resultFigure(form, `b21.${scenario}.very_hot_days`),
                })),
              ]}
            />
            <p className={styles.small}>{translate("very-hot-days-a-year-2050-by-scenario")}</p>
            <SourceLabel form={form} name="b21.medium.temperature_change" />
          </div>
          <div className={styles.card}>
            <span className={styles.kicker}>{translate("rainfall")}</span>
            <p>
              <b>{displayNumber(form.value(`b11.${CONTEXT_AREA}.rainfall_year`, null), translate("mm"))}</b>{" "}
              <span className={styles.small}>{translate("a-year-today")}</span>
            </p>
            <BarChart
              label={translate("change-in-yearly-rainfall-by-2050-by-scenario")}
              unit="%"
              data={["low", "medium", "high"].map((scenario) => ({
                label: scenario[0].toUpperCase() + scenario.slice(1),
                value: resultFigure(form, `b21.${scenario}.rainfall_change`),
              }))}
            />
            <p className={styles.small}>{translate("change-in-yearly-rain-by-2050-by-scenario")}</p>
            <SourceLabel form={form} name="b21.medium.rainfall_change" />
          </div>
        </div>
      </section>
      <section className={styles.section} id="results-hazards">
        <div className={styles.sectionHead}>
          <h2>{translate("hazards-today-and-in-2050")}</h2>
          <span className={styles.small}>{translate("levels-set-by-the-city")}</span>
        </div>
        <HazardSummary form={form} />
      </section>
      {[
        [false, "groups", translate("impact-on-vulnerable-groups"), futureGroups, setFutureGroups],
        [true, "sectors", translate("impact-on-sectors"), futureSectors, setFutureSectors],
      ].map(([isSectors, id, title, future, change]) => (
        <section className={styles.section} key={String(id)} id={`results-${id}`}>
          <div className={styles.sectionHead}>
            <h2>{String(title)}</h2>
            <div className={styles.actions}>
              <span className={styles.small}>{translate("impact-level-set-by-the-city")}</span>
              <YearSwitch
                future={future as boolean}
                onChange={change as (future: boolean) => void}
                label={String(title)}
              />
            </div>
          </div>
          <ImpactHeatmap form={form} sectors={isSectors as boolean} future={future as boolean} />
          <p className={styles.small}>
            {future ? "" : translate("higher-by-2050")}{translate("low-confidence-n-a-left-out-of-the")}
          </p>
        </section>
      ))}
      <section className={styles.section} id="results-adapt">
        <h2>{translate("ability-to-adapt")}</h2>
        <div className={styles.twoColumns}>
          {(["helps", "holds"] as const).map((effect) => (
            <div className={styles.card} key={effect}>
              <div className={styles.sectionHead}>
                <h3>{effect === "helps" ? translate("helps-the-city-adapt") : translate("holds-the-city-back")}</h3>
                <span className={styles.small}>
                  {effect === "helps" ? translate("helps") : translate("holds-back")} {translate("by-strength")}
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
                        label={translate("strength", { name: factor.name })}
                      />
                      <span className={styles.small}>
                        {resultLevelLabel(form, form.levels[`d1.${factor.id}.strength`]?.value)}
                      </span>
                    </div>
                    <p>{resultText(form, `d1.${factor.id}.description`, translate("no-description-given"))}</p>
                    <SourceLabel form={form} name={`d1.${factor.id}.description`} />
                  </article>
                ))}
              {!form.adaptiveFactors.some((factor) => factor.effect === effect) && (
                <p className={styles.empty}>{translate("no-factors-added")}</p>
              )}
            </div>
          ))}
        </div>
        <div className={styles.card}>
          <span className={styles.kicker}>{translate("by-category")}</span>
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
                  <p className={styles.small}>{translate("no-factors-added-2")}</p>
                )}
              </div>
            ))}
          </div>
        </div>
      </section>
      {notApplicable.length > 0 && (
        <section className={styles.section}>
          <h2>{translate("not-applicable-2")}</h2>
          <p className={styles.small}>
            {notApplicable.length} {translate("data-points-are-left-out-of-the-matrix")}
          </p>
          <ul>
            {notApplicable.map(([key, level]) => (
              <li key={key}>
                <code>{key}</code> · {level.naReason || translate("no-reason-given")}
              </li>
            ))}
          </ul>
        </section>
      )}
      <section className={styles.section} id="results-terms">
        <details className={styles.improvement}>
          <summary>
            <h2>{translate("how-terms-were-converted-to-ipcc-terms")}</h2>
            <span className={styles.small}>
              {form.terms.mappings.length} {translate("terms")}{" "}
              {form.terms.confirmed ? translate("confirmed-by-the-city") : translate("confirmation-pending")}
            </span>
          </summary>
          <div className={styles.improvementBody}>
            <p className={styles.small}>
              {translate("the-assessment-keeps-the-original-wording-and-its")}
            </p>
            <div className={styles.tableScroll}>
              <table>
                <thead>
                  <tr>
                    <th>{translate("term-in-your-sources")}</th>
                    <th>{translate("where-it-appears")}</th>
                    <th>{translate("ipcc-term")}</th>
                    <th>{translate("kind")}</th>
                    <th>{translate("status")}</th>
                  </tr>
                </thead>
                <tbody>
                  {form.terms.mappings.map((mapping, index) => (
                    <tr key={`${mapping.term}-${index}`}>
                      <td>{mapping.term}</td>
                      <td>
                        {form.documents.find((document) => document.documentId === mapping.where.documentId)
                          ?.details.title ||
                          (mapping.where.documentId ? translate("source-document") : translate("added-by-the-city"))}
                        {mapping.where.page ? ` · p. ${mapping.where.page}` : ""}
                      </td>
                      <td>
                        {form.taxonomy.ipccTerms.find((term) => term.id === mapping.ipccTerm)?.label ||
                          mapping.ipccTerm ||
                          translate("needs-your-choice")}
                      </td>
                      <td>{mapping.kind === "riskConcept" ? translate("risk-concept") : translate("hazard-type")}</td>
                      <td>{form.terms.confirmed && mapping.ipccTerm ? translate("confirmed") : translate("review-needed")}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </details>
      </section>
      <section className={styles.section} id="results-improve">
        <h2>{translate("how-to-improve-this-assessment")}</h2>
        <p className="notice">
          {progress.ready
            ? translate("core-inputs-are-complete-and-confirmed-supporting-and")
            : translate("complete-and-confirm-required-inputs-before-marking-the")}
          {readOnly
            ? translate("open-the-current-editable-assessment-to-make-changes")
            : translate("add-missing-inputs-at-any-time-then-generate")}
        </p>
        {lowConfidence.length > 0 && (
          <details className={styles.improvement} open>
            <summary>
              <b>{translate("answers-with-low-confidence")}</b>
              <span>{lowConfidence.length} {translate("to-review")}</span>
            </summary>
            <ul className={styles.improvementList}>
              {lowConfidence.map(([key]) => (
                <li key={key}>
                  <code>{key}</code>
                  <span className="tag" data-tone="warn">
                    {translate("low-confidence")}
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
                {part.done} {translate("of")} {part.total} {translate("core-steps-done")}
              </span>
            </summary>
            <ul className={styles.improvementList}>
              {part.steps.map((step) => (
                <li key={step}>
                  <code>{step.toUpperCase().replace(/^([A-Z])(\d)(\d)$/, "$1$2.$3")}</code>
                  <span>{stepNames[step]}</span>
                  {progress.complete.includes(step) ? (
                    <span className="tag" data-tone="good">
                      {translate("added")}
                    </span>
                  ) : (
                    <span className="tag" data-tone="warn">
                      {translate("missing")}
                    </span>
                  )}
                  {edit(step, progress.complete.includes(step) ? translate("review") : translate("add"))}
                </li>
              ))}
              {supporting
                .filter((item) => item.step.startsWith(part.id.toLowerCase()))
                .map((item) => (
                  <li key={item.title}>
                    <span>{item.title}</span>
                    <span className="tag">{translate("supporting")}</span>
                    {item.added ? (
                      <span className="tag" data-tone="good">
                        {translate("added")}
                      </span>
                    ) : (
                      edit(item.step, translate("add"))
                    )}
                  </li>
                ))}
            </ul>
          </details>
        ))}
        <details className={styles.improvement}>
          <summary>
            <b>{translate("across-the-assessment")}</b>
            <span>{form.coverage.total - form.coverage.covered} {translate("source-gaps")}</span>
          </summary>
          <ul className={styles.improvementList}>
            <li>
              <span>{translate("essential-source-coverage")}</span>
              <span>
                {form.coverage.covered} {translate("of")} {form.coverage.total} {translate("covered")}
              </span>
              <button className="link" disabled={readOnly} onClick={() => form.go("sources")}>
                {translate("review-sources")}
              </button>
            </li>
            <li>
              <span>{translate("ipcc-terminology")}</span>
              <span>{form.terms.confirmed ? translate("confirmed-2") : translate("not-confirmed")}</span>
              {edit("a1")}
            </li>
          </ul>
        </details>
      </section>
      {dialog === "contents" && (
        <Dialog title={translate("contents")} onClose={() => setDialog(null)} className={styles.contentsDialog}>
          <nav className={styles.contents} aria-label={translate("dashboard-contents")}>
            {SECTIONS.map(([id, title]) => (
              <button className="link" key={id} onClick={() => jump(id)}>
                {title}
              </button>
            ))}
          </nav>
        </Dialog>
      )}
      {dialog === "share" && (
        <Dialog title={translate("share-this-assessment")} onClose={() => setDialog(null)} wide>
          <p>{translate("share-a-link-to-this-assessment-with-someone")}</p>
          <p className="muted">
            {translate("copying-a-link-does-not-change-permissions-publish")}
          </p>
          <div className={styles.shareRows}>
            <div>
              <b>{translate("your-crva-team")}</b>
              <span>{translate("assessment-answers-drafts-and-version-history")}</span>
            </div>
            <div>
              <b>{translate("reviewers")}</b>
              <span>{translate("use-the-reviewer-report-preview-to-inspect-the")}</span>
              <button className="link" onClick={() => form.go("report-reviewer")}>
                {translate("preview-reviewer-report")}
              </button>
            </div>
            <div>
              <b>{translate("public")}</b>
              <span>{translate("nothing-is-published-the-public-report-is-a")}</span>
              <button className="link" onClick={() => form.go("report-public")}>
                {translate("preview-public-report")}
              </button>
            </div>
          </div>
          <div className={styles.actions}>
            <button
              className="secondary"
              onClick={async () => {
                try {
                  await navigator.clipboard.writeText(window.location.href);
                  setCopyState(translate("link-copied"));
                } catch {
                  setCopyState(translate("couldnt-copy-automatically-copy-the-address-from-your"));
                }
              }}
            >
              {translate("copy-link")}
            </button>
            <button className="primary" onClick={() => setDialog(null)}>
              {translate("done")}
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
        <Dialog title={translate("send-priority-risks-to-hiap")} onClose={() => setDialog(null)} wide>
          <p className="notice">{translate("demo-preview-no-connection-to-hiap-is-configured")}</p>
          <p>{translate("these")} {priorities.length} {translate("priority-risks-are-ready-to-include-in-a")}</p>
          <ol>
            {priorities.map((risk) => (
              <li key={risk.id}>{risk.name}</li>
            ))}
          </ol>
          {!priorities.length && <p>{translate("no-priority-risks-selected-yet")}</p>}
          <div className={styles.actions}>
            <button className="secondary" onClick={() => setDialog(null)}>
              {translate("cancel")}
            </button>
            <button
              className="primary"
              disabled={!priorities.length}
              onClick={() => {
                downloadFile(
                  JSON.stringify(
                    { title: form.crva.title, version: version.version, priorityRisks: priorities },
                    null,
                    2,
                  ),
                  `crva-hiap-version-${version.version}.json`,
                  "application/json",
                );
                setExportMessage(translate("hiap-handoff-downloaded-no-data-was-sent"));
                setDialog(null);
              }}
            >
              {translate("download-handoff-json")}
            </button>
          </div>
        </Dialog>
      )}
    </div>
  );
}
