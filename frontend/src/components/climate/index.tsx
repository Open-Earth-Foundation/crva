"use client";

import { Button, Checkbox, Radio, RadioGroup, Table, IconButton } from "@open-earth-foundation/gds-react";
import { useState } from "react";
import { Draft } from "@/components/clima/suggestions";
import { LevelField, ScaleGuide, SourceLink, StepHeading } from "@/components/assessment/fields";
import { Dialog } from "@/components/dialog";
import { areaKey, type AssessmentForm } from "@domain/workflow";
import { climateHazards, levelIsSet } from "@domain/climate-model";
import { FieldLabel } from "@/components/gds-helpers";
import styles from "./climate.module.css";

import { Icon, Card, Text, Input, TextCard, Period, Strengthening } from "./fields";
import { Impacts, AffectedAreas, ScenarioSwitch } from "./impacts";
import { useTranslation } from "react-i18next";

type Props = { form: AssessmentForm };

const extras = { month: { text: "month", example: "e-g-jan" }, year: { text: "year-2", example: "e-g-2023" } } as const;

function ClimateToday({ form }: Props) {
  const { t } = useTranslation("climate");
  const weather = t("national-weather-service-records");
  const indicators = (rows: { label: string; key: string; unit?: string; extra?: "month" | "year" }[]) => (
    <div className={styles.indicators}>
      {rows.map((row) => (
        <div className={styles.indicator} key={row.key}>
          <span>{row.label}</span>
          <Input form={form} name={areaKey(form, "b11", row.key)} label={row.label} unit={row.unit} placeholder="—" />
          {row.extra ? (
            <>
              <span className="muted">{t(extras[row.extra].text)}</span>
              <Input form={form} name={areaKey(form, "b11", row.key)} part={row.extra} label={`${row.label}: ${t(extras[row.extra].text)}`}
                placeholder={t(extras[row.extra].example)} />
            </>
          ) : (<><span /><span /></>)}
        </div>
      ))}
    </div>
  );
  return (
    <>
      <StepHeading title={t("b1-1-temperature-and-rainfall-today-and-in")} lead={t("the-citys-usual-climate-today-and-how-it")}
        optional />
      <Card title={t("temperature-today")} optional action={<Draft form={form} name={areaKey(form, "b11", "temperature_average")} />}>
        {indicators([
          { label: t("yearly-average"), key: "temperature_average", unit: "°C" },
          { label: t("hottest-month-average"), key: "temperature_hottest_month", unit: "°C", extra: "month" },
          { label: t("highest-recorded"), key: "temperature_highest", unit: "°C", extra: "year" },
        ])}
        <SourceLink form={form} name={areaKey(form, "b11", "temperature_average")} hint={weather} />
      </Card>
      <Card title={t("rainfall-today")} optional action={<Draft form={form} name={areaKey(form, "b11", "rainfall_year")} />}>
        {indicators([
          { label: t("per-year"), key: "rainfall_year", unit: "mm" },
          { label: t("wettest-months"), key: "wettest_months" },
          { label: t("wettest-day"), key: "wettest_day", unit: "mm", extra: "year" },
        ])}
        <SourceLink form={form} name={areaKey(form, "b11", "rainfall_year")} hint={weather} />
      </Card>
      <Card title={t("historic-trends")} optional action={<Draft form={form} name={areaKey(form, "b11", "historic_trends")} />}>
        <Period form={form} name={areaKey(form, "b11", "trend_baseline")} label={t("baseline-from")} />
        <Text form={form} name={areaKey(form, "b11", "historic_trends")} label={t("historic-trends")}
          placeholder={t("how-have-temperature-and-rainfall-changed-since-the")} rows={2} />
        <SourceLink form={form} name={areaKey(form, "b11", "historic_trends")} hint={weather} />
      </Card>
      <TextCard form={form} title={t("differences-by-season-and-area")} name={areaKey(form, "b11", "seasons")} optional
        hint={t("the-climate-action-plan-or-urban-heat-island")} placeholder={t("how-does-the-climate-differ-by-season-and")}
      />
      <Card title={t("data-period")} optional>
        <Period form={form} name={areaKey(form, "b11", "data_period")} />
        <p className="muted">{t("use-data-from-the-last-10-years-if")}</p>
      </Card>
    </>
  );
}

