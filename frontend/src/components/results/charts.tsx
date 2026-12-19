"use client";

import { climateHazards, climateReceptors, impactBase } from "@domain/climate-model";
import {
  dashboardHazards,
  dashboardRiskEntries,
  resultBand,
  resultLevelLabel,
  resultLevelRank,
  resultReason,
  RESULT_LEVELS,
} from "@domain/results-model";
import type { AssessmentForm } from "@domain/workflow";

import styles from "./results.module.css";
import { i18n } from "@/i18n";

const translate = i18n.getFixedT(null, "results");

export function LevelPill({ form, value }: { form: AssessmentForm; value: string | undefined }) {
  return (
    <span className={styles.levelPill} data-level={value ?? "unset"}>
      {resultLevelLabel(form, value)}
    </span>
  );
}

export function LevelMeter({
  form,
  value,
  label,
}: {
  form: AssessmentForm;
  value: string | undefined;
  label: string;
}) {
  const rank = resultLevelRank(value);
  return (
    <span className={styles.meterWrap}>
      <span
        className={styles.meter}
        role="img"
        aria-label={`${label}: ${resultLevelLabel(form, value)}`}
        data-level={value}
      >
        {RESULT_LEVELS.map((level, index) => (
          <i key={level} data-filled={rank >= index} />
        ))}
      </span>
    </span>
  );
}

export function RiskMatrix({
  form,
  future,
  selectedId,
  onSelect,
}: {
  form: AssessmentForm;
  future: boolean;
  selectedId?: string;
  onSelect?: (id: string) => void;
}) {
  const entries = dashboardRiskEntries(form, future);
  const unplaced = entries.filter((entry) => entry.x < 0 || entry.y < 0);
  return (
    <div className={styles.matrix} role="group" aria-label={translate("risk-matrix", { value1: future ? translate("in-2050") : translate("today") })}>
      <span className={styles.yAxis}>{translate("how-likely")}</span>
      <div className={styles.matrixGrid}>
        {[4, 3, 2, 1, 0].flatMap((y) =>
          RESULT_LEVELS.map((impact, x) => (
            <div
              key={`${x}-${y}`}
              className={styles.matrixCell}
              data-band={resultBand(y, x)}
              title={translate("likelihood-impact", { value1: resultLevelLabel(form, RESULT_LEVELS[y]), value2: resultLevelLabel(form, impact) })}
            >
              {entries
                .filter((entry) => entry.x === x && entry.y === y)
                .map((entry) => {
                  const label = translate("risk-likelihood-impact", { number: entry.number, name: entry.risk.name, value3: resultLevelLabel(form, entry.likelihood?.value), value4: resultLevelLabel(form, entry.impact?.value) });
                  const className = `${styles.riskDot} ${!entry.priority ? styles.otherRisk : ""}`;
                  return onSelect ? (
                    <button
                      type="button"
                      className={className}
                      key={entry.risk.id}
                      aria-label={label}
                      aria-pressed={entry.risk.id === selectedId}
                      data-level={form.levels[`e1.${entry.risk.id}.${future ? "in_2050" : "today"}`]?.value}
                      onClick={() => onSelect(entry.risk.id)}
                    >
                      {entry.number}
                    </button>
                  ) : (
                    <span
                      className={className}
                      key={entry.risk.id}
                      aria-label={label}
                      data-level={form.levels[`e1.${entry.risk.id}.${future ? "in_2050" : "today"}`]?.value}
                    >
                      {entry.number}
                    </span>
                  );
                })}
            </div>
          )),
        )}
      </div>
      <span className={styles.xAxis}>{translate("how-big-the-impact-is")}</span>
      <div className={styles.matrixLegend}>
        <span>
          <i className={styles.riskDot} data-level="high">
            {translate("year-1")}
          </i>{" "}
          {translate("priority-risk-coloured-by-the-level-the-city")}
        </span>
        <span>
          <i className={`${styles.riskDot} ${styles.otherRisk}`}>{translate("year-6")}</i> {translate("key-risk-not-prioritised")}
        </span>
      </div>
      {unplaced.length > 0 && (
        <p className={styles.small}>
          {translate("not-plotted")} {unplaced.map((entry) => entry.risk.name).join("; ")}{translate("a-rated-likelihood-and-applicable-impact-are-needed")}
        </p>
      )}
      {!entries.length && <p className={styles.small}>{translate("no-key-risks-added-yet-add-them-in")}</p>}
    </div>
  );
}

