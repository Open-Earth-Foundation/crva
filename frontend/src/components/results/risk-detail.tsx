"use client";

import {
  dashboardRiskEntries, resultLevelLabel, resultLevelRank, resultNumber, resultReason, resultRiskNames, resultText,
} from "@domain/results-model";
import { type AssessmentForm } from "@domain/workflow";

import { LevelMeter, LevelPill } from "./charts";
import styles from "./results.module.css";
import { i18n } from "@/i18n";

const t = i18n.getFixedT(null, "results");

export function displayNumber(value: unknown, suffix = ""): string {
  const number = resultNumber(value);
  return number === null ? t("not-provided") : `${number.toLocaleString("en-GB")}${suffix}`;
}

export function YearSwitch({ future, onChange, label }: { future: boolean; onChange: (future: boolean) => void; label: string; }) {
  return (
    <div className={styles.yearSwitch} role="group" aria-label={t("today-or-2050", { label })}>
      <button type="button" className={future ? "secondary" : "primary"} aria-pressed={!future} onClick={() => onChange(false)}>
        {t("today-2")}
      </button>
      <button type="button" className={future ? "primary" : "secondary"} aria-pressed={future} onClick={() => onChange(true)}>
        {t("year-2050")}
      </button>
    </div>
  );
}

export function SourceLabel({ form, name }: { form: AssessmentForm; name: string }) {
  const source = form.answers[name]?.sourceLink;
  const matched = source ? form.documents.find((document) => document.documentId === source) : undefined;
  return source ? (<span className={styles.source}>▤ {matched?.details.title || matched?.file || source}</span>) : null;
}

export function RiskDetail({ form, selectedId, future }: { form: AssessmentForm; selectedId: string; future: boolean; }) {
  const today = dashboardRiskEntries(form, false).find((entry) => entry.risk.id === selectedId);
  const later = dashboardRiskEntries(form, true).find((entry) => entry.risk.id === selectedId);
  const selected = future ? later : today;
  if (!selected || !today || !later)
    return (<div className={styles.empty}>{t("select-a-risk-in-the-matrix-to-see")}</div>);
  const { risk } = selected;
  const names = resultRiskNames(form, risk);
  const period = future ? "in_2050" : "today";
  const riskKey = `e1.${risk.id}.${period}`;
  const whyRisk = `e1.${risk.id}.${future ? "why_2050" : "why_today"}`;
  return (
    <div className={styles.riskDetail} aria-live="polite">
      <span className={styles.kicker}>
        {selected.priority ? t("priority-risk", { number: selected.number }) : t("key-risk-not-prioritised-2")}
      </span>
      <h3>{risk.name}</h3>
      <p className={styles.small}>{names.hazard} → {names.receptors.join(" · ") || t("no-receptor-selected")}</p>
      <p>{resultText(form, `e1.${risk.id}.description`) || risk.expertNote || t("no-description-given")}</p>
      <div className={styles.riskMetrics}>
        {[
          { title: t("how-likely-3", { hazard: names.hazard }), now: today.likelihood?.value, future: later.likelihood?.value },
          {
            title: t("impact-on-2", { value1: names.receptors.join(" · ") || t("selected-receptors") }),
            now: today.impact?.value, future: later.impact?.value,
          },
          { title: t("risk-level"), now: form.levels[`e1.${risk.id}.today`]?.value, future: form.levels[`e1.${risk.id}.in_2050`]?.value },
        ].map((metric, index) => (
          <div key={metric.title}>
            <span className={styles.kicker}>{metric.title}</span>
            <span className={styles.small}>{t("today-2")}</span>
            {index === 2 ? (<LevelPill form={form} value={metric.now} />) : (
              <>
                <b>{resultLevelLabel(form, metric.now)}</b>
                <LevelMeter form={form} value={metric.now} label={t("today-3", { title: metric.title })} />
              </>
            )}
            <span className={styles.small}>{t("by-2050")}</span>
            {index === 2 ? (<LevelPill form={form} value={metric.future} />) : (
              <>
                <b>
                  {resultLevelLabel(form, metric.future)}
                  {resultLevelRank(metric.now) >= 0 && resultLevelRank(metric.future) > resultLevelRank(metric.now) ? " ↑" : ""}
                </b>
                <LevelMeter form={form} value={metric.future} label={t("by-2050-2", { title: metric.title })} />
              </>
            )}
          </div>
        ))}
      </div>
      <p className={styles.small}>
        {t("placed-by-your-answers-how-likely-in-part")}
        {names.receptors.length > 1 ? t("the-matrix-uses-the-highest-applicable-impact-across") : ""}
      </p>
      {[
        {
          title: t("why-this-likelihood", { hazard: names.hazard, value2: future ? t("in-2050") : t("today") }),
          key: selected.likelihoodKey,
        },
        { title: t("why-this-impact", { value1: future ? t("in-2050") : t("today") }), key: selected.impactKey },
        { title: t("why-this-risk-level", { value1: future ? t("in-2050") : t("today") }), key: riskKey, answer: whyRisk },
      ].map((item) => (
        <div className={styles.reason} key={item.title}>
          <span className={styles.kicker}>{item.title}</span>
          <p>{item.key ? resultReason(form, item.key, item.answer) : t("no-applicable-impact-rated")}</p>
          {item.key && form.levels[item.key]?.confidence && (
            <span className="tag">{form.levels[item.key].confidence} {t("confidence")}</span>
          )}
          {item.key && <SourceLabel form={form} name={item.answer ?? item.key} />}
        </div>
      ))}
    </div>
  );
}
