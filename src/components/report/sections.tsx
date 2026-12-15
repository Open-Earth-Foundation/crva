import { useId, useState, type ReactNode } from "react";

import { BarChart, HazardSummary, ImpactHeatmap, RiskMatrix } from "@/components/results/charts";
import { RIVERTON_TEAM, type TeamMember } from "@/lib/crva/context-model";
import { climateHazards, climateReceptors, hazardIncreases } from "@/lib/crva/climate-model";
import {
  redactPrivateSourceNames,
  reportAnswerName,
  reportGaps,
  reportHazards,
  reportLevel,
  reportRisks,
  reportUnknownAnswers,
} from "@/lib/crva/report-model";
import { resultFigure, resultNumber } from "@/lib/crva/results-model";
import type { ReportProps } from "@/lib/crva/result-view";
import { RIVERTON_POPULATION, type AssessmentForm } from "@/lib/crva/workflow";

import styles from "./report.module.css";
import { ReportTable } from "./table";

export const reportSections = [
  "Summary",
  "1. About this assessment",
  "2. The city",
  "3. Hazards",
  "4. Who and what is affected",
  "5. The city’s ability to adapt",
  "6. Priority risks",
  "7. How to improve this assessment",
  "8. Sources",
  "Next steps",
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
      <nav className={styles.toc} aria-label="Contents" data-open={contentsOpen}>
        <span className={`${styles.kicker} ${styles.desktopContents}`}>Contents</span>
        <button
          className={styles.contentsToggle}
          aria-expanded={contentsOpen}
          aria-controls={contentsId}
          onClick={() => setContentsOpen(!contentsOpen)}
        >
          Contents <span aria-hidden>{contentsOpen ? "−" : "+"}</span>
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
        <span className={styles.kicker}>Climate risk and vulnerability assessment · {year}</span>
        <h1>How climate change puts Riverton at risk, and what to act on first</h1>
        <p className={styles.muted}>
          Prepared by the Climate Change Directorate ·{" "}
          {date.toLocaleDateString("en-GB", { day: "numeric", month: "long", year: "numeric" })} · C40 CRVA
          Guideline · Next update due {year + 5}
        </p>
        <Section index={0}>
          {hazards.length ? (
            <p>
              Riverton’s assessment considers {hazards.map((hazard) => hazard.label).join(", ")}.{" "}
              {futureChanges.length
                ? `${futureChanges.map((hazard) => hazard.label).join(", ")} ${futureChanges.length === 1 ? "is" : "are"} expected to become more frequent, more likely or stronger by 2050, based on the levels set by the city.`
                : "Future changes follow the levels set by the city; review any missing levels before drawing conclusions."}{" "}
              {groups.length > 0 &&
                `The vulnerable groups identified are ${groups.map((group) => group.label.toLowerCase()).join(", ")}.`}
            </p>
          ) : (
            <p>No climate hazards have been selected. This report shows the information entered so far.</p>
          )}
          <p>
            {risks.length
              ? `The city has chosen ${risks.length} priority risks to act on first:`
              : "No priority risks have been selected yet."}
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
              are rated High or Very high today, and{" "}
              {
                risks.filter((risk) =>
                  ["high", "very_high"].includes(form.levels[`e1.${risk.id}.in_2050`]?.value),
                ).length
              }{" "}
              by 2050. Together they cover {new Set(risks.map((risk) => risk.hazardId)).size} of{" "}
              {hazards.length} hazards assessed.
            </p>
          )}
        </Section>
        <Section index={1}>
          <p>
            The assessment was led by {team[0]?.name ?? "the city’s CRVA team"}
            {team[0]?.occupation ? ` (${team[0].occupation})` : ""}.{" "}
            {form.value("a1.riverton_city.monitoring_team", "same") === "same"
              ? "The same team will track progress and report on risk reduction."
              : "The monitoring and reporting team is recorded in the baseline information."}
          </p>
          <p>
            {text("a1.riverton_city.description") ||
              "The assessment covers the official administrative boundary of the City of Riverton."}{" "}
            It looks at today and at 2050 under a medium scenario (SSP2-4.5). Every level is set by the city.
            Risk is understood as the combination of a hazard and its impact, following the IPCC.
          </p>
          <p>
            {form.terms.confirmed
              ? "The city confirmed its conversion to IPCC terminology."
              : "IPCC terminology has not yet been confirmed by the city."}{" "}
            This is generated version {version.version}; later changes do not change this version.
          </p>
          {!!noApply.length && (
            <>
              <p>
                The city marked {noApply.length} data points as not applicable. They are left out of rated
                results:
              </p>
              <ul>
                {noApply.map(([key, level]) => (
                  <li key={key}>
                    {reportAnswerName(form, key)}: {level.naReason || "No reason recorded"}
                  </li>
                ))}
              </ul>
            </>
          )}
          {!!lowConfidence.length && (
            <>
              <p>
                These {lowConfidence.length} answers have low confidence and should be checked in the next
                update:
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
          <div className={styles.map}>Map · Riverton within Meridia, with its river and wetland</div>
          {location ? (
            <p>{location}</p>
          ) : (
            <p className="muted">The optional location description has not been added.</p>
          )}
          <p>
            {RIVERTON_POPULATION.toLocaleString("en-GB")} people live in the city (Census 2022 · provided by
            OEF). {gender.women !== undefined && `${gender.women}% are women. `}
            {life.average !== undefined && `Average life expectancy is ${life.average} years.`}
          </p>
          <figure className={styles.figure}>
            <BarChart
              label="Age profile: share of residents in each age band"
              unit="%"
              data={age.bands.map((band) => ({ label: band.band, value: resultNumber(band.percent) }))}
            />
            <figcaption>Figure 1 · Share of residents by age</figcaption>
          </figure>
          {socio && <p>{socio}</p>}
          <p>
            {sectors.length} sectors were assessed:{" "}
            {sectors.map((sector) => sector.label).join(", ") || "none selected"}. {groups.length} vulnerable
            groups were identified: {groups.map((group) => group.label).join(", ") || "none selected"}.
          </p>
        </Section>
        <Section index={3}>
          <p>
            {hazards.length} climate hazards were assessed across today and 2050. The city rates how likely,
            how often and how strong each selected hazard is in the applicable period under a medium scenario.
          </p>
          <figure className={styles.figure}>
            <HazardSummary form={form} />
            <figcaption>Figure 2 · Hazard levels set by the city, today and in 2050</figcaption>
          </figure>
          <figure className={styles.figure}>
            <div className={styles.pair}>
              <div className="field-card">
                <h3>Temperature</h3>
                <p className="muted">Very hot days a year · today and 2050</p>
                <BarChart
                  label="Very hot days a year, today and in 2050"
                  data={[
                    { label: "Today", value: resultFigure(form, "b21.riverton_city.very_hot_days_today") },
                    ...["low", "medium", "high"].map((scenario) => ({
                      label: scenario,
                      value: resultFigure(form, `b21.${scenario}.very_hot_days`),
                    })),
                  ]}
                />
              </div>
              <div className="field-card">
                <h3>Rainfall</h3>
                <p className="muted">Change in yearly rainfall by 2050</p>
                <BarChart
                  label="Change in yearly rainfall by 2050"
                  unit="%"
                  data={["low", "medium", "high"].map((scenario) => ({
                    label: scenario,
                    value: resultFigure(form, `b21.${scenario}.rainfall_change`),
                  }))}
                />
              </div>
            </div>
            <figcaption>Figure 3 · Climate today and in 2050, by scenario</figcaption>
          </figure>
          {hazards.map((hazard) => (
            <div className={styles.line} key={hazard.id}>
              <h3>{hazard.label}</h3>
              <p>
                {text(`b12.${hazard.id}.description`) ||
                  text(`b22.${hazard.id}.description`) ||
                  "No description has been added."}
              </p>
              <p className={styles.muted}>
                {todayIds.has(hazard.id)
                  ? `Today: probability ${reportLevel(form, `b12.${hazard.id}.likelihood`)}, frequency ${reportLevel(form, `b12.${hazard.id}.frequency`)}, intensity ${reportLevel(form, `b12.${hazard.id}.intensity`)}.`
                  : "Not assessed today."}
              </p>
              <p className={styles.muted}>
                {futureIds.has(hazard.id)
                  ? `In 2050: probability ${reportLevel(form, `b22.medium.${hazard.id}.likelihood`)}, frequency ${reportLevel(form, `b22.medium.${hazard.id}.frequency`)}, intensity ${reportLevel(form, `b22.medium.${hazard.id}.intensity`)}.`
                  : "Not assessed in 2050."}
              </p>
            </div>
          ))}
          {!!hazards.length && (
            <div className={styles.pair}>
              <div className={styles.map}>Map · Hazard areas today</div>
              <div className={styles.map}>Map · Hazard areas in 2050, medium scenario</div>
            </div>
          )}
        </Section>
        <Section index={4}>
          <p>
            {text("c11.riverton_city.summary") ||
              "The tables show the impact level the city chose for each hazard and group or sector. Blank entries need further assessment."}
          </p>
          <figure className={styles.figure}>
            <ImpactHeatmap form={form} sectors={false} future={false} />
            <figcaption>Figure 4 · Impact on vulnerable groups today</figcaption>
          </figure>
          <figure className={styles.figure}>
            <ImpactHeatmap form={form} sectors future={false} />
            <figcaption>Figure 5 · Impact on sectors today</figcaption>
          </figure>
          {text("c12.riverton_city.summary") && <p>{text("c12.riverton_city.summary")}</p>}
          <p>{text("c21.medium.summary") || "The future assessment uses the medium scenario to 2050."}</p>
          {text("c22.medium.summary") && <p>{text("c22.medium.summary")}</p>}
          <details>
            <summary>See impacts in 2050</summary>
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
                <h3>{effect === "helps" ? "What helps the city adapt" : "What holds the city back"}</h3>
                {form.adaptiveFactors
                  .filter((factor) => factor.effect === effect)
                  .map((factor) => (
                    <div className={styles.line} key={factor.id}>
                      <strong>{factor.name}</strong>
                      <p>{text(`d1.${factor.id}.description`) || "No description added."}</p>
                      <span className="tag">{reportLevel(form, `d1.${factor.id}.strength`)}</span>
                    </div>
                  ))}
                {!form.adaptiveFactors.some((factor) => factor.effect === effect) && (
                  <p className="muted">No factors added.</p>
                )}
              </div>
            ))}
          </div>
        </Section>
        <Section index={6}>
          <p>
            The city chose and ranked {risks.length} of its {form.keyRisks.length} key risks:
          </p>
          <figure className={styles.figure}>
            <div className={styles.pair}>
              <div>
                <h3>Today</h3>
                <RiskMatrix form={form} future={false} />
              </div>
              <div>
                <h3>In 2050</h3>
                <RiskMatrix form={form} future />
              </div>
            </div>
            <figcaption>Figure 6 · Key risks by hazard likelihood (part B) and impact (part C)</figcaption>
          </figure>
          {risks.map((risk) => (
            <div className={styles.line} key={risk.id}>
              <strong>
                {risk.rank}. {risk.name}
              </strong>
              <p>{risk.reason || text(`e1.${risk.id}.description`) || "No explanation has been added."}</p>
              <p className={styles.muted}>
                {risk.today} today → {risk.future} in 2050.
              </p>
              {risk.whyToday && (
                <p>
                  <b>Why today:</b> {risk.whyToday}
                </p>
              )}
              {risk.whyFuture && (
                <p>
                  <b>Why by 2050:</b> {risk.whyFuture}
                </p>
              )}
            </div>
          ))}
          {!!form.keyRisks.filter((risk) => !form.priorityRiskIds.includes(risk.id)).length && (
            <p>
              Other key risks not prioritised:{" "}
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
              ? "Every required item is complete and confirmed. The assessment can be prepared for reporting."
              : "Some required items are missing or need confirmation. You can use this report to review the available results and the gaps below."}{" "}
            Supporting and context inputs can be added from the dashboard. The next update is due in{" "}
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
            <li>City boundary · National mapping agency · 2024 · provided by OEF</li>
            <li>Population census · National Statistics Office · 2022 · provided by OEF</li>
            {form.documents.map((document) => (
              <li key={document.documentId}>
                {form.taxonomy.licences.find((licence) => licence.id === document.details.licence)
                  ?.shareable ? (
                  <>
                    {document.details.title || document.file} ·{" "}
                    {document.details.publisher || "Publisher not entered"} ·{" "}
                    {document.details.year || "Year not entered"}
                  </>
                ) : (
                  "Internal source · identifying details excluded from shared exports"
                )}
              </li>
            ))}
          </ol>
        </Section>
        <Section index={9}>
          <p>
            The city’s priority risks are the starting point for the High Impact Action Prioritizer and the
            Climate Action Plan.
          </p>
          <div className={`${styles.row} ${styles.noPrint}`}>
            <button className="primary" onClick={onActionPlan}>
              Prepare priority risks for action planning →
            </button>
            <button className="secondary" onClick={() => form.go("dash")}>
              Back to dashboard view
            </button>
          </div>
        </Section>
      </article>
    </div>
  );
}

