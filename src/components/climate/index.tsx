"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";
import { Draft, LevelField, ScaleGuide, SourceLink, StepHeading } from "@/components/assessment/fields";
import { Dialog } from "@/components/dialog";
import type { AssessmentForm } from "@/lib/crva/workflow";
import {
  AREA,
  climateHazards,
  climateReceptors,
  hazardIncreases,
  impactBase,
  impactSummary,
  levelIsSet,
  matrixIsSet,
  type AffectedArea,
} from "@/lib/crva/climate-model";
import styles from "./climate.module.css";

type Props = { form: AssessmentForm };
type CardProps = {
  title: string;
  optional?: boolean;
  note?: string;
  action?: ReactNode;
  children: ReactNode;
};

function Icon({ kind }: { kind: "chart" | "file" | "trash" | "check" }) {
  return (
    <svg
      className={styles.icon}
      aria-hidden="true"
      viewBox="0 0 16 16"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.1"
    >
      {kind === "file" ? (
        <path d="M4 1.5h5l3 3v10H4z M9 1.5v3h3" />
      ) : kind === "chart" ? (
        <path d="M1 14h14 M4 12V8 M8 12V2 M12 12V6" />
      ) : kind === "check" ? (
        <path d="m3 8 3 3 7-7" />
      ) : (
        <path d="M3 4h10 M6 2h4v2 M4 4l1 10h6l1-10 M7 6v6 M9 6v6" />
      )}
    </svg>
  );
}

function Card({ title, optional, note, action, children }: CardProps) {
  return (
    <section className={`field-card ${styles.card}`}>
      <div className={styles.cardHead}>
        <div>
          <strong>{title}</strong>{" "}
          <span className="muted">{note ?? (optional ? "Optional" : "Required")}</span>
        </div>
        {action}
      </div>
      {children}
    </section>
  );
}

function Text({
  form,
  name,
  label,
  placeholder = "",
  rows = 3,
}: Props & { name: string; label: string; placeholder?: string; rows?: number }) {
  return (
    <textarea
      className={styles.text}
      aria-label={label}
      rows={rows}
      value={form.value<string | null>(name, "") ?? ""}
      placeholder={placeholder}
      onChange={(event) => form.set(name, event.target.value)}
    />
  );
}

function Input({
  form,
  name,
  label,
  placeholder = "",
  unit = "",
  part,
}: Props & { name: string; label: string; placeholder?: string; unit?: string; part?: string }) {
  const raw = form.value<string | number | Record<string, unknown> | null>(name, "");
  const object = raw && typeof raw === "object" ? raw : null;
  const value = part ? (object?.[part] ?? "") : object ? (object.value ?? "") : (raw ?? "");
  return (
    <span className={styles.unit}>
      <input
        aria-label={label}
        value={String(value)}
        placeholder={placeholder}
        onChange={(event) => {
          const next = event.target.value;
          if (part) form.set(name, { ...object, [part]: next });
          else if (unit || object)
            form.set(name, {
              ...object,
              value: next === "" ? "" : Number.isFinite(Number(next)) ? Number(next) : next,
              ...(unit ? { unit } : {}),
            });
          else form.set(name, next);
        }}
      />
      {unit && <span className="muted">{unit}</span>}
    </span>
  );
}

function Sources({ form, name, hint }: Props & { name: string; hint?: string }) {
  return <SourceLink form={form} name={name} hint={hint} />;
}

function TextCard({
  form,
  title,
  name,
  optional = false,
  hint,
  placeholder,
}: Props & { title: string; name: string; optional?: boolean; hint?: string; placeholder?: string }) {
  return (
    <Card title={title} optional={optional} action={<Draft form={form} name={name} />}>
      <Text form={form} name={name} label={title} placeholder={placeholder} />
      <Sources form={form} name={name} hint={hint} />
    </Card>
  );
}

