import { useId, useState, type ReactNode } from "react";

import { BarChart, HazardSummary, ImpactHeatmap, RiskMatrix } from "@/components/results/charts";
import { RIVERTON_TEAM, type TeamMember } from "@domain/context-model";
import { climateHazards, climateReceptors, hazardIncreases } from "@domain/climate-model";
import {
  redactPrivateSourceNames,
  reportAnswerName,
  reportGaps,
  reportHazards,
  reportLevel,
  reportRisks,
  reportUnknownAnswers,
} from "@domain/report-model";
import { resultFigure, resultNumber } from "@domain/results-model";
import type { ReportProps } from "@domain/result-view";
import { RIVERTON_POPULATION, type AssessmentForm } from "@domain/workflow";

import styles from "./report.module.css";
import { ReportTable } from "./table";
import { i18n } from "@/i18n";

const translate = i18n.getFixedT(null, "report");

export const reportSections = [
  translate("summary"),
  translate("1-about-this-assessment"),
  translate("2-the-city"),
  translate("3-hazards"),
  translate("4-who-and-what-is-affected"),
  translate("5-the-citys-ability-to-adapt"),
  translate("6-priority-risks"),
  translate("7-how-to-improve-this-assessment"),
  translate("8-sources"),
  translate("next-steps"),
];

function Section({ index, children }: { index: number; children: ReactNode }) {
  return (
    <section className={styles.section} id={`report-section-${index}`}>
      <h2>{reportSections[index]}</h2>
      {children}
    </section>
  );
}