export function FactorTable({ form }: { form: AssessmentForm }) {
  return (
    <ReportTable label="Adaptive capacity factors">
      <table>
        <thead>
          <tr>
            <th scope="col">GCoM factor</th>
            <th scope="col">Your factor</th>
            <th scope="col">Effect</th>
            <th scope="col">How much</th>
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
              <td>{factor.effect === "holds" ? "Challenges" : "Helps"}</td>
              <td>{reportLevel(form, `d1.${factor.id}.strength`)}</td>
            </tr>
          ))}
        </tbody>
      </table>
      {!form.adaptiveFactors.length && <p className="muted">No adaptive capacity factors have been added.</p>}
    </ReportTable>
  );
}

export function UnknownAnswers({ form, reporting = false }: { form: AssessmentForm; reporting?: boolean }) {
  const unknown = reportUnknownAnswers(form);
  if (!unknown.length) return null;
  return (
    <section className={styles.unknownAnswers}>
      <h3>Explicit unknown answers</h3>
      <p>
        The city answered “Don’t know” for {unknown.length} input{unknown.length === 1 ? "" : "s"}. These
        answers are recorded separately from blank fields and are not assigned a severity or a direction of
        change.
      </p>
      {reporting && (
        <p>
          This preview preserves them as Unknown. Check the reporting requirements before external submission;
          this app does not verify whether GCoM accepts an unknown answer.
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