function Period({ form, name, label = "From" }: Props & { name: string; label?: string }) {
  return (
    <div className={styles.period}>
      <span>{label}</span>
      <Input form={form} name={name} part="from" label={`${label} year`} placeholder="e.g. 1961" />
      <span>to</span>
      <Input form={form} name={name} part="to" label="To year" placeholder="e.g. 2024" />
    </div>
  );
}

function ClimateToday({ form }: Props) {
  const weather = "national weather service records";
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
              <span className="muted">{row.extra === "month" ? "Month" : "Year"}</span>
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
        title="B1.1 · Temperature and rainfall: today and in the past"
        lead="The city’s usual climate today and how it has changed."
        optional
      />
      <Card
        title="Temperature today"
        optional
        action={<Draft form={form} name={`b11.${AREA}.temperature_average`} />}
      >
        {indicators([
          { label: "Yearly average", key: "temperature_average", unit: "°C" },
          { label: "Hottest month average", key: "temperature_hottest_month", unit: "°C", extra: "month" },
          { label: "Highest recorded", key: "temperature_highest", unit: "°C", extra: "year" },
        ])}
        <Sources form={form} name={`b11.${AREA}.temperature_average`} hint={weather} />
      </Card>
      <Card title="Rainfall today" optional action={<Draft form={form} name={`b11.${AREA}.rainfall_year`} />}>
        {indicators([
          { label: "Per year", key: "rainfall_year", unit: "mm" },
          { label: "Wettest months", key: "wettest_months" },
          { label: "Wettest day", key: "wettest_day", unit: "mm", extra: "year" },
        ])}
        <Sources form={form} name={`b11.${AREA}.rainfall_year`} hint={weather} />
      </Card>
      <Card
        title="Historic trends"
        optional
        action={<Draft form={form} name={`b11.${AREA}.historic_trends`} />}
      >
        <Period form={form} name={`b11.${AREA}.trend_baseline`} label="Baseline from" />
        <Text
          form={form}
          name={`b11.${AREA}.historic_trends`}
          label="Historic trends"
          placeholder="How have temperature and rainfall changed since the baseline?"
          rows={2}
        />
        <Sources form={form} name={`b11.${AREA}.historic_trends`} hint={weather} />
      </Card>
      <TextCard
        form={form}
        title="Differences by season and area"
        name={`b11.${AREA}.seasons`}
        optional
        hint="the climate action plan or urban heat island studies"
        placeholder="How does the climate differ by season and across the city?"
      />
      <Card title="Data period" optional>
        <Period form={form} name={`b11.${AREA}.data_period`} />
        <p className="muted">Use data from the last 10 years if you can.</p>
      </Card>
    </>
  );
}

