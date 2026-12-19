"use client";

import { useState } from "react";
import { Draft } from "@/components/clima/suggestions";
import { LevelField, ScaleGuide, StepHeading } from "@/components/assessment/fields";
import { Dialog } from "@/components/dialog";
import type { AssessmentForm } from "@domain/workflow";
import { AREA, climateHazards, levelIsSet } from "@domain/climate-model";
import styles from "./climate.module.css";

import { Icon, Card, Text, Input, Sources, TextCard, Period, Strengthening } from "./fields";
import { Impacts, AffectedAreas, ScenarioSwitch } from "./impacts";
import { i18n } from "@/i18n";

const translate = i18n.getFixedT(null, "climate");
type Props = { form: AssessmentForm };

function ClimateToday({ form }: Props) {
  const weather = translate("national-weather-service-records");
  const indicators = (rows: { label: string; key: string; unit?: string; extra?: string }[]) => (
    <div className={styles.indicators}>
      {rows.map((row) => (
        <div className={styles.indicator} key={row.key}>
          <span>{row.label}</span>
          <Input
            form={form}
            name={`b11.${AREA}.${row.key}`}
            label={row.label}
            unit={row.unit}
            placeholder="—"
          />
          {row.extra ? (
            <>
              <span className="muted">{row.extra === "month" ? translate("month") : translate("year-2")}</span>
              <Input
                form={form}
                name={`b11.${AREA}.${row.key}`}
                part={row.extra}
                label={`${row.label}: ${row.extra}`}
                placeholder={row.extra === "month" ? "e.g. Jan" : "e.g. 2023"}
              />
            </>
          ) : (
            <>
              <span />
              <span />
            </>
          )}
        </div>
      ))}
    </div>
  );
  return (
    <>
      <StepHeading
        title={translate("b1-1-temperature-and-rainfall-today-and-in")}
        lead={translate("the-citys-usual-climate-today-and-how-it")}
        optional
      />
      <Card
        title={translate("temperature-today")}
        optional
        action={<Draft form={form} name={`b11.${AREA}.temperature_average`} />}
      >
        {indicators([
          { label: translate("yearly-average"), key: "temperature_average", unit: "°C" },
          { label: translate("hottest-month-average"), key: "temperature_hottest_month", unit: "°C", extra: "month" },
          { label: translate("highest-recorded"), key: "temperature_highest", unit: "°C", extra: "year" },
        ])}
        <Sources form={form} name={`b11.${AREA}.temperature_average`} hint={weather} />
      </Card>
      <Card title={translate("rainfall-today")} optional action={<Draft form={form} name={`b11.${AREA}.rainfall_year`} />}>
        {indicators([
          { label: translate("per-year"), key: "rainfall_year", unit: "mm" },
          { label: translate("wettest-months"), key: "wettest_months" },
          { label: translate("wettest-day"), key: "wettest_day", unit: "mm", extra: "year" },
        ])}
        <Sources form={form} name={`b11.${AREA}.rainfall_year`} hint={weather} />
      </Card>
      <Card
        title={translate("historic-trends")}
        optional
        action={<Draft form={form} name={`b11.${AREA}.historic_trends`} />}
      >
        <Period form={form} name={`b11.${AREA}.trend_baseline`} label={translate("baseline-from")} />
        <Text
          form={form}
          name={`b11.${AREA}.historic_trends`}
          label={translate("historic-trends")}
          placeholder={translate("how-have-temperature-and-rainfall-changed-since-the")}
          rows={2}
        />
        <Sources form={form} name={`b11.${AREA}.historic_trends`} hint={weather} />
      </Card>
      <TextCard
        form={form}
        title={translate("differences-by-season-and-area")}
        name={`b11.${AREA}.seasons`}
        optional
        hint={translate("the-climate-action-plan-or-urban-heat-island")}
        placeholder={translate("how-does-the-climate-differ-by-season-and")}
      />
      <Card title={translate("data-period")} optional>
        <Period form={form} name={`b11.${AREA}.data_period`} />
        <p className="muted">{translate("use-data-from-the-last-10-years-if")}</p>
      </Card>
    </>
  );
}

