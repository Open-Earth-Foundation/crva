import { useId, useState, type ReactNode } from "react";

import { BarChart, HazardSummary, ImpactHeatmap, RiskMatrix } from "@/components/results/charts";
import { RIVERTON_TEAM, type TeamMember } from "@domain/context-model";
import { reportAnswerName, reportGaps, reportLevel, reportSummary, reportUnknownAnswers } from "@domain/report-model";
import { resultNumber, climateSeries } from "@domain/results-model";
import type { ReportProps } from "@domain/result-view";
import { RIVERTON_POPULATION, type AssessmentForm } from "@domain/workflow";

import styles from "./report.module.css";
import { ReportTable } from "./table";
import { i18n } from "@/i18n";

const t = i18n.getFixedT(null, "report");

export const reportSections = [
  t("summary"), t("1-about-this-assessment"), t("2-the-city"), t("3-hazards"), t("4-who-and-what-is-affected"),
  t("5-the-citys-ability-to-adapt"), t("6-priority-risks"), t("7-how-to-improve-this-assessment"), t("8-sources"),
  t("next-steps"),
];

function Section({ index, children }: { index: number; children: ReactNode }) {
  return (<section className={styles.section} id={`report-section-${index}`}><h2>{reportSections[index]}</h2>{children}</section>);
}

