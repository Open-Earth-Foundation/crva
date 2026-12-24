"use client";

import { Alert, Badge, Button, Card, Table, IconButton, Icon as GdsIcon } from "@open-earth-foundation/gds-react";
import { useState } from "react";

import { Dialog } from "@/components/dialog";
import { climateReceptors } from "@domain/climate-model";
import { contextSectors, type TeamMember } from "@domain/context-model";
import type { ResultProps } from "@domain/result-view";
import {
  climateSeries, dashboardHazards, dashboardRiskEntries, dashboardSupporting, hiapHandoff,
  resultBoundedValue, resultLevelLabel, resultLevelRank, resultNumber, resultRiskNames, resultText,
} from "@domain/results-model";
import { areaKey, isStep, stepName, type Step } from "@domain/workflow";

import { BarChart, GenderChart, HazardSummary, ImpactHeatmap, LevelMeter, LevelPill, RiskMatrix } from "./charts";
import styles from "./results.module.css";
import { SourceUpdateNotice } from "./source-update-notice";
import { RiskDetail, SourceLabel, YearSwitch, useDisplayNumber } from "./risk-detail";
import { downloadJson } from "@/lib/download";
import { downloadResults } from "../report/download";
import { useTranslation } from "react-i18next";

const SECTIONS = [
  ["summary", "summary"], ["about", "about-this-assessment"], ["versions", "version-history"],
  ["matrix", "risk-matrix-2"], ["city", "city-context"], ["population", "population-profile"],
  ["priorities", "priority-risks"], ["climate", "climate-today-and-in-2050"],
  ["hazards", "hazards-today-and-in-2050"], ["groups", "impact-on-vulnerable-groups"],
  ["sectors", "impact-on-sectors"], ["adapt", "ability-to-adapt"],
  ["terms", "how-terms-were-converted-to-ipcc-terms"], ["improve", "how-to-improve-this-assessment"],
] as const;