export function ImpactHeatmap({
  form,
  sectors,
  future,
}: {
  form: AssessmentForm;
  sectors: boolean;
  future: boolean;
}) {
  const hazards = climateHazards(form, future);
  const futureHazardIds = new Set(climateHazards(form, true).map((hazard) => hazard.id));
  const receptors = climateReceptors(form, sectors);
  const step = future ? (sectors ? "c22" : "c21") : sectors ? "c12" : "c11";
  const futureStep = sectors ? "c22" : "c21";
  if (!hazards.length || !receptors.length)
    return (
      <p className={styles.empty}>
        {translate("add-hazards-and")} {sectors ? "sectors" : translate("vulnerable-groups")} {translate("to-see-their-impact-levels")}
      </p>
    );
  return (
    <div className={styles.tableScroll}>
      <table
        className={styles.heatmap}
        aria-label={translate("impact-on", { value1: sectors ? translate("sectors") : translate("vulnerable-groups"), value2: future ? translate("in-2050") : translate("today") })}
      >
        <thead>
          <tr>
            <th scope="col">
              <span className={styles.sr}>{sectors ? translate("sector") : translate("group")}</span>
            </th>
            {hazards.map((hazard) => (
              <th key={hazard.id} scope="col">
                {hazard.label}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {receptors.map((receptor) => (
            <tr key={receptor.id}>
              <th scope="row">{receptor.label}</th>
              {hazards.map((hazard) => {
                const key = `${impactBase(step, hazard.id, receptor.id)}.impact`;
                const level = form.levels[key];
                const nowRank = resultLevelRank(level?.value),
                  laterRank = resultLevelRank(
                    form.levels[`${impactBase(futureStep, hazard.id, receptor.id)}.impact`]?.value,
                  );
                const increases =
                  !future && futureHazardIds.has(hazard.id) && nowRank >= 0 && laterRank > nowRank;
                return (
                  <td key={hazard.id}>
                    <span
                      className={styles.heatCell}
                      data-level={level?.value ?? "unset"}
                      title={
                        level?.value === "N/A"
                          ? translate("not-applicable", { value1: level.naReason || translate("no-reason-given") })
                          : resultReason(form, key)
                      }
                    >
                      {resultLevelLabel(form, level?.value)}
                      {increases && (
                        <span
                          aria-label={translate("increases-to-in-2050", { value1: resultLevelLabel(form, form.levels[`${impactBase(futureStep, hazard.id, receptor.id)}.impact`]?.value) })}
                        >
                          {" "}
                          ↑
                        </span>
                      )}
                      {level?.confidence === "low" && (
                        <span className={styles.lowConfidence} aria-label={translate("low-confidence")}>
                          {" "}
                          ?
                        </span>
                      )}
                    </span>
                  </td>
                );
              })}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

export function HazardSummary({ form }: { form: AssessmentForm }) {
  const hazards = dashboardHazards(form);
  const todayIds = new Set(climateHazards(form).map((hazard) => hazard.id)),
    futureIds = new Set(climateHazards(form, true).map((hazard) => hazard.id));
  if (!hazards.length) return <p className={styles.empty}>{translate("no-hazards-selected-in-part-b")}</p>;
  return (
    <div className={styles.hazardCards}>
      {hazards.map((hazard) => (
        <article className={styles.card} key={hazard.id}>
          <h3>{hazard.label}</h3>
          <p className={styles.small}>
            {futureIds.has(hazard.id)
              ? form.value<string>(`b22.medium.${hazard.id}.timescale`, translate("time-of-change-not-provided"))
              : translate("not-assessed-in-2050")}
          </p>
          <div className={styles.hazardColumnHead}>
            <span>{translate("today-2")}</span>
            <span>{translate("by-2050")}</span>
          </div>
          {[
            ["likelihood", translate("how-likely-2")],
            ["frequency", translate("how-often")],
            ["intensity", translate("how-strong")],
          ].map(([dimension, label]) => {
            const now = todayIds.has(hazard.id)
                ? form.levels[`b12.${hazard.id}.${dimension}`]?.value
                : undefined,
              later = futureIds.has(hazard.id)
                ? form.levels[`b22.medium.${hazard.id}.${dimension}`]?.value
                : undefined;
            return (
              <div key={dimension} className={styles.hazardMeasure}>
                <b>{label}</b>
                <div>
                  {[
                    [now, "today"],
                    [later, translate("in-2050")],
                  ].map(([value, period]) => (
                    <span key={period}>
                      <LevelMeter form={form} value={value} label={`${hazard.label}: ${label} ${period}`} />
                      <span>
                        {!(period === "today" ? todayIds : futureIds).has(hazard.id)
                          ? translate("not-assessed")
                          : resultLevelLabel(form, value)}
                        {period === "in 2050" &&
                        resultLevelRank(now) >= 0 &&
                        resultLevelRank(later) > resultLevelRank(now)
                          ? " ↑"
                          : ""}
                      </span>
                    </span>
                  ))}
                </div>
              </div>
            );
          })}
          <details className={styles.reasonAccordion}>
            <summary>{translate("why-these-levels")}</summary>
            {[false, true]
              .filter((future) => (future ? futureIds : todayIds).has(hazard.id))
              .flatMap((future) =>
                ["likelihood", "frequency", "intensity"].map((dimension) => {
                  const key = `${future ? "b22.medium" : "b12"}.${hazard.id}.${dimension}`;
                  const level = form.levels[key];
                  return (
                    <div key={key} className={styles.reason}>
                      <span className={styles.kicker}>
                        {dimension} {future ? translate("in-2050") : "today"}
                      </span>
                      <p>{resultReason(form, key)}</p>
                      {level?.confidence && <span className="tag">{level.confidence} {translate("confidence")}</span>}
                    </div>
                  );
                }),
              )}
          </details>
        </article>
      ))}
    </div>
  );
}

export type BarDatum = { label: string; value: number | null; displayValue?: string };

export function GenderChart({ data }: { data: BarDatum[] }) {
  const present = data.filter((item): item is { label: string; value: number } => item.value !== null);
  const total = present.reduce((sum, item) => sum + Math.max(0, item.value), 0);
  if (!data.some((item) => item.value !== null || item.displayValue))
    return (
      <div className={styles.chartEmpty}>
        <p>{translate("not-provided")}</p>
        <span className={styles.small}>{translate("share-of-residents-by-gender")}</span>
      </div>
    );
  const colors = ["#1c3567", "#007b9e", "#e4ad1b"];
  return (
    <div className={styles.genderChart}>
      <svg
        viewBox="0 0 180 180"
        role="img"
        aria-label={translate("gender-profile", { value1: data.map((item) => `${item.label} ${item.displayValue ? `${item.displayValue}%` : item.value === null ? translate("not-provided-2") : `${item.value}%`}`).join(", ") })}
      >
        <title>{translate("share-of-residents-by-gender")}</title>
        <circle cx="90" cy="90" r="60" fill="none" stroke="#eeeff3" strokeWidth="26" />
        {present.map((item, index) => {
          const length = (Math.max(0, item.value) / Math.max(100, total)) * 100;
          const start =
            (present.slice(0, index).reduce((sum, previous) => sum + Math.max(0, previous.value), 0) /
              Math.max(100, total)) *
            100;
          return (
            <circle
              key={item.label}
              cx="90"
              cy="90"
              r="60"
              fill="none"
              pathLength="100"
              stroke={colors[data.findIndex((datum) => datum.label === item.label) % colors.length]}
              strokeWidth="26"
              strokeDasharray={`${length} ${100 - length}`}
              strokeDashoffset={-start}
              transform="rotate(-90 90 90)"
            >
              <title>
                {item.label}: {item.value}%
              </title>
            </circle>
          );
        })}
        <text x="90" y="87" textAnchor="middle">
          {translate("gender")}
        </text>
        <text x="90" y="106" textAnchor="middle">
          {translate("of-residents")}
        </text>
      </svg>
      <ul>
        {data.map((item, index) => (
          <li key={item.label}>
            <i style={{ background: colors[index % colors.length] }} aria-hidden="true" />
            <span>{item.label}</span>
            <b>
              {item.displayValue
                ? `${item.displayValue}%`
                : item.value === null
                  ? translate("not-provided")
                  : `${item.value}%`}
            </b>
          </li>
        ))}
      </ul>
      {data.some((item) => item.displayValue) && (
        <p className={styles.small}>
          {translate("bounded-shares-are-shown-as-entered-no-exact")}
        </p>
      )}
      {total > 100 && (
        <p className={styles.small}>{translate("entered-shares-total")} {total}{translate("review-the-population-profile")}</p>
      )}
    </div>
  );
}

export function BarChart({
  data,
  label,
  unit = "",
  selected,
  onSelect,
}: {
  data: BarDatum[];
  label: string;
  unit?: string;
  selected?: string;
  onSelect?: (label: string) => void;
}) {
  const values = data.map((item) => item.value).filter((value): value is number => value !== null);
  if (!values.length)
    return (
      <div className={styles.chartEmpty}>
        <p>{translate("not-provided")}</p>
        <span className={styles.small}>{label}</span>
      </div>
    );
  const min = Math.min(0, ...values),
    max = Math.max(0, ...values);
  const range = max - min || 1;
  const zeroY = 166 - ((0 - min) / range) * 136;
  const colWidth = 340 / Math.max(data.length, 1);
  return (
    <div className={styles.barChart}>
      <svg viewBox="0 0 400 210" role={onSelect ? "group" : "img"} aria-label={label}>
        <title>{label}</title>
        <line x1="42" y1={zeroY} x2="386" y2={zeroY} stroke="#b6c1d8" />
        <text x="36" y="23" textAnchor="end">
          {max}
        </text>
        <text x="36" y="171" textAnchor="end">
          {min}
        </text>
        {data.map((item, index) => {
          const x = 48 + index * colWidth,
            y = item.value === null ? zeroY : 166 - ((item.value - min) / range) * 136;
          const name = `${item.label}: ${item.value === null ? translate("not-provided") : `${item.value}${unit}`}`;
          return (
            <g
              key={item.label}
              className={onSelect ? styles.chartButton : undefined}
              role={onSelect ? "button" : undefined}
              aria-label={name}
              aria-pressed={onSelect ? item.label === selected : undefined}
              tabIndex={onSelect ? 0 : undefined}
              onClick={onSelect ? () => onSelect(item.label) : undefined}
              onKeyDown={
                onSelect
                  ? (event) => {
                      if (event.key === "Enter" || event.key === " ") {
                        event.preventDefault();
                        onSelect(item.label);
                      }
                    }
                  : undefined
              }
            >
              <title>{name}</title>
              {item.value !== null && (
                <rect
                  x={x}
                  y={Math.min(y, zeroY)}
                  width={Math.max(14, colWidth - 24)}
                  height={Math.max(1, Math.abs(zeroY - y))}
                  rx="3"
                  fill={item.label === selected ? "#1c3567" : "#007b9e"}
                />
              )}
              <text
                x={x + (colWidth - 24) / 2}
                y={item.value === null ? zeroY - 8 : item.value >= 0 ? y - 8 : y + 15}
                textAnchor="middle"
              >
                {item.value === null ? "—" : item.value}
              </text>
              <text x={x + (colWidth - 24) / 2} y="196" textAnchor="middle">
                {item.label}
              </text>
            </g>
          );
        })}
      </svg>
    </div>
  );
}