function FutureClimate({ form }: Props) {
  const { t } = useTranslation("climate");
  const scenarios = [...new Set(["medium", ...form.value<string[]>(areaKey(form, "b21", "scenarios"), ["medium"])])];
  const rows = form.taxonomy.scenarios.filter((s) => scenarios.includes(s.id));
  const today = form.value<{ value?: number }>(areaKey(form, "b21", "very_hot_days_today"), {}).value ?? "—";
  const projections = [
    { title: t("temperature-change-by-2050"), fields: [
      { key: "temperature_change", heading: t("average-change"), caption: "average-change-2", unit: "°C" },
      { key: "very_hot_days", heading: `${t("very-hot-days-today")} ${today})`, caption: "very-hot-days", unit: "days/yr" },
      { key: "temperature_biggest_change", heading: t("biggest-change"), caption: "biggest-temperature-change", placeholder: t("e-g-summer") },
    ] },
    { title: t("rainfall-change-by-2050"), fields: [
      { key: "rainfall_change", heading: t("yearly-rainfall"), caption: "yearly-rainfall-2", unit: "%" },
      { key: "heavy_rain_days", heading: t("very-heavy-rain-days"), caption: "very-heavy-rain-days-2", placeholder: t("e-g-10") },
      { key: "rainfall_biggest_change", heading: t("biggest-change"), caption: "biggest-rainfall-change", placeholder: t("e-g-autumn") },
    ] },
  ];
  const hint = t("national-climate-projections-or-the-national-adaptation-plan");
  return (
    <>
      <StepHeading title={t("b2-1-future-temperature-and-rainfall-to-2050")}
        lead={t("how-the-climate-may-change-under-different-futures")} optional />
      <Card title={t("scenarios")} note={t("pick-at-least-low-and-high")}>
        <div className={styles.checks}>
          {form.taxonomy.scenarios.map((s) => (
            <Checkbox key={s.id} checked={scenarios.includes(s.id)} disabled={s.id === "medium"} onCheckedChange={(checked) =>
                  form.set(areaKey(form, "b21", "scenarios"), checked ? [...scenarios, s.id] : scenarios.filter((id) => id !== s.id))
                }>
              {s.label}
              {s.id === "medium" && <span className="muted"> {t("required-2")}</span>}
            </Checkbox>
          ))}
        </div>
        <SourceLink form={form} name={areaKey(form, "b21", "scenarios")} hint={hint} />
      </Card>
      {projections.map(({ title, fields }) => {
        const name = `b21.medium.${fields[0].key}`;
        return (
          <Card key={name} title={title} optional action={<Draft form={form} name={name} />}>
            <div className={styles.tableWrap}>
              <Table.Root className={styles.scenarioTable}>
                <Table.Head><Table.Row><Table.HeaderCell>{t("scenario")}</Table.HeaderCell>{fields.map(f => <Table.HeaderCell key={f.key}>{f.heading}</Table.HeaderCell>)}</Table.Row></Table.Head>
                <Table.Body>
                  {rows.map(({ id, label }) => (
                    <Table.Row key={id}>
                      <Table.HeaderCell scope="row">{label.split(" · ")[0]}</Table.HeaderCell>
                      {fields.map(({ key, caption, unit, placeholder }) => (
                        <Table.Cell key={key}>
                          <Input form={form} name={`b21.${id}.${key}`} label={t(caption, { label })}
                            unit={unit} placeholder={placeholder} />
                        </Table.Cell>
                      ))}
                    </Table.Row>
                  ))}
                </Table.Body>
              </Table.Root>
            </div>
            <SourceLink form={form} name={name} hint={hint} />
          </Card>
        );
      })}
      <TextCard form={form} title={t("models-and-method")} name={areaKey(form, "b21", "models_and_method")} optional
        hint={t("the-national-adaptation-plan-or-the-projections-technical")}
        placeholder={t("which-climate-models-baseline-and-method-were-used")} />
    </>
  );
}