export function Dashboard(props: ResultProps) {
  const { t } = useTranslation("results");
  const displayNumber = useDisplayNumber();
  const { form, progress, version, current, selectVersion, changed } = props;
  const outdated = current && (!changed || changed.length > 0);
  const [dialog, setDialog] = useState<"contents" | "share" | "hiap" | null>(null);
  const [futureMatrix, setFutureMatrix] = useState(false);
  const [futureGroups, setFutureGroups] = useState(false);
  const [futureSectors, setFutureSectors] = useState(false);
  const [selectedRiskId, setSelectedRiskId] = useState("");
  const [chartSelection, setChartSelection] = useState("");
  const [copyState, setCopyState] = useState("");
  const [exportMessage, setExportMessage] = useState("");
  const risks = dashboardRiskEntries(form, false);
  const selected = risks.some((entry) => entry.risk.id === selectedRiskId) ? selectedRiskId : (risks[0]?.risk.id ?? "");
  const priorities = form.priorityRiskIds.map(id => form.keyRisks.find(risk => risk.id === id)).filter(risk => !!risk);
  const hazards = dashboardHazards(form), groups = climateReceptors(form, false), sectors = climateReceptors(form, true);
  const supporting = dashboardSupporting(form);
  const addedSupporting = supporting.filter((item) => item.added).length;
  const readOnly = !current || form.crva.status === "ready_to_report" || !!version.readyAt;
  const lowConfidence = Object.entries(form.levels).filter(([, level]) => level.confidence === "low" && level.value !== "N/A");
  const notApplicable = Object.entries(form.levels).filter(([, level]) => level.value === "N/A");
  const { heat, rain } = climateSeries(form, t("today-2"));
  const team = form.value<TeamMember[]>(areaKey(form, "a1", "team"), []);
  const lead = [team[0]?.name, team[0]?.occupation].filter(Boolean).join(" · ");
  const monitoring = resultText(form, areaKey(form, "a1", "monitoring_team"), "same");
  const gender = form.value<Record<string, unknown>>(areaKey(form, "a22", "gender"), {});
  const age = form.value<{ bands?: { band: string; percent: unknown }[]; year?: unknown }>(areaKey(form, "a22", "age_profile"), {});
  const life = form.value<Record<string, unknown>>(areaKey(form, "a22", "life_expectancy"), {});
  const { population } = form.city;
  const nextUpdate = new Date(version.createdAt).getFullYear() + 5;
  const exports = (kind: "json" | "csv") => {
    downloadResults(form, version.version, kind);
    setExportMessage(t("export-downloaded-for-version", { value1: kind.toUpperCase(), version: version.version }));
  };
  const jump = (id: string) => {
    setDialog(null);
    window.setTimeout(() => {
      const behavior = window.matchMedia("(prefers-reduced-motion: reduce)").matches ? "instant" : "smooth";
      document.getElementById(`results-${id}`)?.scrollIntoView({ behavior, block: "start" });
    }, 0);
  };
  const edit = (step: Step, label = t("review")) => (
    <Button type="button" variant="tertiary" size="sm" disabled={readOnly} onClick={() => form.go(step)}>{label}</Button>
  );

  return (
    <div className={styles.dashboard} id="results-summary">
      <SourceUpdateNotice {...props} />
      <header className={styles.dashboardHead}>
        <div className={styles.titleRow}>
          <IconButton variant="secondary" aria-label={t("contents")} onClick={() => setDialog("contents")}>
            <GdsIcon name="grid" />
          </IconButton>
          <div>
            <h1>{form.crva.title} {t("results")}</h1>
            <p className={styles.small}>
              {t("based-on-documents", { count: form.documents.length })}
              {Number.isFinite(nextUpdate) ? t("next-update-recommended-by", { nextUpdate }) : ""}
            </p>
          </div>
        </div>
        <div className={styles.actions}>
          <Button variant="secondary" onClick={() => { setCopyState(""); setDialog("share"); }}>{t("share")}</Button>
          <Button variant="secondary" onClick={() => form.go("report")}>{t("view-report")}</Button>
          <Button variant="primary" disabled={outdated || (!progress.ready && form.crva.status !== "ready_to_report")}
            title={!progress.ready ? t("finish-and-confirm-every-required-item-before-reporting") : undefined}
            onClick={() => form.go("gcom")}>
            {t("report-to-gcom")}
          </Button>
          <details className={styles.exportMenu}>
            <summary className="button-look">{t("download")}</summary>
            <div>
              <Button variant="tertiary" size="sm" onClick={() => exports("json")}>{t("assessment-data-json")}</Button>
              <Button variant="tertiary" size="sm" onClick={() => exports("csv")}>{t("levels-and-reasons-csv")}</Button>
              <Button variant="tertiary" size="sm" onClick={() => window.print()}>{t("print-save-pdf")}</Button>
            </div>
          </details>
        </div>
      </header>
      {(!current || readOnly) && (
        <Alert kind="warning" role="note" title={!current
            ? t("viewing-saved-version-this-snapshot-is-read-only", { version: version.version })
            : t("this-version-is-ready-to-report-and-is")} />
      )}
      {exportMessage && (<p className={styles.small} role="status">{exportMessage}</p>)}
      <section className={styles.section} id="results-about">
        <h2>{t("about-this-assessment")}</h2>
        <dl className={styles.about}>
          {[
            [
              t("led-by"),
              lead ? `${lead}${team.length > 1 ? t("team-of", { teamCount: team.length }) : ""}` : t("not-provided"),
            ],
            [
              t("monitoring-and-reporting"),
              monitoring === "same"
                ? t("same-team-as-the-crva")
                : monitoring === "other" ? t("a-different-team") : monitoring === "tbd" ? t("not-decided-yet") : t("not-provided"),
            ],
            [t("assessment-area"), resultText(form, areaKey(form, "a1", "description")) || t("not-provided")],
            [t("time-frame"), t("today-and-2050-medium-scenario-ssp2-4-5")],
            [
              t("sources"),
              t("documents-and-essential-sources-covered", { count: form.documents.length, covered: form.coverage.covered, total: form.coverage.total }),
            ],
            [t("terminology"), form.terms.confirmed ? t("ipcc-terminology-confirmed-by-the-city") : t("not-confirmed-yet")],
          ].map(([label, text]) => (<div key={label}><dt>{label}</dt><dd>{text}</dd></div>))}
        </dl>
      </section>
      <section className={styles.section} id="results-versions">
        <div className={styles.sectionHead}>
          <h2>{t("version-history")}</h2>
          <span className={styles.small}>{t("generated-versions-stay-as-they-were-saved")}</span>
        </div>
        <div className={styles.versionList}>
          {form.versions.map((saved, index) => (
            <article key={saved.version}><Card><div className="stack">
              <div className={styles.sectionHead}>
                <div className={styles.actions}>
                  <b>{t("version")} {saved.version}</b>
                  {index === 0 && <Badge>{t("current")}</Badge>}
                  {saved.readyAt && (<Badge kind="good">{t("ready-to-report")}</Badge>)}
                  {version.version === saved.version && <Badge>{t("viewing")}</Badge>}
                </div>
                <span className={styles.small}>
                  {new Date(saved.createdAt).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" })}
                </span>
              </div>
              <div className={styles.sectionHead}>
                <p className={styles.small}>
                  {saved.readyAt
                    ? t("marked-ready-to-report-no-submission-has-been")
                    : t("generated-assessment-snapshot", { value1: saved.unconfirmed.length ? t("unconfirmed-answers", { count: saved.unconfirmed.length }) : "" })}
                </p>
                <Button variant="tertiary" size="sm" disabled={version.version === saved.version} onClick={() => selectVersion(saved.version)}>
                  {version.version === saved.version ? t("selected") : t("view-version")}
                </Button>
              </div>
            </div></Card></article>
          ))}
        </div>
      </section>
      <section className={styles.overview} aria-label={t("at-a-glance")}>
        <div className={styles.counts}>
          {[
            [hazards.length, t("hazards"), t("across-today-and-2050")],
            [sectors.length, t("sectors"), t("in-key-sectors", { value1: contextSectors(form).length })],
            [groups.length, t("groups"), t("vulnerable-groups")],
            [priorities.length, t("priority-risks-2"), t("from-key-risks", { keyRisksCount: form.keyRisks.length })],
          ].map(([count, label, caption]) => (
            <Card key={label}><div className={`stack ${styles.count}`}>
              <strong className={styles.big}>{count}</strong>
              <b>{label}</b>
              <span className={styles.small}>{caption}</span>
            </div></Card>
          ))}
        </div>
        <div className={styles.readiness}>
          <Card><div className={`stack ${styles.action}`}>
            <span className={styles.kicker}>{t("gcom-reporting")}</span>
            <b>{outdated ? t("generate-a-new-version") : progress.ready ? t("ready-to-report-2") : t("not-ready-yet")}</b>
            <p className={styles.small}>
              {outdated ? t("answers-or-sources-changed-or-could-not-be") : progress.ready
                ? t("core-inputs-are-complete-and-confirmed-review-the")
                : t("required-steps-and-answer-confirmations-need-attention-you", { missingCount: progress.missing.length, unconfirmedCount: progress.unconfirmed.length })}
            </p>
            <Button variant="secondary" disabled={outdated || (readOnly && !progress.ready)}
              onClick={() => form.go(progress.ready ? "gcom" : "review")}>
              {progress.ready ? t("report-to-gcom") : t("see-whats-missing")}
            </Button>
          </div></Card>
          <Card><div className={`stack ${styles.action}`}>
            <span className={styles.kicker}>{t("c40-guideline")}</span>
            <b>{addedSupporting} {t("of")} {supporting.length} {t("tracked-supporting-inputs")}</b>
            <p className={styles.small}>{t("supporting-and-context-inputs-strengthen-the-written-assessment")}</p>
            <Button variant="secondary" onClick={() => jump("improve")}>{t("see-whats-missing-2")}</Button>
          </div></Card>
          <Card><div className={`stack ${styles.action}`}>
            <span className={styles.kicker}>{t("next-module")}</span>
            <b>{t("prioritise-actions")}</b>
            <p className={styles.small}>
              {t("prepare-your")} {priorities.length} {t("priority-risks-for-the-high-impact-action-prioritizer")}
            </p>
            <Button variant="secondary" onClick={() => setDialog("hiap")}>{t("open-hiap")}</Button>
          </div></Card>
        </div>
      </section>
      <section className={styles.section} id="results-matrix">
        <div className={styles.sectionHead}>
          <h2>{t("risk-matrix-2")}</h2>
          <YearSwitch future={futureMatrix} onChange={setFutureMatrix} label={t("risk-matrix-2")} />
        </div>
        <div className={styles.matrixPair}>
          <Card><div className="stack">
            <RiskMatrix form={form} future={futureMatrix} selectedId={selected} onSelect={setSelectedRiskId} />
          </div></Card>
          <Card><div className="stack"><RiskDetail form={form} selectedId={selected} future={futureMatrix} /></div></Card>
        </div>
      </section>
      <section className={styles.section} id="results-city">
        <h2>{t("city-context")}</h2>
        <Card><div className="stack">
          <span className={styles.kicker}>{t("population")}</span>
          <p><b>{displayNumber(population?.value, t("people"))}</b> {population && (population.year ? t("census-provided-by-oef", { year: population.year }) : t("provided-by-oef"))}</p>
          <p className={styles.small}>{t("women")} {displayNumber(gender.women, "%")} {t("men")} {displayNumber(gender.men, "%")}</p>
          <p className={styles.small}>
            {t("life-expectancy")} {displayNumber(life.average, t("years"))} {t("women-2")} {displayNumber(life.women)}{t("men-2")}{" "}
            {displayNumber(life.men)})
          </p>
          <SourceLabel form={form} name={areaKey(form, "a22", "gender")} />
        </div></Card>
        <Card><div className="stack">
          <span className={styles.kicker}>{sectors.length} {t("sectors-2")} {contextSectors(form).length} {t("key-sectors")}</span>
          {contextSectors(form).map((selected) => (
            <p className={styles.small} key={selected.keySector}>
              <b>
                {form.taxonomy.keySectors.find((sector) => sector.id === selected.keySector)?.label ?? selected.keySector}
                :
              </b>{" "}
              {selected.subSectors.map((id) => sectors.find((sector) => sector.id === id)?.label ?? id).join(" · ")}
            </p>
          ))}
          {!sectors.length && <p className={styles.small}>{t("no-sectors-selected")}</p>}
        </div></Card>
        <Card><div className="stack">
          <span className={styles.kicker}>{t("vulnerable-groups-2")} {groups.length}</span>
          {groups.map((group) => (<p key={group.id} className={styles.small}>{group.label}</p>))}
          {!groups.length && <p className={styles.small}>{t("no-vulnerable-groups-selected")}</p>}
        </div></Card>
      </section>
      <section className={styles.section} id="results-population">
        <h2>{t("population-profile")}</h2>
        <div className={styles.twoColumns}>
          <Card><div className="stack">
            <h3>{t("gender")}</h3>
            <GenderChart data={[
                { label: t("women"), value: resultNumber(gender.women) },
                { label: t("men-3"), value: resultNumber(gender.men) },
                {
                  label: t("other"), value: resultNumber(gender.otherOrNotReported),
                  displayValue: resultBoundedValue(gender.otherOrNotReported),
                }]} />
          </div></Card>
          <Card><div className="stack">
            <h3>{t("life-expectancy-2")}</h3>
            <BarChart label={t("life-expectancy-in-years")} unit={t("years")}
              data={[{ label: t("women"), value: resultNumber(life.women) }, { label: t("men-3"), value: resultNumber(life.men) }]}
            />
          </div></Card>
        </div>
        <Card><div className="stack">
          <div className={styles.sectionHead}>
            <h3>{t("age")}</h3>
            <span className={styles.small}>{age.year ? t("census-year", { year: age.year }) : t("year-not-provided")}</span>
          </div>
          <BarChart label={t("age-profile-share-of-residents-in-each-age")} unit="%" selected={chartSelection}
            onSelect={setChartSelection}
            data={(age.bands ?? []).map((band) => ({ label: band.band, value: resultNumber(band.percent) }))} />
          {chartSelection && (
            <p role="status" className={styles.small}>
              {chartSelection}:{" "}
              {displayNumber(age.bands?.find((band) => band.band === chartSelection)?.percent, t("of-residents"))}
            </p>
          )}
        </div></Card>
      </section>
      <section className={styles.section} id="results-priorities">
        <h2>{t("priority-risks")}</h2>
        <div className={styles.tableScroll}>
          <Table.Root>
            <Table.Head>
              <Table.Row><Table.HeaderCell>#</Table.HeaderCell><Table.HeaderCell>{t("risk")}</Table.HeaderCell><Table.HeaderCell>{t("today-2")}</Table.HeaderCell><Table.HeaderCell>{t("in-2050-2")}</Table.HeaderCell><Table.HeaderCell>{t("why-it-matters")}</Table.HeaderCell></Table.Row>
            </Table.Head>
            <Table.Body>
              {priorities.map((risk, index) => {
                const names = resultRiskNames(form, risk);
                return (
                  <Table.Row key={risk.id}>
                    <Table.Cell>{index + 1}</Table.Cell>
                    <Table.Cell><b>{risk.name}</b><div className={styles.small}>{names.hazard} → {names.receptors.join(" · ")}</div></Table.Cell>
                    <Table.Cell><LevelPill form={form} value={form.levels[`e1.${risk.id}.today`]?.value} /></Table.Cell>
                    <Table.Cell><LevelPill form={form} value={form.levels[`e1.${risk.id}.in_2050`]?.value} /></Table.Cell>
                    <Table.Cell>{resultText(form, `e2.${risk.id}.why_it_matters`, t("no-reason-given"))}</Table.Cell>
                  </Table.Row>
                );
              })}
            </Table.Body>
          </Table.Root>
        </div>
        {!priorities.length && (<p className={styles.empty}>{t("no-priority-risks-selected-choose-and-order-them")}</p>)}
      </section>
      <section className={styles.section} id="results-climate">
        <div className={styles.sectionHead}>
          <h2>{t("climate-today-and-in-2050")}</h2>
          <span className={styles.small}>{t("low-medium-and-high-scenarios")}</span>
        </div>
        <div className={styles.twoColumns}>
          <Card><div className="stack">
            <span className={styles.kicker}>{t("temperature")}</span>
            <p>
              <b>{displayNumber(form.value(areaKey(form, "b11", "temperature_average"), null), " °C")}</b>{" "}
              <span className={styles.small}>{t("yearly-average-today")}</span>
            </p>
            <BarChart label={t("very-hot-days-a-year-today-and-in")} data={heat} />
            <p className={styles.small}>{t("very-hot-days-a-year-2050-by-scenario")}</p>
            <SourceLabel form={form} name="b21.medium.temperature_change" />
          </div></Card>
          <Card><div className="stack">
            <span className={styles.kicker}>{t("rainfall")}</span>
            <p>
              <b>{displayNumber(form.value(areaKey(form, "b11", "rainfall_year"), null), t("mm"))}</b>{" "}
              <span className={styles.small}>{t("a-year-today")}</span>
            </p>
            <BarChart label={t("change-in-yearly-rainfall-by-2050-by-scenario")} unit="%" data={rain} />
            <p className={styles.small}>{t("change-in-yearly-rain-by-2050-by-scenario")}</p>
            <SourceLabel form={form} name="b21.medium.rainfall_change" />
          </div></Card>
        </div>
      </section>
      <section className={styles.section} id="results-hazards">
        <div className={styles.sectionHead}>
          <h2>{t("hazards-today-and-in-2050")}</h2>
          <span className={styles.small}>{t("levels-set-by-the-city")}</span>
        </div>
        <HazardSummary form={form} />
      </section>
      {([
        [false, "groups", t("impact-on-vulnerable-groups"), futureGroups, setFutureGroups],
        [true, "sectors", t("impact-on-sectors"), futureSectors, setFutureSectors],
      ] as const).map(([isSectors, id, title, future, change]) => (
        <section className={styles.section} key={id} id={`results-${id}`}>
          <div className={styles.sectionHead}>
            <h2>{title}</h2>
            <div className={styles.actions}>
              <span className={styles.small}>{t("impact-level-set-by-the-city")}</span>
              <YearSwitch future={future} onChange={change} label={title} />
            </div>
          </div>
          <ImpactHeatmap form={form} sectors={isSectors} future={future} />
          <p className={styles.small}>{future ? "" : t("higher-by-2050")}{t("low-confidence-n-a-left-out-of-the")}</p>
        </section>
      ))}
      <section className={styles.section} id="results-adapt">
        <h2>{t("ability-to-adapt")}</h2>
        <div className={styles.twoColumns}>
          {(["helps", "holds"] as const).map((effect) => (
            <Card key={effect}><div className="stack">
              <div className={styles.sectionHead}>
                <h3>{effect === "helps" ? t("helps-the-city-adapt") : t("holds-the-city-back")}</h3>
                <span className={styles.small}>{effect === "helps" ? t("helps") : t("holds-back")} {t("by-strength")}</span>
              </div>
              {form.adaptiveFactors.filter((factor) => factor.effect === effect)
                .sort(
                  (a, b) =>
                    resultLevelRank(form.levels[`d1.${b.id}.strength`]?.value) -
                    resultLevelRank(form.levels[`d1.${a.id}.strength`]?.value),
                )
                .map((factor) => (
                  <article className={styles.factor} key={factor.id}>
                    <div className={styles.sectionHead}>
                      <b>{factor.name}</b>
                      <Badge>
                        {form.taxonomy.factorCategories.find((category) => category.id === factor.categoryId)?.label ?? factor.categoryId}
                      </Badge>
                    </div>
                    <div className={styles.actions}>
                      <LevelMeter form={form} value={form.levels[`d1.${factor.id}.strength`]?.value} label={t("strength", { name: factor.name })} />
                      <span className={styles.small}>{resultLevelLabel(form, form.levels[`d1.${factor.id}.strength`]?.value)}</span>
                    </div>
                    <p>{resultText(form, `d1.${factor.id}.description`, t("no-description-given"))}</p>
                    <SourceLabel form={form} name={`d1.${factor.id}.description`} />
                  </article>
                ))}
              {!form.adaptiveFactors.some((factor) => factor.effect === effect) && (
                <p className={styles.empty}>{t("no-factors-added")}</p>
              )}
            </div></Card>
          ))}
        </div>
        <Card><div className="stack">
          <span className={styles.kicker}>{t("by-category")}</span>
          <div className={styles.categoryGrid}>
            {form.taxonomy.factorCategories.map((category) => (
              <Card key={category.id}><div className="stack">
                <b>{category.label}</b>
                {form.adaptiveFactors.filter((factor) => factor.categoryId === category.id)
                  .map((factor) => (
                    <p className={styles.small} key={factor.id}>
                      {factor.effect === "helps" ? "↑" : "↓"} {factor.name} ·{" "}
                      {resultLevelLabel(form, form.levels[`d1.${factor.id}.strength`]?.value)}
                    </p>
                  ))}
                {!form.adaptiveFactors.some((factor) => factor.categoryId === category.id) && (
                  <p className={styles.small}>{t("no-factors-added-2")}</p>
                )}
              </div></Card>
            ))}
          </div>
        </div></Card>
      </section>
      {notApplicable.length > 0 && (
        <section className={styles.section}>
          <h2>{t("not-applicable-2")}</h2>
          <p className={styles.small}>{notApplicable.length} {t("data-points-are-left-out-of-the-matrix")}</p>
          <ul>{notApplicable.map(([key, level]) => (<li key={key}><code>{key}</code> · {level.naReason || t("no-reason-given")}</li>))}</ul>
        </section>
      )}
      <section className={styles.section} id="results-terms">
        <details className={styles.improvement}>
          <summary>
            <h2>{t("how-terms-were-converted-to-ipcc-terms")}</h2>
            <span className={styles.small}>
              {form.terms.mappings.length} {t("terms")}{" "}
              {form.terms.confirmed ? t("confirmed-by-the-city") : t("confirmation-pending")}
            </span>
          </summary>
          <div className={styles.improvementBody}>
            <p className={styles.small}>{t("the-assessment-keeps-the-original-wording-and-its")}</p>
            <div className={styles.tableScroll}>
              <Table.Root>
                <Table.Head>
                  <Table.Row>
                    <Table.HeaderCell>{t("term-in-your-sources")}</Table.HeaderCell>
                    <Table.HeaderCell>{t("where-it-appears")}</Table.HeaderCell>
                    <Table.HeaderCell>{t("ipcc-term")}</Table.HeaderCell>
                    <Table.HeaderCell>{t("kind")}</Table.HeaderCell>
                    <Table.HeaderCell>{t("status")}</Table.HeaderCell>
                  </Table.Row>
                </Table.Head>
                <Table.Body>
                  {form.terms.mappings.map((mapping, index) => (
                    <Table.Row key={`${mapping.term}-${index}`}>
                      <Table.Cell>{mapping.term}</Table.Cell>
                      <Table.Cell>
                        {form.documents.find((document) => document.documentId === mapping.where.documentId)
                          ?.details.title ||
                          (mapping.where.documentId ? t("source-document") : t("added-by-the-city"))}
                        {mapping.where.page ? ` · p. ${mapping.where.page}` : ""}
                      </Table.Cell>
                      <Table.Cell>
                        {form.taxonomy.ipccTerms.find((term) => term.id === mapping.ipccTerm)?.label || mapping.ipccTerm ||
                          t("needs-your-choice")}
                      </Table.Cell>
                      <Table.Cell>{mapping.kind === "riskConcept" ? t("risk-concept") : t("hazard-type")}</Table.Cell>
                      <Table.Cell>{form.terms.confirmed && mapping.ipccTerm ? t("confirmed") : t("review-needed")}</Table.Cell>
                    </Table.Row>
                  ))}
                </Table.Body>
              </Table.Root>
            </div>
          </div>
        </details>
      </section>
      <section className={styles.section} id="results-improve">
        <h2>{t("how-to-improve-this-assessment")}</h2>
        <Alert kind={progress.ready ? "good" : "warning"} role="note" title={progress.ready
            ? t("core-inputs-are-complete-and-confirmed-supporting-and")
            : t("complete-and-confirm-required-inputs-before-marking-the")}>
          {readOnly ? t("open-the-current-editable-assessment-to-make-changes") : t("add-missing-inputs-at-any-time-then-generate")}
        </Alert>
        {lowConfidence.length > 0 && (
          <details className={styles.improvement} open>
            <summary><b>{t("answers-with-low-confidence")}</b><span>{lowConfidence.length} {t("to-review")}</span></summary>
            <ul className={styles.improvementList}>
              {lowConfidence.map(([key]) => (
                <li key={key}>
                  <code>{key}</code>
                  <Badge kind="warning">{t("low-confidence")}</Badge>
                  {isStep(key.split(".")[0]) && edit(key.split(".")[0] as Step)}
                </li>
              ))}
            </ul>
          </details>
        )}
        {progress.progress.map((part) => (
          <details className={styles.improvement} key={part.id} open={part.done < part.total || undefined}>
            <summary><b>{part.id} · {part.title}</b><span>{part.done} {t("of")} {part.total} {t("core-steps-done")}</span></summary>
            <ul className={styles.improvementList}>
              {part.steps.map((step) => (
                <li key={step}>
                  <code>{step.toUpperCase().replace(/^([A-Z])(\d)(\d)$/, "$1$2.$3")}</code>
                  <span>{stepName(step)}</span>
                  {progress.complete.includes(step) ? (<Badge kind="good">{t("added")}</Badge>) : (<Badge kind="warning">{t("missing")}</Badge>)}
                  {edit(step, progress.complete.includes(step) ? t("review") : t("add"))}
                </li>
              ))}
              {supporting.filter((item) => item.step.startsWith(part.id.toLowerCase()))
                .map((item) => (
                  <li key={item.title}>
                    <span>{item.title}</span>
                    <Badge>{t("supporting")}</Badge>
                    {item.added ? (<Badge kind="good">{t("added")}</Badge>) : (edit(item.step, t("add")))}
                  </li>
                ))}
            </ul>
          </details>
        ))}
        <details className={styles.improvement}>
          <summary>
            <b>{t("across-the-assessment")}</b>
            <span>{form.coverage.total - form.coverage.covered} {t("source-gaps")}</span>
          </summary>
          <ul className={styles.improvementList}>
            <li>
              <span>{t("essential-source-coverage")}</span>
              <span>{form.coverage.covered} {t("of")} {form.coverage.total} {t("covered")}</span>
              <Button variant="tertiary" size="sm" disabled={readOnly} onClick={() => form.go("sources")}>{t("review-sources")}</Button>
            </li>
            <li>
              <span>{t("ipcc-terminology")}</span>
              <span>{form.terms.confirmed ? t("confirmed-2") : t("not-confirmed")}</span>
              {edit("a1")}
            </li>
          </ul>
        </details>
      </section>
      {dialog === "contents" && (
        <Dialog title={t("contents")} onClose={() => setDialog(null)} className={styles.contentsDialog}>
          <nav className={styles.contents} aria-label={t("dashboard-contents")}>
            {SECTIONS.map(([id, title]) => (<Button variant="tertiary" size="sm" key={id} onClick={() => jump(id)}>{t(title)}</Button>))}
          </nav>
        </Dialog>
      )}
      {dialog === "share" && (
        <Dialog title={t("share-this-assessment")} onClose={() => setDialog(null)} wide>
          <p>{t("share-a-link-to-this-assessment-with-someone")}</p>
          <p className="muted">{t("copying-a-link-does-not-change-permissions-publish")}</p>
          <div className={styles.shareRows}>
            <div><b>{t("your-crva-team")}</b><span>{t("assessment-answers-drafts-and-version-history")}</span></div>
            <div>
              <b>{t("reviewers")}</b>
              <span>{t("use-the-reviewer-report-preview-to-inspect-the")}</span>
              <Button variant="tertiary" size="sm" onClick={() => form.go("report-reviewer")}>{t("preview-reviewer-report")}</Button>
            </div>
            <div>
              <b>{t("public")}</b>
              <span>{t("nothing-is-published-the-public-report-is-a")}</span>
              <Button variant="tertiary" size="sm" onClick={() => form.go("report-public")}>{t("preview-public-report")}</Button>
            </div>
          </div>
          <div className={styles.actions}>
            <Button variant="secondary" onClick={async () => {
                try {
                  await navigator.clipboard.writeText(window.location.href);
                  setCopyState(t("link-copied"));
                } catch {
                  setCopyState(t("couldnt-copy-automatically-copy-the-address-from-your"));
                } }}>
              {t("copy-link")}
            </Button>
            <Button variant="primary" onClick={() => setDialog(null)}>{t("done")}</Button>
          </div>
          {copyState && (<p role="status" className="muted">{copyState}</p>)}
        </Dialog>
      )}
      {dialog === "hiap" && (
        <Dialog title={t("send-priority-risks-to-hiap")} onClose={() => setDialog(null)} wide>
          <Alert kind="warning" role="note" title={t("demo-preview-no-connection-to-hiap-is-configured")} />
          <p>{t("these")} {priorities.length} {t("priority-risks-are-ready-to-include-in-a")}</p>
          <ol>{priorities.map((risk) => (<li key={risk.id}>{risk.name}</li>))}</ol>
          {!priorities.length && <p>{t("no-priority-risks-selected-yet")}</p>}
          <div className={styles.actions}>
            <Button variant="secondary" onClick={() => setDialog(null)}>{t("cancel")}</Button>
            <Button variant="primary" disabled={!priorities.length} onClick={() => {
                downloadJson(hiapHandoff(form, version), `crva-hiap-version-${version.version}.json`);
                setExportMessage(t("hiap-handoff-downloaded-no-data-was-sent"));
                setDialog(null); }}>
              {t("download-handoff-json")}
            </Button>
          </div>
        </Dialog>
      )}
    </div>
  );
}