function FutureClimate({ form }: Props) {
  const scenarios = [...new Set(["medium", ...form.value<string[]>(`b21.${AREA}.scenarios`, ["medium"])])];
  const rows = form.taxonomy.scenarios.filter((s) => scenarios.includes(s.id));
  const hint = translate("national-climate-projections-or-the-national-adaptation-plan");
  return (
    <>
      <StepHeading
        title={translate("b2-1-future-temperature-and-rainfall-to-2050")}
        lead={translate("how-the-climate-may-change-under-different-futures")}
        optional
      />
      <Card title={translate("scenarios")} note={translate("pick-at-least-low-and-high")}>
        <div className={styles.checks}>
          {form.taxonomy.scenarios.map((s) => (
            <label key={s.id}>
              <input
                type="checkbox"
                checked={scenarios.includes(s.id)}
                disabled={s.id === "medium"}
                onChange={(event) =>
                  form.set(
                    `b21.${AREA}.scenarios`,
                    event.target.checked ? [...scenarios, s.id] : scenarios.filter((id) => id !== s.id),
                  )
                }
              />
              {s.label}
              {s.id === "medium" && <span className="muted"> {translate("required-2")}</span>}
            </label>
          ))}
        </div>
        <Sources form={form} name={`b21.${AREA}.scenarios`} hint={hint} />
      </Card>
      <Card
        title={translate("temperature-change-by-2050")}
        optional
        action={<Draft form={form} name="b21.medium.temperature_change" />}
      >
        <div className={styles.tableWrap}>
          <table className={styles.scenarioTable}>
            <thead>
              <tr>
                <th>{translate("scenario")}</th>
                <th>{translate("average-change")}</th>
                <th>
                  {translate("very-hot-days-today")}{" "}
                  {String(form.value<{ value?: number }>(`b21.${AREA}.very_hot_days_today`, {}).value ?? "—")}
                  )
                </th>
                <th>{translate("biggest-change")}</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((s) => (
                <tr key={s.id}>
                  <th scope="row">{s.label.split(" · ")[0]}</th>
                  <td>
                    <Input
                      form={form}
                      name={`b21.${s.id}.temperature_change`}
                      label={translate("average-change-2", { label: s.label })}
                      unit="°C"
                    />
                  </td>
                  <td>
                    <Input
                      form={form}
                      name={`b21.${s.id}.very_hot_days`}
                      label={translate("very-hot-days", { label: s.label })}
                      unit="days/yr"
                    />
                  </td>
                  <td>
                    <Input
                      form={form}
                      name={`b21.${s.id}.temperature_biggest_change`}
                      label={translate("biggest-temperature-change", { label: s.label })}
                      placeholder={translate("e-g-summer")}
                    />
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <Sources form={form} name="b21.medium.temperature_change" hint={hint} />
      </Card>
      <Card
        title={translate("rainfall-change-by-2050")}
        optional
        action={<Draft form={form} name="b21.medium.rainfall_change" />}
      >
        <div className={styles.tableWrap}>
          <table className={styles.scenarioTable}>
            <thead>
              <tr>
                <th>{translate("scenario")}</th>
                <th>{translate("yearly-rainfall")}</th>
                <th>{translate("very-heavy-rain-days")}</th>
                <th>{translate("biggest-change")}</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((s) => (
                <tr key={s.id}>
                  <th scope="row">{s.label.split(" · ")[0]}</th>
                  <td>
                    <Input
                      form={form}
                      name={`b21.${s.id}.rainfall_change`}
                      label={translate("yearly-rainfall-2", { label: s.label })}
                      unit="%"
                    />
                  </td>
                  <td>
                    <Input
                      form={form}
                      name={`b21.${s.id}.heavy_rain_days`}
                      label={translate("very-heavy-rain-days-2", { label: s.label })}
                      placeholder={translate("e-g-10")}
                    />
                  </td>
                  <td>
                    <Input
                      form={form}
                      name={`b21.${s.id}.rainfall_biggest_change`}
                      label={translate("biggest-rainfall-change", { label: s.label })}
                      placeholder={translate("e-g-autumn")}
                    />
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <Sources form={form} name="b21.medium.rainfall_change" hint={hint} />
      </Card>
      <TextCard
        form={form}
        title={translate("models-and-method")}
        name={`b21.${AREA}.models_and_method`}
        optional
        hint={translate("the-national-adaptation-plan-or-the-projections-technical")}
        placeholder={translate("which-climate-models-baseline-and-method-were-used")}
      />
    </>
  );
}

function Hazards({ form }: Props) {
  const future = form.step === "b22";
  const step = future ? "b22" : "b12";
  const listKey = `${step}.${AREA}.hazards`;
  const hazards = climateHazards(form, future);
  const [selected, select] = useState("");
  const [adding, setAdding] = useState(false);
  const [scenario, setScenario] = useState("medium");
  const hazard = hazards.find((h) => h.id === selected) ?? hazards[0];
  const available = form.taxonomy.hazards.filter((h) => !hazards.some((item) => item.id === h.id));
  const base = hazard ? `${step}.${future ? `${scenario}.` : ""}${hazard.id}` : "";
  const descriptionKey = hazard ? `${step}.${hazard.id}.description` : "";
  const description = hazard
    ? form.value<string>(descriptionKey, future ? form.value(`b12.${hazard.id}.description`, "") : "")
    : "";
  return (
    <>
      <StepHeading
        title={future ? translate("b2-2-hazards-in-2050") : translate("b1-2-hazards-affecting-the-city-today")}
        lead={
          future
            ? translate("how-each-hazard-may-change-by-2050-you")
            : form.clima
              ? translate("describe-each-hazard-and-rate-it-you-choose")
              : translate("describe-each-hazard-and-rate-it-you-choose-2")
        }
      />
      <Card title={future ? translate("hazards-in-2050") : translate("hazards")} action={<Draft form={form} name={listKey} />}>
        {hazards.length ? (
          <div className={styles.hazards}>
            {hazards.map((h) => {
              const key = `${step}.${future ? `${scenario}.` : ""}${h.id}`;
              const done =
                ["likelihood", "frequency", "intensity"].every((d) => levelIsSet(form, `${key}.${d}`)) &&
                (!future || Boolean(form.value(`${key}.timescale`, "")));
              const desc = form.value(
                `${step}.${h.id}.description`,
                future ? form.value(`b12.${h.id}.description`, "") : "",
              );
              return (
                <div className={`${styles.hazard} ${hazard?.id === h.id ? styles.selected : ""}`} key={h.id}>
                  <button
                    className={styles.hazardChoose}
                    aria-pressed={hazard?.id === h.id}
                    onClick={() => select(h.id)}
                  >
                    <strong>{h.label}</strong>
                    <span className={styles.status}>
                      <Icon kind={done ? "check" : "chart"} />
                      {done ? translate("scales-picked") : translate("pick-scales")}
                    </span>
                    <span className={styles.status}>
                      <Icon kind="file" />
                      {form.clima
                        ? translate("draft-ready-to-review")
                        : desc
                          ? translate("description-added")
                          : translate("write-description")}
                    </span>
                  </button>
                  <button
                    className={styles.remove}
                    aria-label={translate("remove", { label: h.label })}
                    title={translate("remove", { label: h.label })}
                    onClick={() =>
                      form.set(
                        listKey,
                        hazards.filter((item) => item.id !== h.id).map((item) => item.id),
                      )
                    }
                  >
                    <Icon kind="trash" />
                  </button>
                </div>
              );
            })}
            {available.length > 0 && (
              <button className={`${styles.hazard} ${styles.add}`} onClick={() => setAdding(true)}>
                <strong>{translate("add-another-hazard")}</strong>
                <span>{translate("from-the-crva-common-taxonomy")}</span>
              </button>
            )}
          </div>
        ) : (
          <>
            <p className="muted">
              {future
                ? translate("your-hazards-from-hazards-today-are-copied-here")
                : translate("pick-the-hazards-that-affect-your-city-from")}
            </p>
            <button
              className="secondary"
              onClick={() =>
                future && climateHazards(form).length
                  ? form.set(
                      listKey,
                      climateHazards(form).map((h) => h.id),
                    )
                  : setAdding(true)
              }
            >
              {future ? translate("copy-my-hazards-from-hazards-today") : translate("add-a-hazard")}
            </button>
            <p className="muted">
              {future
                ? translate("no-hazards-yet")
                : translate("no-hazards-yet-add-the-hazards-that-affect")}
            </p>
          </>
        )}
        {form.clima && hazards.length > 0 && <Sources form={form} name={listKey} />}
      </Card>
      {hazard && (
        <>
          <Card
            title={translate("description")}
            action={<Draft form={form} name={future ? `b12.${hazard.id}.description` : descriptionKey} />}
          >
            <textarea
              className={styles.text}
              aria-label={translate("description-of", { label: hazard.label })}
              rows={3}
              value={description ?? ""}
              placeholder={translate("describe-this-hazard-in-the-city")}
              onChange={(event) => form.set(descriptionKey, event.target.value)}
            />
            <Sources form={form} name={future ? `b12.${hazard.id}.description` : descriptionKey} />
          </Card>
          <Card title={translate("levels")} action={<ScaleGuide form={form} />}>
            {future && <ScenarioSwitch form={form} selected={scenario} change={setScenario} />}
            {(
              [
                ["likelihood", translate("how-likely-is-it"), translate("probability")],
                ["frequency", translate("how-often-does-it-happen"), translate("frequency")],
                ["intensity", translate("how-strong-is-it"), translate("intensity")],
              ] as const
            ).map(([dimension, question, hint]) => (
              <LevelField
                key={`${base}.${dimension}`}
                form={form}
                name={`${base}.${dimension}`}
                label={question}
                hint={hint}
                reasonKey={`${base}.${dimension}_reason`}
              />
            ))}
            {future && (
              <>
                <div className={styles.question}>
                  <div>
                    <strong>{translate("when-will-the-change-show")}</strong>
                    <span className="muted">{translate("timescale")}</span>
                  </div>
                  <div className={styles.answer}>
                    <div className={styles.scale} role="radiogroup" aria-label={translate("timescale-2", { label: hazard.label })}>
                      {form.taxonomy.timescales.map((t) => (
                        <button
                          key={t.id}
                          role="radio"
                          aria-checked={form.value(`${base}.timescale`, "") === t.id}
                          onClick={() => form.set(`${base}.timescale`, t.id)}
                        >
                          {t.label}
                        </button>
                      ))}
                    </div>
                    {form.clima && <Sources form={form} name={`${base}.timescale`} />}
                  </div>
                </div>
                <Card title={translate("heat-map-in-2050-scenario", { scenario })}>
                  <div className={styles.map}>{translate("map-where-heat-will-be-highest-in-2050")}</div>
                </Card>
              </>
            )}
          </Card>
        </>
      )}
      <Strengthening form={form} step={step} />
      {adding && (
        <Dialog title={translate("add-a-hazard-2")} onClose={() => setAdding(false)}>
          <p>{translate("pick-the-hazards-that-affect-your-city-from")}</p>
          <div className={styles.picker}>
            {available.map((h) => (
              <button
                key={h.id}
                className="secondary"
                onClick={() => {
                  form.set(listKey, [...hazards.map((item) => item.id), h.id]);
                  select(h.id);
                  setAdding(false);
                }}
              >
                {h.label} <span>+</span>
              </button>
            ))}
          </div>
        </Dialog>
      )}
    </>
  );
}

export function ClimateSteps({ form }: Props) {
  return (
    <div className={styles.root}>
      {form.step === "b11" ? (
        <ClimateToday form={form} />
      ) : form.step === "b21" ? (
        <FutureClimate form={form} />
      ) : form.step === "b12" || form.step === "b22" ? (
        <Hazards key={form.step} form={form} />
      ) : form.step === "c13" || form.step === "c23" ? (
        <AffectedAreas key={form.step} form={form} />
      ) : (
        <Impacts key={`${form.step}:${form.impactKey ?? ""}`} form={form} />
      )}
    </div>
  );
}