function Hazards({ form }: Props) {
  const { t } = useTranslation("climate");
  const future = form.step === "b22";
  const step = future ? "b22" : "b12";
  const listKey = areaKey(form, step, "hazards");
  const hazards = climateHazards(form, future);
  const [selected, select] = useState("");
  const [adding, setAdding] = useState(false);
  const [scenario, setScenario] = useState("medium");
  const hazard = hazards.find((h) => h.id === selected) ?? hazards[0];
  const available = form.taxonomy.hazards.filter((h) => !hazards.some((item) => item.id === h.id));
  const base = hazard ? `${step}.${future ? `${scenario}.` : ""}${hazard.id}` : "";
  const descriptionKey = hazard ? `${step}.${hazard.id}.description` : "";
  const description = hazard ? form.value<string>(descriptionKey, future ? form.value(`b12.${hazard.id}.description`, "") : "") : "";
  return (
    <>
      <StepHeading title={future ? t("b2-2-hazards-in-2050") : t("b1-2-hazards-affecting-the-city-today")} lead={
          future
            ? t("how-each-hazard-may-change-by-2050-you")
            : form.clima ? t("describe-each-hazard-and-rate-it-you-choose") : t("describe-each-hazard-and-rate-it-you-choose-2")
        } />
      <Card title={future ? t("hazards-in-2050") : t("hazards")} action={<Draft form={form} name={listKey} />}>
        {hazards.length ? (
          <div className={styles.hazards}>
            {hazards.map((h) => {
              const key = `${step}.${future ? `${scenario}.` : ""}${h.id}`;
              const done =
                ["likelihood", "frequency", "intensity"].every((d) => levelIsSet(form, `${key}.${d}`)) &&
                (!future || Boolean(form.value(`${key}.timescale`, "")));
              const desc = form.value(`${step}.${h.id}.description`, future ? form.value(`b12.${h.id}.description`, "") : "");
              return (
                <div className={`${styles.hazard} ${hazard?.id === h.id ? styles.selected : ""}`} key={h.id}>
                  <button className={styles.hazardChoose} aria-pressed={hazard?.id === h.id} onClick={() => select(h.id)}>
                    <strong>{h.label}</strong>
                    <span className={styles.status}>
                      <Icon kind={done ? "check" : "chart"} />
                      {done ? t("scales-picked") : t("pick-scales")}
                    </span>
                    <span className={styles.status}>
                      <Icon kind="file" />
                      {form.clima ? t("draft-ready-to-review") : desc ? t("description-added") : t("write-description")}
                    </span>
                  </button>
                  <IconButton variant="tertiary" size="sm" className={styles.remove} aria-label={t("remove", { label: h.label })} title={t("remove", { label: h.label })}
                    onClick={() => form.set(listKey, hazards.filter((item) => item.id !== h.id).map((item) => item.id)) }>
                    <Icon kind="trash" />
                  </IconButton>
                </div>
              );
            })}
            {available.length > 0 && (
              <button className={`${styles.hazard} ${styles.add}`} onClick={() => setAdding(true)}>
                <strong>{t("add-another-hazard")}</strong>
                <span>{t("from-the-crva-common-taxonomy")}</span>
              </button>
            )}
          </div>
        ) : (
          <>
            <p className="muted">
              {future ? t("your-hazards-from-hazards-today-are-copied-here") : t("pick-the-hazards-that-affect-your-city-from")}
            </p>
            <Button variant="secondary" onClick={() =>
                future && climateHazards(form).length ? form.set(listKey, climateHazards(form).map((h) => h.id)) : setAdding(true)
              }>
              {future ? t("copy-my-hazards-from-hazards-today") : t("add-a-hazard")}
            </Button>
            <p className="muted">{future ? t("no-hazards-yet") : t("no-hazards-yet-add-the-hazards-that-affect")}</p>
          </>
        )}
        {form.clima && hazards.length > 0 && <SourceLink form={form} name={listKey} />}
      </Card>
      {hazard && (
        <>
          <Card title={t("description")} action={<Draft form={form} name={future ? `b12.${hazard.id}.description` : descriptionKey} />}>
            <textarea className={styles.text} aria-label={t("description-of", { label: hazard.label })} rows={3} value={description ?? ""}
              placeholder={t("describe-this-hazard-in-the-city")}
              onChange={(event) => form.set(descriptionKey, event.target.value)} />
            <SourceLink form={form} name={future ? `b12.${hazard.id}.description` : descriptionKey} />
          </Card>
          <Card title={t("levels")} action={<ScaleGuide form={form} />}>
            {future && <ScenarioSwitch form={form} selected={scenario} change={setScenario} />}
            {(
              [
                ["likelihood", t("how-likely-is-it"), t("probability")],
                ["frequency", t("how-often-does-it-happen"), t("frequency")],
                ["intensity", t("how-strong-is-it"), t("intensity")],
              ] as const
            ).map(([dimension, question, hint]) => (
              <LevelField key={`${base}.${dimension}`} form={form} name={`${base}.${dimension}`} label={question} hint={hint}
                reasonKey={`${base}.${dimension}_reason`} />
            ))}
            {future && (
              <>
                <div className={styles.question}>
                  <div><strong>{t("when-will-the-change-show")}</strong><span className="muted">{t("timescale")}</span></div>
                  <div className={styles.answer}>
                    <RadioGroup className={styles.scenarios} label={<FieldLabel accessible={t("timescale-2", { label: hazard.label })} />}
                      aria-label={t("timescale-2", { label: hazard.label })} value={form.value(`${base}.timescale`, "")}
                      onValueChange={(value) => form.set(`${base}.timescale`, value)}>
                      {form.taxonomy.timescales.map((scale) => (<Radio key={scale.id} value={scale.id}>{scale.label}</Radio>))}
                    </RadioGroup>
                    {form.clima && <SourceLink form={form} name={`${base}.timescale`} />}
                  </div>
                </div>
                <Card title={t("heat-map-in-2050-scenario", { scenario: t(`scenario-${scenario}`) })}>
                  <div className={styles.map}>{t("map-where-heat-will-be-highest-in-2050")}</div>
                </Card>
              </>
            )}
          </Card>
        </>
      )}
      <Strengthening form={form} step={step} />
      {adding && (
        <Dialog title={t("add-a-hazard-2")} onClose={() => setAdding(false)}>
          <p>{t("pick-the-hazards-that-affect-your-city-from")}</p>
          <div className={styles.picker}>
            {available.map((h) => (
              <Button key={h.id} variant="secondary" onClick={() => {
                  form.set(listKey, [...hazards.map((item) => item.id), h.id]);
                  select(h.id);
                  setAdding(false); }}>
                {h.label} <span>+</span>
              </Button>
            ))}
          </div>
        </Dialog>
      )}
    </>
  );
}

const climateScreens = { b11: ClimateToday, b12: Hazards, b21: FutureClimate, b22: Hazards, c13: AffectedAreas, c23: AffectedAreas };

export function ClimateSteps({ form }: Props) {
  const Screen = climateScreens[form.step as keyof typeof climateScreens] ?? Impacts;
  const key = Screen === Impacts ? `${form.step}:${form.impactKey ?? ""}` : form.step;
  return <div className={styles.root}><Screen key={key} form={form} /></div>;
}