function FutureClimate({ form }: Props) {
  const scenarios = [...new Set(["medium", ...form.value<string[]>(`b21.${AREA}.scenarios`, ["medium"])])];
  const rows = form.taxonomy.scenarios.filter((s) => scenarios.includes(s.id));
  const hint = "national climate projections or the national adaptation plan";
  return (
    <>
      <StepHeading
        title="B2.1 · Future temperature and rainfall to 2050"
        lead="How the climate may change under different futures. At least a low and a high scenario."
        optional
      />
      <Card title="Scenarios" note="Pick at least low and high">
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
              {s.id === "medium" && <span className="muted"> · required</span>}
            </label>
          ))}
        </div>
        <Sources form={form} name={`b21.${AREA}.scenarios`} hint={hint} />
      </Card>
      <Card
        title="Temperature change by 2050"
        optional
        action={<Draft form={form} name="b21.medium.temperature_change" />}
      >
        <div className={styles.tableWrap}>
          <table className={styles.scenarioTable}>
            <thead>
              <tr>
                <th>Scenario</th>
                <th>Average change</th>
                <th>
                  Very hot days (today:{" "}
                  {String(form.value<{ value?: number }>(`b21.${AREA}.very_hot_days_today`, {}).value ?? "—")}
                  )
                </th>
                <th>Biggest change</th>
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
                      label={`${s.label}: Average change`}
                      unit="°C"
                    />
                  </td>
                  <td>
                    <Input
                      form={form}
                      name={`b21.${s.id}.very_hot_days`}
                      label={`${s.label}: Very hot days`}
                      unit="days/yr"
                    />
                  </td>
                  <td>
                    <Input
                      form={form}
                      name={`b21.${s.id}.temperature_biggest_change`}
                      label={`${s.label}: Biggest temperature change`}
                      placeholder="e.g. Summer"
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
        title="Rainfall change by 2050"
        optional
        action={<Draft form={form} name="b21.medium.rainfall_change" />}
      >
        <div className={styles.tableWrap}>
          <table className={styles.scenarioTable}>
            <thead>
              <tr>
                <th>Scenario</th>
                <th>Yearly rainfall</th>
                <th>Very heavy rain days</th>
                <th>Biggest change</th>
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
                      label={`${s.label}: Yearly rainfall`}
                      unit="%"
                    />
                  </td>
                  <td>
                    <Input
                      form={form}
                      name={`b21.${s.id}.heavy_rain_days`}
                      label={`${s.label}: Very heavy rain days`}
                      placeholder="e.g. +10%"
                    />
                  </td>
                  <td>
                    <Input
                      form={form}
                      name={`b21.${s.id}.rainfall_biggest_change`}
                      label={`${s.label}: Biggest rainfall change`}
                      placeholder="e.g. Autumn"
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
        title="Models and method"
        name={`b21.${AREA}.models_and_method`}
        optional
        hint="the national adaptation plan or the projections’ technical report"
        placeholder="Which climate models, baseline and method were used?"
      />
    </>
  );
}