export function AssessmentReport({ props, onActionPlan }: { props: ReportProps; onActionPlan: () => void }) {
  const [contentsOpen, setContentsOpen] = useState(false);
  const contentsId = useId();
  const { progress, version } = props;
  const { form, hazards, groups, sectors, risks, otherRisks, highCount, ratings, todayIds, futureIds, futureChanges } =
    reportSummary(props.form);
  const gaps = reportGaps(props);
  const date = new Date(version.createdAt), year = date.getFullYear();
  const { heat, rain } = climateSeries(form, t("today"));
  const team = form.value<TeamMember[]>("a1.riverton_city.team", RIVERTON_TEAM);
  const noApply = Object.entries(form.levels).filter(([, level]) => level.value === "N/A");
  const lowConfidence = Object.entries(form.levels).filter(([, level]) => level.confidence === "low");
  const location = form.value<string>("a21.riverton_city.location", "");
  const gender = form.value<{ women?: number; men?: number }>("a22.riverton_city.gender", {}),
    life = form.value<{ average?: number }>("a22.riverton_city.life_expectancy", {});
  const age = form.value<{ bands: { band: string; percent: string | number }[] }>("a22.riverton_city.age_profile", { bands: [] });
  const socio = form.value<string>("a23.riverton_city.profile", "");
  const text = (key: string) => form.value<string>(key, "");
  return (
    <div className={styles.layout}>
      <nav className={styles.toc} aria-label={t("contents")} data-open={contentsOpen}>
        <span className={`${styles.kicker} ${styles.desktopContents}`}>{t("contents")}</span>
        <button className={styles.contentsToggle} aria-expanded={contentsOpen} aria-controls={contentsId}
          onClick={() => setContentsOpen(!contentsOpen)}>
          {t("contents")} <span aria-hidden>{contentsOpen ? "−" : "+"}</span>
        </button>
        <div className={styles.tocLinks} id={contentsId}>
          {reportSections.map((label, index) => (
            <a key={label} href={`#report-section-${index}`} title={label} onClick={() => setContentsOpen(false)}>{label}</a>
          ))}
        </div>
      </nav>
      <article className={styles.document} data-report-document>
        <span className={styles.kicker}>{t("climate-risk-and-vulnerability-assessment")} {year}</span>
        <h1>{t("how-climate-change-puts-riverton-at-risk-and")}</h1>
        <p className={styles.muted}>
          {t("prepared-by-the-climate-change-directorate")}{" "}
          {date.toLocaleDateString("en-GB", { day: "numeric", month: "long", year: "numeric" })} {t("c40-crva-guideline-next-update-due")} {year + 5}
        </p>
        <Section index={0}>
          {hazards.length ? (
            <p>
              {t("rivertons-assessment-considers")} {hazards.map((hazard) => hazard.label).join(", ")}.{" "}
              {futureChanges.length
                ? t("expected-to-become-more-frequent-more-likely-or", { value1: futureChanges.map((hazard) => hazard.label).join(", "), value2: futureChanges.length === 1 ? t("is") : t("are") })
                : t("future-changes-follow-the-levels-set-by-the")}{" "}
              {groups.length > 0 &&
                t("the-vulnerable-groups-identified-are", { value1: groups.map((group) => group.label.toLowerCase()).join(", ") })}
            </p>
          ) : (<p>{t("no-climate-hazards-have-been-selected-this-report")}</p>)}
          <p>
            {risks.length
              ? t("the-city-has-chosen-priority-risks-to-act", { risksCount: risks.length })
              : t("no-priority-risks-have-been-selected-yet")}
          </p>
          {!!risks.length && (<ol>{risks.map((risk) => (<li key={risk.id}>{risk.name}.</li>))}</ol>)}
          {!!risks.length && (
            <p>
              {highCount("today")}{" "}
              {t("are-rated-high-or-very-high-today-and")}{" "}
              {highCount("in_2050")}{" "}
              {t("by-2050-together-they-cover")} {new Set(risks.map((risk) => risk.hazardId)).size} {t("of")}{" "}
              {hazards.length} {t("hazards-assessed")}
            </p>
          )}
        </Section>
        <Section index={1}>
          <p>
            {t("the-assessment-was-led-by")} {team[0]?.name ?? t("the-citys-crva-team")}
            {team[0]?.occupation ? ` (${team[0].occupation})` : ""}.{" "}
            {form.value("a1.riverton_city.monitoring_team", "same") === "same"
              ? t("the-same-team-will-track-progress-and-report")
              : t("the-monitoring-and-reporting-team-is-recorded-in")}
          </p>
          <p>
            {text("a1.riverton_city.description") || t("the-assessment-covers-the-official-administrative-boundary-of")}{" "}
            {t("it-looks-at-today-and-at-2050-under")}
          </p>
          <p>
            {form.terms.confirmed
              ? t("the-city-confirmed-its-conversion-to-ipcc-terminology")
              : t("ipcc-terminology-has-not-yet-been-confirmed-by")}{" "}
            {t("this-is-generated-version")} {version.version}{t("later-changes-do-not-change-this-version")}
          </p>
          {!!noApply.length && (
            <>
              <p>{t("the-city-marked")} {noApply.length} {t("data-points-as-not-applicable-they-are-left")}</p>
              <ul>
                {noApply.map(([key, level]) => (
                  <li key={key}>{reportAnswerName(form, key)}: {level.naReason || t("no-reason-recorded")}</li>
                ))}
              </ul>
            </>
          )}
          {!!lowConfidence.length && (
            <>
              <p>{t("these")} {lowConfidence.length} {t("answers-have-low-confidence-and-should-be-checked")}</p>
              <ul>{lowConfidence.map(([key]) => (<li key={key}>{reportAnswerName(form, key)}</li>))}</ul>
            </>
          )}
          <UnknownAnswers form={form} />
        </Section>
        <Section index={2}>
          <div className={styles.map}>{t("map-riverton-within-meridia-with-its-river-and")}</div>
          {location ? (<p>{location}</p>) : (<p className="muted">{t("the-optional-location-description-has-not-been-added")}</p>)}
          <p>
            {RIVERTON_POPULATION.toLocaleString("en-GB")} {t("people-live-in-the-city-census-2022-provided")} {gender.women !== undefined && t("are-women", { women: gender.women })}
            {life.average !== undefined && t("average-life-expectancy-is-years", { average: life.average })}
          </p>
          <figure className={styles.figure}>
            <BarChart label={t("age-profile-share-of-residents-in-each-age")} unit="%"
              data={age.bands.map((band) => ({ label: band.band, value: resultNumber(band.percent) }))} />
            <figcaption>{t("figure-1-share-of-residents-by-age")}</figcaption>
          </figure>
          {socio && <p>{socio}</p>}
          <p>
            {sectors.length} {t("sectors-were-assessed")}{" "}
            {sectors.map((sector) => sector.label).join(", ") || t("none-selected")}. {groups.length} {t("vulnerable-groups-were-identified")} {groups.map((group) => group.label).join(", ") || t("none-selected")}.
          </p>
        </Section>
        <Section index={3}>
          <p>{hazards.length} {t("climate-hazards-were-assessed-across-today-and-2050")}</p>
          <figure className={styles.figure}>
            <HazardSummary form={form} />
            <figcaption>{t("figure-2-hazard-levels-set-by-the-city")}</figcaption>
          </figure>
          <figure className={styles.figure}>
            <div className={styles.pair}>
              <div className="field-card">
                <h3>{t("temperature")}</h3>
                <p className="muted">{t("very-hot-days-a-year-today-and-2050")}</p>
                <BarChart label={t("very-hot-days-a-year-today-and-in")} data={heat} />
              </div>
              <div className="field-card">
                <h3>{t("rainfall")}</h3>
                <p className="muted">{t("change-in-yearly-rainfall-by-2050")}</p>
                <BarChart label={t("change-in-yearly-rainfall-by-2050")} unit="%" data={rain} />
              </div>
            </div>
            <figcaption>{t("figure-3-climate-today-and-in-2050-by")}</figcaption>
          </figure>
          {hazards.map((hazard) => (
            <div className={styles.line} key={hazard.id}>
              <h3>{hazard.label}</h3>
              <p>{text(`b12.${hazard.id}.description`) || text(`b22.${hazard.id}.description`) || t("no-description-has-been-added")}</p>
              <p className={styles.muted}>
                {todayIds.has(hazard.id)
                  ? t("today-probability-frequency-intensity", ratings(`b12.${hazard.id}`))
                  : t("not-assessed-today-2")}
              </p>
              <p className={styles.muted}>
                {futureIds.has(hazard.id)
                  ? t("in-2050-probability-frequency-intensity", ratings(`b22.medium.${hazard.id}`))
                  : t("not-assessed-in-2050")}
              </p>
            </div>
          ))}
          {!!hazards.length && (
            <div className={styles.pair}>
              <div className={styles.map}>{t("map-hazard-areas-today")}</div>
              <div className={styles.map}>{t("map-hazard-areas-in-2050-medium-scenario")}</div>
            </div>
          )}
        </Section>
        <Section index={4}>
          <p>{text("c11.riverton_city.summary") || t("the-tables-show-the-impact-level-the-city")}</p>
          <figure className={styles.figure}>
            <ImpactHeatmap form={form} sectors={false} future={false} />
            <figcaption>{t("figure-4-impact-on-vulnerable-groups-today")}</figcaption>
          </figure>
          <figure className={styles.figure}>
            <ImpactHeatmap form={form} sectors future={false} />
            <figcaption>{t("figure-5-impact-on-sectors-today")}</figcaption>
          </figure>
          {text("c12.riverton_city.summary") && <p>{text("c12.riverton_city.summary")}</p>}
          <p>{text("c21.medium.summary") || t("the-future-assessment-uses-the-medium-scenario-to")}</p>
          {text("c22.medium.summary") && <p>{text("c22.medium.summary")}</p>}
          <details>
            <summary>{t("see-impacts-in-2050")}</summary>
            <div className="stack"><ImpactHeatmap form={form} sectors={false} future /><ImpactHeatmap form={form} sectors future /></div>
          </details>
        </Section>
        <Section index={5}>
          <div className={styles.pair}>
            {(["helps", "holds"] as const).map((effect) => (
              <div className="field-card" key={effect}>
                <h3>{effect === "helps" ? t("what-helps-the-city-adapt") : t("what-holds-the-city-back")}</h3>
                {form.adaptiveFactors.filter((factor) => factor.effect === effect)
                  .map((factor) => (
                    <div className={styles.line} key={factor.id}>
                      <strong>{factor.name}</strong>
                      <p>{text(`d1.${factor.id}.description`) || t("no-description-added")}</p>
                      <span className="tag">{reportLevel(form, `d1.${factor.id}.strength`)}</span>
                    </div>
                  ))}
                {!form.adaptiveFactors.some((factor) => factor.effect === effect) && (<p className="muted">{t("no-factors-added")}</p>)}
              </div>
            ))}
          </div>
        </Section>
        <Section index={6}>
          <p>{t("the-city-chose-and-ranked")} {risks.length} {t("of-its")} {form.keyRisks.length} {t("key-risks")}</p>
          <figure className={styles.figure}>
            <div className={styles.pair}>
              <div><h3>{t("today")}</h3><RiskMatrix form={form} future={false} /></div>
              <div><h3>{t("in-2050")}</h3><RiskMatrix form={form} future /></div>
            </div>
            <figcaption>{t("figure-6-key-risks-by-hazard-likelihood-part")}</figcaption>
          </figure>
          {risks.map((risk) => (
            <div className={styles.line} key={risk.id}>
              <strong>{risk.rank}. {risk.name}</strong>
              <p>{risk.reason || text(`e1.${risk.id}.description`) || t("no-explanation-has-been-added")}</p>
              <p className={styles.muted}>{risk.today} {t("today-2")} {risk.future} {t("in-2050-2")}</p>
              {risk.whyToday && (<p><b>{t("why-today")}</b> {risk.whyToday}</p>)}
              {risk.whyFuture && (<p><b>{t("why-by-2050")}</b> {risk.whyFuture}</p>)}
            </div>
          ))}
          {!!otherRisks.length && (
            <p>
              {t("other-key-risks-not-prioritised")}{" "}
              {otherRisks.map((risk) => risk.name).join("; ")}
              .
            </p>
          )}
        </Section>
        <Section index={7}>
          <p>
            {progress.ready
              ? t("every-required-item-is-complete-and-confirmed-the")
              : t("some-required-items-are-missing-or-need-confirmation")}{" "}
            {t("supporting-and-context-inputs-can-be-added-from")}{" "}
            {year + 5}.
          </p>
          {!!gaps.length && (<ul>{gaps.map((gap, i) => (<li key={`${gap.key}-${i}`}>{gap.text}</li>))}</ul>)}
        </Section>
        <Section index={8}>
          <ol>
            <li>{t("city-boundary-national-mapping-agency-2024-provided-by")}</li>
            <li>{t("population-census-national-statistics-office-2022-provided-by")}</li>
            {form.documents.map((document) => (
              <li key={document.documentId}>
                {form.taxonomy.licences.find((licence) => licence.id === document.details.licence)
                  ?.shareable ? (
                  <>
                    {document.details.title || document.file} ·{" "}
                    {document.details.publisher || t("publisher-not-entered")} ·{" "}
                    {document.details.year || t("year-not-entered")}
                  </>
                ) : (t("internal-source-identifying-details-excluded-from-shared-exports"))}
              </li>
            ))}
          </ol>
        </Section>
        <Section index={9}>
          <p>{t("the-citys-priority-risks-are-the-starting-point")}</p>
          <div className={`${styles.row} ${styles.noPrint}`}>
            <button className="primary" onClick={onActionPlan}>{t("prepare-priority-risks-for-action-planning")}</button>
            <button className="secondary" onClick={() => form.go("dash")}>{t("back-to-dashboard-view")}</button>
          </div>
        </Section>
      </article>
    </div>
  );
}