export function AssessmentReport({ props, onActionPlan }: { props: ReportProps; onActionPlan: () => void }) {
  const [contentsOpen, setContentsOpen] = useState(false);
  const contentsId = useId();
  const { progress, version } = props;
  const form = {
    ...redactPrivateSourceNames(props.form, props.form),
    value: <T,>(key: string, fallback: T) =>
      redactPrivateSourceNames(props.form, props.form.value(key, fallback)),
  };
  const hazards = reportHazards(form),
    groups = climateReceptors(form, false),
    sectors = climateReceptors(form, true),
    risks = reportRisks(form);
  const todayIds = new Set(climateHazards(form).map((hazard) => hazard.id)),
    futureIds = new Set(climateHazards(form, true).map((hazard) => hazard.id));
  const futureChanges = hazards.filter(
    (hazard) => todayIds.has(hazard.id) && futureIds.has(hazard.id) && hazardIncreases(form, hazard.id),
  );
  const date = new Date(version.createdAt),
    year = date.getFullYear();
  const team = form.value<TeamMember[]>("a1.riverton_city.team", RIVERTON_TEAM);
  const noApply = Object.entries(form.levels).filter(([, level]) => level.value === "N/A");
  const lowConfidence = Object.entries(form.levels).filter(([, level]) => level.confidence === "low");
  const location = form.value<string>("a21.riverton_city.location", "");
  const gender = form.value<{ women?: number; men?: number }>("a22.riverton_city.gender", {}),
    life = form.value<{ average?: number }>("a22.riverton_city.life_expectancy", {});
  const age = form.value<{ bands: { band: string; percent: string | number }[] }>(
    "a22.riverton_city.age_profile",
    { bands: [] },
  );
  const socio = form.value<string>("a23.riverton_city.profile", "");
  const text = (key: string) => form.value<string>(key, "");
  return (
    <div className={styles.layout}>
      <nav className={styles.toc} aria-label={translate("contents")} data-open={contentsOpen}>
        <span className={`${styles.kicker} ${styles.desktopContents}`}>{translate("contents")}</span>
        <button
          className={styles.contentsToggle}
          aria-expanded={contentsOpen}
          aria-controls={contentsId}
          onClick={() => setContentsOpen(!contentsOpen)}
        >
          {translate("contents")} <span aria-hidden>{contentsOpen ? "−" : "+"}</span>
        </button>
        <div className={styles.tocLinks} id={contentsId}>
          {reportSections.map((label, index) => (
            <a
              key={label}
              href={`#report-section-${index}`}
              title={label}
              onClick={() => setContentsOpen(false)}
            >
              {label}
            </a>
          ))}
        </div>
      </nav>
      <article className={styles.document} data-report-document>
        <span className={styles.kicker}>{translate("climate-risk-and-vulnerability-assessment")} {year}</span>
        <h1>{translate("how-climate-change-puts-riverton-at-risk-and")}</h1>
        <p className={styles.muted}>
          {translate("prepared-by-the-climate-change-directorate")}{" "}
          {date.toLocaleDateString("en-GB", { day: "numeric", month: "long", year: "numeric" })} {translate("c40-crva-guideline-next-update-due")} {year + 5}
        </p>
        <Section index={0}>
          {hazards.length ? (
            <p>
              {translate("rivertons-assessment-considers")} {hazards.map((hazard) => hazard.label).join(", ")}.{" "}
              {futureChanges.length
                ? translate("expected-to-become-more-frequent-more-likely-or", { value1: futureChanges.map((hazard) => hazard.label).join(", "), value2: futureChanges.length === 1 ? translate("is") : translate("are") })
                : translate("future-changes-follow-the-levels-set-by-the")}{" "}
              {groups.length > 0 &&
                translate("the-vulnerable-groups-identified-are", { value1: groups.map((group) => group.label.toLowerCase()).join(", ") })}
            </p>
          ) : (
            <p>{translate("no-climate-hazards-have-been-selected-this-report")}</p>
          )}
          <p>
            {risks.length
              ? translate("the-city-has-chosen-priority-risks-to-act", { risksCount: risks.length })
              : translate("no-priority-risks-have-been-selected-yet")}
          </p>
          {!!risks.length && (
            <ol>
              {risks.map((risk) => (
                <li key={risk.id}>{risk.name}.</li>
              ))}
            </ol>
          )}
          {!!risks.length && (
            <p>
              {
                risks.filter((risk) =>
                  ["high", "very_high"].includes(form.levels[`e1.${risk.id}.today`]?.value),
                ).length
              }{" "}
              {translate("are-rated-high-or-very-high-today-and")}{" "}
              {
                risks.filter((risk) =>
                  ["high", "very_high"].includes(form.levels[`e1.${risk.id}.in_2050`]?.value),
                ).length
              }{" "}
              {translate("by-2050-together-they-cover")} {new Set(risks.map((risk) => risk.hazardId)).size} {translate("of")}{" "}
              {hazards.length} {translate("hazards-assessed")}
            </p>
          )}
        </Section>
        <Section index={1}>
          <p>
            {translate("the-assessment-was-led-by")} {team[0]?.name ?? translate("the-citys-crva-team")}
            {team[0]?.occupation ? ` (${team[0].occupation})` : ""}.{" "}
            {form.value("a1.riverton_city.monitoring_team", "same") === "same"
              ? translate("the-same-team-will-track-progress-and-report")
              : translate("the-monitoring-and-reporting-team-is-recorded-in")}
          </p>
          <p>
            {text("a1.riverton_city.description") ||
              translate("the-assessment-covers-the-official-administrative-boundary-of")}{" "}
            {translate("it-looks-at-today-and-at-2050-under")}
          </p>
          <p>
            {form.terms.confirmed
              ? translate("the-city-confirmed-its-conversion-to-ipcc-terminology")
              : translate("ipcc-terminology-has-not-yet-been-confirmed-by")}{" "}
            {translate("this-is-generated-version")} {version.version}{translate("later-changes-do-not-change-this-version")}
          </p>
          {!!noApply.length && (
            <>
              <p>
                {translate("the-city-marked")} {noApply.length} {translate("data-points-as-not-applicable-they-are-left")}
              </p>
              <ul>
                {noApply.map(([key, level]) => (
                  <li key={key}>
                    {reportAnswerName(form, key)}: {level.naReason || translate("no-reason-recorded")}
                  </li>
                ))}
              </ul>
            </>
          )}
          {!!lowConfidence.length && (
            <>
              <p>
                {translate("these")} {lowConfidence.length} {translate("answers-have-low-confidence-and-should-be-checked")}
              </p>
              <ul>
                {lowConfidence.map(([key]) => (
                  <li key={key}>{reportAnswerName(form, key)}</li>
                ))}
              </ul>
            </>
          )}
          <UnknownAnswers form={form} />
        </Section>
        <Section index={2}>
          <div className={styles.map}>{translate("map-riverton-within-meridia-with-its-river-and")}</div>
          {location ? (
            <p>{location}</p>
          ) : (
            <p className="muted">{translate("the-optional-location-description-has-not-been-added")}</p>
          )}
          <p>
            {RIVERTON_POPULATION.toLocaleString("en-GB")} {translate("people-live-in-the-city-census-2022-provided")} {gender.women !== undefined && translate("are-women", { women: gender.women })}
            {life.average !== undefined && translate("average-life-expectancy-is-years", { average: life.average })}
          </p>
          <figure className={styles.figure}>
            <BarChart
              label={translate("age-profile-share-of-residents-in-each-age")}
              unit="%"
              data={age.bands.map((band) => ({ label: band.band, value: resultNumber(band.percent) }))}
            />
            <figcaption>{translate("figure-1-share-of-residents-by-age")}</figcaption>
          </figure>
          {socio && <p>{socio}</p>}
          <p>
            {sectors.length} {translate("sectors-were-assessed")}{" "}
            {sectors.map((sector) => sector.label).join(", ") || translate("none-selected")}. {groups.length} {translate("vulnerable-groups-were-identified")} {groups.map((group) => group.label).join(", ") || translate("none-selected")}.
          </p>
        </Section>
        <Section index={3}>
          <p>
            {hazards.length} {translate("climate-hazards-were-assessed-across-today-and-2050")}
          </p>
          <figure className={styles.figure}>
            <HazardSummary form={form} />
            <figcaption>{translate("figure-2-hazard-levels-set-by-the-city")}</figcaption>
          </figure>
          <figure className={styles.figure}>
            <div className={styles.pair}>
              <div className="field-card">
                <h3>{translate("temperature")}</h3>
                <p className="muted">{translate("very-hot-days-a-year-today-and-2050")}</p>
                <BarChart
                  label={translate("very-hot-days-a-year-today-and-in")}
                  data={[
                    { label: translate("today"), value: resultFigure(form, "b21.riverton_city.very_hot_days_today") },
                    ...["low", "medium", "high"].map((scenario) => ({
                      label: scenario,
                      value: resultFigure(form, `b21.${scenario}.very_hot_days`),
                    })),
                  ]}
                />
              </div>
              <div className="field-card">
                <h3>{translate("rainfall")}</h3>
                <p className="muted">{translate("change-in-yearly-rainfall-by-2050")}</p>
                <BarChart
                  label={translate("change-in-yearly-rainfall-by-2050")}
                  unit="%"
                  data={["low", "medium", "high"].map((scenario) => ({
                    label: scenario,
                    value: resultFigure(form, `b21.${scenario}.rainfall_change`),
                  }))}
                />
              </div>
            </div>
            <figcaption>{translate("figure-3-climate-today-and-in-2050-by")}</figcaption>
          </figure>
          {hazards.map((hazard) => (
            <div className={styles.line} key={hazard.id}>
              <h3>{hazard.label}</h3>
              <p>
                {text(`b12.${hazard.id}.description`) ||
                  text(`b22.${hazard.id}.description`) ||
                  translate("no-description-has-been-added")}
              </p>
              <p className={styles.muted}>
                {todayIds.has(hazard.id)
                  ? translate("today-probability-frequency-intensity", { value1: reportLevel(form, `b12.${hazard.id}.likelihood`), value2: reportLevel(form, `b12.${hazard.id}.frequency`), value3: reportLevel(form, `b12.${hazard.id}.intensity`) })
                  : translate("not-assessed-today-2")}
              </p>
              <p className={styles.muted}>
                {futureIds.has(hazard.id)
                  ? translate("in-2050-probability-frequency-intensity", { value1: reportLevel(form, `b22.medium.${hazard.id}.likelihood`), value2: reportLevel(form, `b22.medium.${hazard.id}.frequency`), value3: reportLevel(form, `b22.medium.${hazard.id}.intensity`) })
                  : translate("not-assessed-in-2050")}
              </p>
            </div>
          ))}
          {!!hazards.length && (
            <div className={styles.pair}>
              <div className={styles.map}>{translate("map-hazard-areas-today")}</div>
              <div className={styles.map}>{translate("map-hazard-areas-in-2050-medium-scenario")}</div>
            </div>
          )}
        </Section>
        <Section index={4}>
          <p>
            {text("c11.riverton_city.summary") ||
              translate("the-tables-show-the-impact-level-the-city")}
          </p>
          <figure className={styles.figure}>
            <ImpactHeatmap form={form} sectors={false} future={false} />
            <figcaption>{translate("figure-4-impact-on-vulnerable-groups-today")}</figcaption>
          </figure>
          <figure className={styles.figure}>
            <ImpactHeatmap form={form} sectors future={false} />
            <figcaption>{translate("figure-5-impact-on-sectors-today")}</figcaption>
          </figure>
          {text("c12.riverton_city.summary") && <p>{text("c12.riverton_city.summary")}</p>}
          <p>{text("c21.medium.summary") || translate("the-future-assessment-uses-the-medium-scenario-to")}</p>
          {text("c22.medium.summary") && <p>{text("c22.medium.summary")}</p>}
          <details>
            <summary>{translate("see-impacts-in-2050")}</summary>
            <div className="stack">
              <ImpactHeatmap form={form} sectors={false} future />
              <ImpactHeatmap form={form} sectors future />
            </div>
          </details>
        </Section>
        <Section index={5}>
          <div className={styles.pair}>
            {(["helps", "holds"] as const).map((effect) => (
              <div className="field-card" key={effect}>
                <h3>{effect === "helps" ? translate("what-helps-the-city-adapt") : translate("what-holds-the-city-back")}</h3>
                {form.adaptiveFactors
                  .filter((factor) => factor.effect === effect)
                  .map((factor) => (
                    <div className={styles.line} key={factor.id}>
                      <strong>{factor.name}</strong>
                      <p>{text(`d1.${factor.id}.description`) || translate("no-description-added")}</p>
                      <span className="tag">{reportLevel(form, `d1.${factor.id}.strength`)}</span>
                    </div>
                  ))}
                {!form.adaptiveFactors.some((factor) => factor.effect === effect) && (
                  <p className="muted">{translate("no-factors-added")}</p>
                )}
              </div>
            ))}
          </div>
        </Section>
        <Section index={6}>
          <p>
            {translate("the-city-chose-and-ranked")} {risks.length} {translate("of-its")} {form.keyRisks.length} {translate("key-risks")}
          </p>
          <figure className={styles.figure}>
            <div className={styles.pair}>
              <div>
                <h3>{translate("today")}</h3>
                <RiskMatrix form={form} future={false} />
              </div>
              <div>
                <h3>{translate("in-2050")}</h3>
                <RiskMatrix form={form} future />
              </div>
            </div>
            <figcaption>{translate("figure-6-key-risks-by-hazard-likelihood-part")}</figcaption>
          </figure>
          {risks.map((risk) => (
            <div className={styles.line} key={risk.id}>
              <strong>
                {risk.rank}. {risk.name}
              </strong>
              <p>{risk.reason || text(`e1.${risk.id}.description`) || translate("no-explanation-has-been-added")}</p>
              <p className={styles.muted}>
                {risk.today} {translate("today-2")} {risk.future} {translate("in-2050-2")}
              </p>
              {risk.whyToday && (
                <p>
                  <b>{translate("why-today")}</b> {risk.whyToday}
                </p>
              )}
              {risk.whyFuture && (
                <p>
                  <b>{translate("why-by-2050")}</b> {risk.whyFuture}
                </p>
              )}
            </div>
          ))}
          {!!form.keyRisks.filter((risk) => !form.priorityRiskIds.includes(risk.id)).length && (
            <p>
              {translate("other-key-risks-not-prioritised")}{" "}
              {form.keyRisks
                .filter((risk) => !form.priorityRiskIds.includes(risk.id))
                .map((risk) => risk.name)
                .join("; ")}
              .
            </p>
          )}
        </Section>
        <Section index={7}>
          <p>
            {progress.ready
              ? translate("every-required-item-is-complete-and-confirmed-the")
              : translate("some-required-items-are-missing-or-need-confirmation")}{" "}
            {translate("supporting-and-context-inputs-can-be-added-from")}{" "}
            {year + 5}.
          </p>
          {!!reportGaps(props).length && (
            <ul>
              {reportGaps(props).map((gap, i) => (
                <li key={`${gap.key}-${i}`}>{gap.text}</li>
              ))}
            </ul>
          )}
        </Section>
        <Section index={8}>
          <ol>
            <li>{translate("city-boundary-national-mapping-agency-2024-provided-by")}</li>
            <li>{translate("population-census-national-statistics-office-2022-provided-by")}</li>
            {form.documents.map((document) => (
              <li key={document.documentId}>
                {form.taxonomy.licences.find((licence) => licence.id === document.details.licence)
                  ?.shareable ? (
                  <>
                    {document.details.title || document.file} ·{" "}
                    {document.details.publisher || translate("publisher-not-entered")} ·{" "}
                    {document.details.year || translate("year-not-entered")}
                  </>
                ) : (
                  translate("internal-source-identifying-details-excluded-from-shared-exports")
                )}
              </li>
            ))}
          </ol>
        </Section>
        <Section index={9}>
          <p>
            {translate("the-citys-priority-risks-are-the-starting-point")}
          </p>
          <div className={`${styles.row} ${styles.noPrint}`}>
            <button className="primary" onClick={onActionPlan}>
              {translate("prepare-priority-risks-for-action-planning")}
            </button>
            <button className="secondary" onClick={() => form.go("dash")}>
              {translate("back-to-dashboard-view")}
            </button>
          </div>
        </Section>
      </article>
    </div>
  );
}