function Strengthening({ form, step, sector = "energy" }: Props & { step: string; sector?: string }) {
  const fields: {
    title: string;
    key: string;
    hint?: string;
    map?: boolean;
    rows?: { label: string; key: string; unit: string }[];
  }[] =
    step === "b12"
      ? [
          {
            title: "Change over time",
            key: `b12.${AREA}.hazard_change`,
            hint: "national weather service records",
          },
          { title: "Scale & season", key: `b12.${AREA}.hazard_season`, hint: "the climate action plan" },
          { title: "Hazard maps", key: `b12.${AREA}.hazard_maps`, map: true },
          {
            title: "Photos & local stories",
            key: `b12.${AREA}.local_stories`,
            hint: "news reports, emergency service reports or your own photos",
          },
        ]
      : step === "b22"
        ? [
            { title: "Risk zones in 2050", key: `b22.${AREA}.risk_zones`, map: true },
            {
              title: "Cascading hazards",
              key: `b22.${AREA}.cascading_hazards`,
              hint: "the national adaptation plan or local risk studies",
            },
            {
              title: "Scale & season in 2050",
              key: `b22.${AREA}.hazard_season`,
              hint: "national climate projections or the national adaptation plan",
            },
            {
              title: "High scenario",
              key: `b22.${AREA}.high_scenario`,
              hint: "national climate projections or the national adaptation plan",
            },
          ]
        : step === "c12"
          ? [
              {
                title: "Share of the economy",
                key: `c12.${sector}.economy_share`,
                hint: "economic statistics (city statistics office)",
                rows: [
                  { label: "Share of city economy", key: `c12.${sector}.economy_share`, unit: "%" },
                  { label: "Jobs", key: `c12.${sector}.jobs`, unit: "jobs" },
                ],
              },
              {
                title: "Measured impacts",
                key: `c12.${sector}.people_affected`,
                hint: "emergency management or utility reports",
                rows: [
                  { label: "People affected", key: `c12.${sector}.people_affected`, unit: "people" },
                  { label: "Days of service lost", key: `c12.${sector}.days_lost`, unit: "days" },
                  { label: "Cost", key: `c12.${sector}.cost`, unit: "M MRD" },
                ],
              },
            ]
          : [];
  if (!fields.length) return null;
  const added = fields.filter((f) => Boolean(form.value(f.key, ""))).length;
  return (
    <details className={styles.strong}>
      <summary>
        <div>
          <strong>Make this stronger · optional</strong>
          <p className="muted">
            Not needed for your results or to report to GCoM. Needed for the full C40 guideline.{" "}
            {form.clima
              ? "Clima filled these from your sources."
              : "Add them now, or later from your dashboard."}
          </p>
        </div>
        <span className="muted">
          {added} of {fields.length} added
        </span>
      </summary>
      <div className={styles.strongGrid}>
        {fields.map((f) => (
          <Card
            title={f.title}
            optional
            note="Optional · strengthens your assessment"
            key={f.key}
            action={f.map ? <span className="tag">✓ Added</span> : <Draft form={form} name={f.key} />}
          >
            {f.map ? (
              <p className="muted">
                {step === "b22"
                  ? "Future hazard zones are provided for every city."
                  : "Hazard screening layers are provided for every city."}
              </p>
            ) : f.rows ? (
              <div className={styles.figures}>
                {f.rows.map((row) => (
                  <label key={row.key}>
                    {row.label}
                    <Input form={form} name={row.key} label={row.label} unit={row.unit} />
                  </label>
                ))}
              </div>
            ) : (
              <Text
                form={form}
                name={f.key}
                label={f.title}
                placeholder={`Describe ${f.title.toLowerCase()}…`}
              />
            )}
            <Sources form={form} name={f.key} hint={f.hint} />
          </Card>
        ))}
      </div>
    </details>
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
        title={future ? "B2.2 · Hazards in 2050" : "B1.2 · Hazards affecting the city today"}
        lead={
          future
            ? "How each hazard may change by 2050. You set the levels for each scenario."
            : form.clima
              ? "Describe each hazard and rate it. You choose every level; Clima only shows the evidence."
              : "Describe each hazard and rate it. You choose every level and add a short reason."
        }
      />
      <Card title={future ? "Hazards in 2050" : "Hazards"} action={<Draft form={form} name={listKey} />}>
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
                      {done ? "Scales picked" : "Pick scales"}
                    </span>
                    <span className={styles.status}>
                      <Icon kind="file" />
                      {form.clima
                        ? "Draft ready to review"
                        : desc
                          ? "Description added"
                          : "Write description"}
                    </span>
                  </button>
                  <button
                    className={styles.remove}
                    aria-label={`Remove ${h.label}`}
                    title={`Remove ${h.label}`}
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
                <strong>+ Add another hazard</strong>
                <span>From the CRVA common taxonomy</span>
              </button>
            )}
          </div>
        ) : (
          <>
            <p className="muted">
              {future
                ? "Your hazards from “Hazards today” are copied here. Set their levels for 2050."
                : "Pick the hazards that affect your city from the CRVA common taxonomy."}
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
              {future ? "Copy my hazards from “Hazards today”" : "+ Add a hazard"}
            </button>
            <p className="muted">
              {future
                ? "No hazards yet."
                : "No hazards yet. Add the hazards that affect your city, then describe each one and set its levels."}
            </p>
          </>
        )}
        {form.clima && hazards.length > 0 && <Sources form={form} name={listKey} />}
      </Card>
      {hazard && (
        <>
          <Card
            title="Description"
            action={<Draft form={form} name={future ? `b12.${hazard.id}.description` : descriptionKey} />}
          >
            <textarea
              className={styles.text}
              aria-label={`Description of ${hazard.label}`}
              rows={3}
              value={description ?? ""}
              placeholder="Describe this hazard in the city."
              onChange={(event) => form.set(descriptionKey, event.target.value)}
            />
            <Sources form={form} name={future ? `b12.${hazard.id}.description` : descriptionKey} />
          </Card>
          <Card title="Levels" action={<ScaleGuide form={form} />}>
            {future && <ScenarioSwitch form={form} selected={scenario} change={setScenario} />}
            {(
              [
                ["likelihood", "How likely is it?", "Probability"],
                ["frequency", "How often does it happen?", "Frequency"],
                ["intensity", "How strong is it?", "Intensity"],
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
                    <strong>When will the change show?</strong>
                    <span className="muted">Timescale</span>
                  </div>
                  <div className={styles.answer}>
                    <div className={styles.scale} role="radiogroup" aria-label={`${hazard.label}: Timescale`}>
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
                <Card title={`Heat map in 2050 (${scenario} scenario)`}>
                  <div className={styles.map}>Map · where heat will be highest in 2050</div>
                </Card>
              </>
            )}
          </Card>
        </>
      )}
      <Strengthening form={form} step={step} />
      {adding && (
        <Dialog title="Add a hazard" onClose={() => setAdding(false)}>
          <p>Pick the hazards that affect your city from the CRVA common taxonomy.</p>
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

function ScenarioSwitch({
  form,
  selected,
  change,
}: Props & { selected: string; change: (scenario: string) => void }) {
  return (
    <div className={styles.scenarios} role="radiogroup" aria-label="Scenario">
      <span className="muted">Scenario:</span>
      {form.taxonomy.scenarios
        .filter((s) => s.id !== "low")
        .map((s) => (
          <button
            key={s.id}
            role="radio"
            aria-checked={selected === s.id}
            className={selected === s.id ? "primary" : "secondary"}
            onClick={() => change(s.id)}
          >
            {s.id === "medium" ? "Medium · required" : "High · recommended"}
          </button>
        ))}
    </div>
  );
}

function impactSelection(key: string | undefined, step: string) {
  if (!key) return null;
  const future = key.match(/^(c21|c22)\.(medium|high)\.([^.]+)\.([^.]+)\.impact$/);
  if (future && future[1] === step) return { scenario: future[2], hazard: future[3], receptor: future[4] };
  const today = key.match(/^(c11|c12)\.([^.]+)\.([^.]+)\.impact$/);
  return today && today[1] === step ? { scenario: "medium", hazard: today[2], receptor: today[3] } : null;
}

function impactColumnLabel(id: string, label: string) {
  return (
    (
      {
        older_people: "Older people",
        informal_workers: "Informal workers",
        energy: "Energy infrastructure",
        transport: "Transport infrastructure",
        water_sanitation: "Water & sanitation",
        communications: "Communications",
        residential: "Residential buildings",
      } as Record<string, string>
    )[id] ?? label
  );
}

function Impacts({ form }: Props) {
  const step = form.step;
  const future = step.startsWith("c2");
  const sectors = step.endsWith("2");
  const linked = impactSelection(form.impactKey, step);
  const [selected, select] = useState(linked ? `${linked.hazard}:${linked.receptor}` : "");
  const [scenario, setScenario] = useState(linked?.scenario ?? "medium");
  const [editorFocusRequest, requestEditorFocus] = useState(0);
  const selectedCell = useRef<HTMLButtonElement>(null);
  const editor = useRef<HTMLDivElement>(null);
  const unavailable = useRef<HTMLParagraphElement>(null);
  const hazards = climateHazards(form, future);
  const receptors = climateReceptors(form, sectors);
  const linkedAvailable =
    !!linked &&
    hazards.some((h) => h.id === linked.hazard) &&
    receptors.some((r) => r.id === linked.receptor);
  const [selectedHazard, selectedReceptor] = selected.split(":");
  const hazard = hazards.find((h) => h.id === selectedHazard) ?? hazards[0];
  const receptor = receptors.find((r) => r.id === selectedReceptor) ?? receptors[0];
  const base = hazard && receptor ? impactBase(step, hazard.id, receptor.id, scenario) : "";
  useEffect(() => {
    if (!form.impactKey) return;
    const target = linkedAvailable ? selectedCell.current : unavailable.current;
    target?.scrollIntoView?.({ block: "center", inline: "center", behavior: "auto" });
    target?.focus({ preventScroll: true });
  }, [form.impactKey, linkedAvailable]);
  useEffect(() => {
    if (!editorFocusRequest) return;
    editor.current?.scrollIntoView?.({ block: "start", behavior: "auto" });
    editor.current?.focus({ preventScroll: true });
  }, [editorFocusRequest]);
  function chooseCell(hazardId: string, receptorId: string) {
    select(`${hazardId}:${receptorId}`);
    requestEditorFocus((count) => count + 1);
  }
  const kind = sectors ? "sectors" : "groups";
  const title =
    step === "c11"
      ? "C1.1 · Impacts today on vulnerable groups"
      : step === "c12"
        ? "C1.2 · Impacts today on key sectors"
        : step === "c21"
          ? "C2.1 · Impacts in 2050 on vulnerable groups"
          : "C2.2 · Impacts in 2050 on sectors";
  const lead = `${future ? (sectors ? "How big each impact on the city’s sectors could be by 2050." : "How big each impact could be by 2050.") : `Each cell is one hazard and one ${sectors ? "sector" : "group"}.`} ${form.clima ? (future ? "You set the levels; descriptions are optional." : "Clima drafts the description; you set how big the impact is.") : "Describe the impact and set how big it is."}`;
  const summaryKey = `${step}.${future ? scenario : AREA}.summary`;
  const complete = matrixIsSet(form, step, scenario);
  const summary = form.value<string>(summaryKey, "");
  const count = hazards.length * receptors.length;
  return (
    <>
      <StepHeading title={title} lead={lead} />
      {form.impactKey && !linkedAvailable && (
        <p className="notice" role="status" tabIndex={-1} ref={unavailable}>
          The linked impact is no longer available in this assessment. Choose one of the current cells below,
          or restore its hazard, group or sector in parts A and B.
        </p>
      )}
      {future && <ScenarioSwitch form={form} selected={scenario} change={setScenario} />}
      <Card
        title={
          future
            ? `Impact level in 2050 · ${scenario} scenario`
            : `Impact level for each hazard and ${sectors ? "sector" : "group"}`
        }
        action={
          sectors && !future && form.clima ? <small className="muted">You set every level</small> : undefined
        }
      >
        {count ? (
          <>
            <p className={styles.matrixCue}>
              Swipe or scroll horizontally to see every {sectors ? "sector" : "group"}. Select a cell to edit
              its level below.
            </p>
            <div
              className={styles.tableWrap}
              role="region"
              aria-label="Impact matrix · scroll horizontally for more columns"
              tabIndex={0}
            >
              <table
                className={styles.matrix}
                style={receptors.length > 4 ? { minWidth: 120 + receptors.length * 140 } : undefined}
              >
                <thead>
                  <tr>
                    <th>Hazard ╲ {sectors ? "Sector" : "Group"}</th>
                    {receptors.map((r) => (
                      <th key={r.id} title={r.label} aria-label={r.label}>
                        {impactColumnLabel(r.id, r.label)}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {hazards.map((h) => (
                    <tr key={h.id}>
                      <th scope="row">{h.label}</th>
                      {receptors.map((r) => {
                        const cellBase = impactBase(step, h.id, r.id, scenario);
                        const level = form.levels[`${cellBase}.impact`];
                        const isSelected = hazard?.id === h.id && receptor?.id === r.id;
                        const desc = form.value<string>(`${cellBase}.description`, "");
                        return (
                          <td key={r.id}>
                            <button
                              className={`${styles.cell} ${isSelected ? styles.selected : ""}`}
                              aria-label={`${h.label} × ${r.label}${future ? " · 2050" : ""}`}
                              aria-pressed={isSelected}
                              ref={isSelected ? selectedCell : undefined}
                              onClick={() => chooseCell(h.id, r.id)}
                            >
                              {level && (
                                <span className={styles.cellLevel}>
                                  <span
                                    className={`${styles.levelTag} ${styles[`tone_${level.value}`] ?? ""}`}
                                  >
                                    {form.taxonomy.levels.find((l) => l.id === level.value)?.label ??
                                      level.value}
                                  </span>
                                  {future && hazardIncreases(form, h.id, scenario) && (
                                    <small className="muted">↑ vs today</small>
                                  )}
                                </span>
                              )}
                              <span className={styles.status}>
                                <Icon kind={level ? "check" : "chart"} />
                                {level
                                  ? "Scales picked"
                                  : future
                                    ? "Pick a scale to determine severity"
                                    : "Pick scales to determine overall severity"}
                              </span>
                              <span className={styles.status}>
                                <Icon kind="file" />
                                {form.clima
                                  ? future
                                    ? level
                                      ? "Optional note"
                                      : "Optional draft ready to review"
                                    : "Draft ready to review"
                                  : desc
                                    ? "Description added"
                                    : "Write description"}
                              </span>
                            </button>
                          </td>
                        );
                      })}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </>
        ) : (
          <div className={styles.empty}>
            <p>Add hazards and {sectors ? "key sectors" : "vulnerable groups"} before assessing impacts.</p>
            <div className={styles.checks}>
              <button className="secondary" onClick={() => form.go("b12")}>
                Add hazards
              </button>
              <button className="secondary" onClick={() => form.go(sectors ? "a24" : "a25")}>
                Add {sectors ? "sectors" : "groups"}
              </button>
            </div>
          </div>
        )}
        {future && <small className="muted">“↑ vs today” = your hazard level is higher in 2050</small>}
      </Card>
      {hazard && receptor && (
        <div
          ref={editor}
          className={styles.impactEditor}
          tabIndex={-1}
          role="region"
          aria-label={`Edit impact: ${hazard.label} × ${receptor.label}${future ? ` · 2050 · ${scenario} scenario` : ""}`}
        >
          <Card
            title={`${hazard.label} × ${receptor.label}${future ? " · 2050" : ""}`}
            action={
              <>
                <ScaleGuide form={form} />
                <Draft form={form} name={`${base}.description`} />
              </>
            }
          >
            <LevelField
              key={base}
              form={form}
              name={`${base}.impact`}
              label={`How big is the impact${sectors ? ` for ${receptor.label}` : ""}?`}
              reasonKey={`${base}.description`}
            />
          </Card>
        </div>
      )}
      {sectors && !future && (
        <Card title="Evidence used">
          {form.documents.length ? (
            form.documents.map((document) => (
              <p key={document.documentId}>▤ {document.details.title ?? document.file}</p>
            ))
          ) : form.clima ? (
            <p>▤ Climate Action Plan 2020 (sample source)</p>
          ) : (
            <p className="muted">Choose an approved source or upload evidence of past impacts.</p>
          )}
          <button className="secondary" onClick={() => form.go("sources")}>
            + Upload impact records, reports or interview notes
          </button>
        </Card>
      )}
      <Card
        title={`Most affected ${kind}${future ? " in 2050" : ""}`}
        action={
          form.clima ? (
            <span className="tag">{complete ? "✦ AI draft" : "Set every level first · then ✦ AI draft"}</span>
          ) : undefined
        }
      >
        {form.clima ? (
          <>
            {summary ? (
              <Text
                form={form}
                name={summaryKey}
                label={`Most affected ${kind}${future ? " in 2050" : ""}`}
              />
            ) : (
              <p className="muted">
                Clima will draft this once you have set all {count} impact levels
                {future ? ` for the ${scenario} scenario` : ""}. It will be based on your levels, not its own.
              </p>
            )}
            <button
              className="secondary"
              disabled={!complete}
              onClick={() => form.set(summaryKey, impactSummary(form, step, scenario))}
            >
              {summary ? "Draft again" : "Draft summary"}
            </button>
          </>
        ) : (
          <>
            <p className="muted">Once all levels are set, summarise who or what is most affected and why.</p>
            <Text
              form={form}
              name={summaryKey}
              label={`Most affected ${kind}${future ? " in 2050" : ""}`}
              placeholder="Write the summary…"
            />
          </>
        )}
      </Card>
      <Strengthening form={form} step={step} sector={receptor?.id} />
    </>
  );
}

function AffectedAreas({ form }: Props) {
  const future = form.step === "c23";
  const step = future ? "c23" : "c13";
  const [scenario, setScenario] = useState("medium");
  const name = `${step}.${future ? scenario : AREA}.affected_areas`;
  const areas = form.value<AffectedArea[]>(name, [{ name: "", hazards: [], reason: "" }]);
  const hazards = climateHazards(form, future);
  const edit = (index: number, patch: Partial<AffectedArea>) =>
    form.set(
      name,
      areas.map((area, i) => (i === index ? { ...area, ...patch } : area)),
    );
  return (
    <>
      <StepHeading
        title={future ? "C2.3 · Most affected areas in 2050" : "C1.3 · Most affected areas today"}
        lead={
          future
            ? "Where impacts are likely to be felt most by 2050, for each scenario."
            : "Where in the city climate impacts are felt the most today."
        }
        optional
      />
      {future && (
        <Card title="Scenario" note="">
          <ScenarioSwitch form={form} selected={scenario} change={setScenario} />
        </Card>
      )}
      <Card
        title={future ? `Map · 2050, ${scenario} scenario` : "Map"}
        optional
        action={
          <small className="muted">
            {future ? "Heat and flood layers in 2050" : "Heat, flood and vulnerable group layers"}
          </small>
        }
      >
        <div className={`${styles.map} ${styles.tallMap}`}>
          Map · click neighbourhoods to select them · layers:{" "}
          {future ? "heat 2050 · floods 2050" : "heat · floods · vulnerable groups"}
        </div>
      </Card>
      <Card
        title={future ? `Selected areas · ${scenario} scenario` : "Selected areas"}
        optional
        action={<Draft form={form} name={name} />}
      >
        <div className={styles.areaList}>
          {areas.map((area, index) => (
            <div className={styles.area} key={index}>
              <label>
                Area
                <input
                  aria-label={`Area ${index + 1}`}
                  placeholder="e.g. Lowmoor"
                  value={area.name}
                  onChange={(event) => edit(index, { name: event.target.value })}
                />
              </label>
              <fieldset>
                <legend>Hazards that affect it</legend>
                <div className={styles.checks}>
                  {hazards.map((h) => (
                    <label key={h.id}>
                      <input
                        type="checkbox"
                        checked={area.hazards.includes(h.id)}
                        onChange={(event) =>
                          edit(index, {
                            hazards: event.target.checked
                              ? [...area.hazards, h.id]
                              : area.hazards.filter((id) => id !== h.id),
                          })
                        }
                      />
                      {h.label}
                    </label>
                  ))}
                </div>
              </fieldset>
              <label>
                Why it is affected
                <input
                  aria-label={`Why area ${index + 1} is affected`}
                  value={area.reason}
                  placeholder="e.g. Low-lying streets near the channel flood every year"
                  onChange={(event) => edit(index, { reason: event.target.value })}
                />
              </label>
              <label>
                Source
                <select
                  aria-label={`Source for area ${index + 1}`}
                  value={area.source ?? ""}
                  onChange={(event) => edit(index, { source: event.target.value })}
                >
                  <option value="">Choose…</option>
                  {form.documents
                    .filter((d) => d.checks.every((c) => c.ok))
                    .map((d) => (
                      <option key={d.documentId} value={d.documentId}>
                        {d.details.title ?? d.file}
                      </option>
                    ))}
                </select>
              </label>
              <button
                className={`link ${styles.areaRemove}`}
                onClick={() =>
                  form.set(
                    name,
                    areas.filter((_, i) => i !== index),
                  )
                }
                aria-label={`Remove area ${area.name || index + 1}`}
              >
                Remove area
              </button>
            </div>
          ))}
        </div>
        <button
          className="secondary"
          onClick={() => form.set(name, [...areas, { name: "", hazards: [], reason: "" }])}
        >
          + Add area
        </button>
        <Sources form={form} name={name} hint="risk maps in the climate action plan or the emergency plan" />
      </Card>
      {future && (
        <TextCard
          form={form}
          title="High scenario"
          name="c23.high.affected_areas_note"
          optional
          hint="the national adaptation plan or local risk studies"
          placeholder="Which areas change in the high scenario?"
        />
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