export function FactorTable({ form }: { form: AssessmentForm }) {
  return (
    <ReportTable label={t("adaptive-capacity-factors")}>
      <table>
        <thead><tr>
          {["gcom-factor", "your-factor", "effect", "how-much"].map(key => <th scope="col" key={key}>{t(key)}</th>)}
        </tr></thead>
        <tbody>
          {form.adaptiveFactors.map((factor) => (
            <tr key={factor.id}>
              <td>{form.taxonomy.factorCategories.find((category) => category.id === factor.categoryId)?.label ?? factor.categoryId}</td>
              <td><strong>{factor.name}</strong></td>
              <td>{factor.effect === "holds" ? t("challenges") : t("helps")}</td>
              <td>{reportLevel(form, `d1.${factor.id}.strength`)}</td>
            </tr>
          ))}
        </tbody>
      </table>
      {!form.adaptiveFactors.length && <p className="muted">{t("no-adaptive-capacity-factors-have-been-added")}</p>}
    </ReportTable>
  );
}

export function UnknownAnswers({ form, reporting = false }: { form: AssessmentForm; reporting?: boolean }) {
  const unknown = reportUnknownAnswers(form);
  if (!unknown.length) return null;
  return (
    <section className={styles.unknownAnswers}>
      <h3>{t("explicit-unknown-answers")}</h3>
      <p>
        {t("the-city-answered-dont-know-for")} {unknown.length} {t("input")}{unknown.length === 1 ? "" : "s"}{t("these-answers-are-recorded-separately-from-blank-fields")}
      </p>
      {reporting && (<p>{t("this-preview-preserves-them-as-unknown-check-the")}</p>)}
      <ul>{unknown.map((answer) => (<li key={answer.key}>{answer.text}</li>))}</ul>
    </section>
  );
}