export function FactorTable({ form }: { form: AssessmentForm }) {
  return (
    <ReportTable label={translate("adaptive-capacity-factors")}>
      <table>
        <thead>
          <tr>
            <th scope="col">{translate("gcom-factor")}</th>
            <th scope="col">{translate("your-factor")}</th>
            <th scope="col">{translate("effect")}</th>
            <th scope="col">{translate("how-much")}</th>
          </tr>
        </thead>
        <tbody>
          {form.adaptiveFactors.map((factor) => (
            <tr key={factor.id}>
              <td>
                {form.taxonomy.factorCategories.find((category) => category.id === factor.categoryId)
                  ?.label ?? factor.categoryId}
              </td>
              <td>
                <strong>{factor.name}</strong>
              </td>
              <td>{factor.effect === "holds" ? translate("challenges") : translate("helps")}</td>
              <td>{reportLevel(form, `d1.${factor.id}.strength`)}</td>
            </tr>
          ))}
        </tbody>
      </table>
      {!form.adaptiveFactors.length && <p className="muted">{translate("no-adaptive-capacity-factors-have-been-added")}</p>}
    </ReportTable>
  );
}

export function UnknownAnswers({ form, reporting = false }: { form: AssessmentForm; reporting?: boolean }) {
  const unknown = reportUnknownAnswers(form);
  if (!unknown.length) return null;
  return (
    <section className={styles.unknownAnswers}>
      <h3>{translate("explicit-unknown-answers")}</h3>
      <p>
        {translate("the-city-answered-dont-know-for")} {unknown.length} {translate("input")}{unknown.length === 1 ? "" : "s"}{translate("these-answers-are-recorded-separately-from-blank-fields")}
      </p>
      {reporting && (
        <p>
          {translate("this-preview-preserves-them-as-unknown-check-the")}
        </p>
      )}
      <ul>
        {unknown.map((answer) => (
          <li key={answer.key}>{answer.text}</li>
        ))}
      </ul>
    </section>
  );
}
