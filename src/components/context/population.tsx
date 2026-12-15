import { SourceLink, StepHeading } from "@/components/assessment/fields";
import {
  AGE_BANDS,
  CONTEXT_AREA,
  percentageTotalValid,
  populationFigureIssue,
  type ContextFeature,
  type Figure,
} from "@/lib/crva/context-model";
import { RIVERTON_POPULATION, type AssessmentForm } from "@/lib/crva/workflow";

import styles from "./context.module.css";
import { ContextCard, FigureInput, GivenSource, Stronger, TextAnswer } from "./fields";

export function Location({ form }: { form: AssessmentForm }) {
  const key = `a21.${CONTEXT_AREA}.natural_features`;
  const features = form.value<ContextFeature[]>(key, [{ type: "", name: "", effect: "", description: "" }]);
  function update(index: number, patch: Partial<ContextFeature>) {
    form.set(
      key,
      features.map((feature, i) => (i === index ? { ...feature, ...patch } : feature)),
    );
  }
  const sourceOptions = form.documents.map((document) => ({
    id: document.documentId,
    label: document.details?.title || document.file,
  }));
  return (
    <>
      <StepHeading
        title="A2.1 · Location and geography"
        lead="Where the city is, and the natural features that can make climate risks worse or better."
        optional
      />
      <div className={styles.pair}>
        <ContextCard title="Location map" status={<span className="tag">✓ Confirmed</span>}>
          <div className={styles.map}>Map · Riverton within Meridia</div>
          <GivenSource>Municipal boundary shapefile</GivenSource>
        </ContextCard>
        <ContextCard title="Location in the country" form={form} name={`a21.${CONTEXT_AREA}.location`}>
          <TextAnswer
            form={form}
            name={`a21.${CONTEXT_AREA}.location`}
            label="Location in the country"
            placeholder="Describe where the city is in the country."
            rows={4}
          />
          <SourceLink
            form={form}
            name={`a21.${CONTEXT_AREA}.location`}
            hint="the climate action plan or a national atlas"
          />
        </ContextCard>
      </div>
      <Stronger form={form} added={features.some((feature) => !!feature.name)}>
        <ContextCard
          title="Natural features and resources"
          note="Optional · raises your C40 assessment level"
          form={form}
          name={key}
        >
          <p className="muted">
            {form.clima
              ? "Clima listed the natural features and resources in your sources, and whether each one makes climate risks worse, reduces them, or both. Edit any row."
              : "List the natural features and resources, and whether each one makes climate risks worse, reduces them, or both."}
          </p>
          <div className={styles.featureRows}>
            {features.map((feature, index) => (
              <div className={styles.feature} key={index}>
                <label className={styles.figure}>
                  Type
                  <select
                    aria-label={`Feature ${index + 1} type`}
                    value={feature.type}
                    onChange={(e) => update(index, { type: e.target.value })}
                  >
                    <option value="">Choose…</option>
                    {form.taxonomy.featureTypes.map((option) => (
                      <option key={option.id} value={option.id}>
                        {option.label}
                      </option>
                    ))}
                  </select>
                </label>
                <label className={styles.figure}>
                  Name
                  <input
                    aria-label={`Feature ${index + 1} name`}
                    value={feature.name}
                    placeholder="e.g. Lowmoor channel"
                    onChange={(e) => update(index, { name: e.target.value })}
                  />
                </label>
                <label className={styles.figure}>
                  Effect on risk
                  <select
                    aria-label={`Feature ${index + 1} effect on risk`}
                    value={feature.effect}
                    onChange={(e) => update(index, { effect: e.target.value })}
                  >
                    <option value="">Choose…</option>
                    {form.taxonomy.featureEffects.map((option) => (
                      <option key={option.id} value={option.id}>
                        {option.label}
                      </option>
                    ))}
                  </select>
                </label>
                <label className={styles.figure}>
                  What it does
                  <input
                    aria-label={`Feature ${index + 1} description`}
                    value={feature.description}
                    placeholder="e.g. Floods low-lying streets after heavy rain"
                    onChange={(e) => update(index, { description: e.target.value })}
                  />
                </label>
                <label className={styles.figure}>
                  Source
                  <select
                    aria-label={`Feature ${index + 1} source`}
                    value={feature.source ?? ""}
                    onChange={(e) => update(index, { source: e.target.value })}
                  >
                    <option value="">Choose…</option>
                    {sourceOptions.map((option) => (
                      <option key={option.id} value={option.id}>
                        {option.label}
                      </option>
                    ))}
                  </select>
                </label>
              </div>
            ))}
          </div>
          {form.clima && (
            <p className="muted">
              Each row links to the page it comes from. Change the source if another document fits better.
            </p>
          )}
          <div>
            <button
              className="secondary"
              onClick={() =>
                form.set(key, [...features, { type: "", name: "", effect: "", description: "" }])
              }
            >
              + Add a feature
            </button>
          </div>
          <SourceLink
            form={form}
            name={key}
            hint="the climate action plan, environmental reports or land-use plans"
          />
        </ContextCard>
      </Stronger>
    </>
  );
}

type Gender = {
  women?: string | number;
  men?: string | number;
  otherOrNotReported?: string | number;
  year?: string | number;
};
type Life = {
  women?: string | number;
  men?: string | number;
  average?: string | number;
  year?: string | number;
};
type Age = { bands: { band: string; percent: string | number }[]; year?: string | number };
const ageBands = AGE_BANDS;

export function Population({ form }: { form: AssessmentForm }) {
  const genderKey = `a22.${CONTEXT_AREA}.gender`,
    ageKey = `a22.${CONTEXT_AREA}.age_profile`,
    lifeKey = `a22.${CONTEXT_AREA}.life_expectancy`;
  const gender = form.value<Gender>(genderKey, {}),
    life = form.value<Life>(lifeKey, {});
  const age = form.value<Age>(ageKey, { bands: ageBands.map((band) => ({ band, percent: "" })) });
  const popKey = `a22.${CONTEXT_AREA}.population_2050`,
    olderKey = `a22.${CONTEXT_AREA}.over_65_share_2050`;
  const pop = form.value<Figure>(popKey, {}),
    older = form.value<Figure>(olderKey, {});
  const genderValues = [
    gender.women,
    gender.men,
    ...(gender.otherOrNotReported !== undefined && gender.otherOrNotReported !== ""
      ? [gender.otherOrNotReported]
      : []),
  ];
  const ageValues = ageBands.map((band) => age.bands.find((item) => item.band === band)?.percent);
  const totalIssue = (values: unknown[]) =>
    values.every((value) => !populationFigureIssue(value, "percent")) && !percentageTotalValid(values);
  return (
    <>
      <StepHeading
        title="A2.2 · Population"
        lead="Who lives in the city today, and how that is expected to change."
      />
      <ContextCard title="Total population" status={<span className="tag">Provided by OEF</span>}>
        <div className={styles.population}>{RIVERTON_POPULATION.toLocaleString("en-US")}</div>
        <p className="muted">Census year: 2022</p>
        <GivenSource>Census 2022 · via OEF</GivenSource>
      </ContextCard>
      <ContextCard title="Gender profile" form={form} name={genderKey}>
        <div className={styles.figures}>
          {(
            [
              ["women", "Women"],
              ["men", "Men"],
              ["otherOrNotReported", "Other / not reported"],
            ] as const
          ).map(([field, label]) => (
            <FigureInput
              key={field}
              validation="percent"
              label={label}
              accessibleLabel={`Gender profile: ${label}`}
              value={gender[field]}
              unit="%"
              onChange={(value) => form.set(genderKey, { ...gender, [field]: value })}
            />
          ))}
          <FigureInput
            validation="year"
            label="Year"
            accessibleLabel="Gender profile: Year"
            value={gender.year}
            placeholder="e.g. 2022"
            onChange={(year) => form.set(genderKey, { ...gender, year })}
          />
        </div>
        {totalIssue(genderValues) && (
          <p className={styles.error}>Gender percentages should total about 100%.</p>
        )}
        <SourceLink
          form={form}
          name={genderKey}
          hint="the population census or official statistics (national statistics office)"
        />
      </ContextCard>
      <ContextCard title="Age profile" form={form} name={ageKey}>
        <div className={styles.figures}>
          {ageBands.map((band) => (
            <FigureInput
              key={band}
              validation="percent"
              label={band}
              accessibleLabel={`Age profile: ${band}`}
              unit="%"
              value={age.bands.find((item) => item.band === band)?.percent}
              onChange={(value) =>
                form.set(ageKey, {
                  ...age,
                  bands: ageBands.map((label) => ({
                    band: label,
                    percent:
                      label === band ? value : (age.bands.find((item) => item.band === label)?.percent ?? ""),
                  })),
                })
              }
            />
          ))}
          <FigureInput
            validation="year"
            label="Year"
            accessibleLabel="Age profile: Year"
            value={age.year}
            placeholder="e.g. 2022"
            onChange={(year) => form.set(ageKey, { ...age, year })}
          />
        </div>
        {totalIssue(ageValues) && <p className={styles.error}>Age percentages should total about 100%.</p>}
        <SourceLink form={form} name={ageKey} hint="the population census, by age group" />
      </ContextCard>
      <ContextCard title="Life expectancy" form={form} name={lifeKey}>
        <div className={styles.figures}>
          {(
            [
              ["women", "Women"],
              ["men", "Men"],
              ["average", "Average"],
            ] as const
          ).map(([field, label]) => (
            <FigureInput
              key={field}
              validation="life"
              label={label}
              accessibleLabel={`Life expectancy: ${label}`}
              unit="years"
              value={life[field]}
              onChange={(value) => form.set(lifeKey, { ...life, [field]: value })}
            />
          ))}
          <FigureInput
            validation="year"
            label="Year"
            accessibleLabel="Life expectancy: Year"
            value={life.year}
            placeholder="e.g. 2022"
            onChange={(year) => form.set(lifeKey, { ...life, year })}
          />
        </div>
        <SourceLink
          form={form}
          name={lifeKey}
          hint="vital statistics, life tables or the health situation report (health ministry)"
        />
      </ContextCard>
      <Stronger form={form} added={!!(pop.value || older.value)}>
        <ContextCard
          title="Expected changes in population"
          note="Optional · raises your C40 assessment level"
          form={form}
          name={popKey}
        >
          <div className={styles.figures}>
            <FigureInput
              label="Population in 2050"
              value={pop.value}
              unit="people"
              onChange={(value) => form.set(popKey, { ...pop, value, unit: "people" })}
            />
            <FigureInput
              label="People over 65 in 2050"
              value={older.value}
              unit="%"
              onChange={(value) => form.set(olderKey, { ...older, value, unit: "%" })}
            />
          </div>
          <SourceLink
            form={form}
            name={popKey}
            hint="national or city population projections (statistics office)"
          />
        </ContextCard>
      </Stronger>
    </>
  );
}

const indicators = [
  ["poverty", "Poverty", "% residents"],
  ["unemployment", "Unemployment", "%"],
  ["informal_work", "Informal work", "% workers"],
  ["higher_education", "Higher education", "% adults"],
  ["informal_settlements", "Informal settlements", "% residents"],
  ["food_insecurity", "Food insecurity", "% households"],
  ["median_household_income", "Median household income", "MRD"],
] as const;

export function SocioEconomic({ form }: { form: AssessmentForm }) {
  return (
    <>
      <StepHeading
        title="A2.3 · Socio-economic profile"
        lead="The city’s economy and living conditions, and how they are changing."
        optional
      />
      <ContextCard
        title="Socio-economic indicators"
        note="Suggested"
        form={form}
        name={`a23.${CONTEXT_AREA}.poverty`}
      >
        <div className={styles.indicators}>
          {indicators.map(([id, label, unit]) => {
            const key = `a23.${CONTEXT_AREA}.${id}`,
              figure = form.value<Figure>(key, {});
            return (
              <div className={styles.indicator} key={id}>
                <span>{label}</span>
                <span className={styles.unit}>
                  <input
                    aria-label={label}
                    value={figure.value ?? ""}
                    placeholder="—"
                    inputMode="decimal"
                    onChange={(e) => form.set(key, { ...figure, value: e.target.value, unit })}
                  />
                  <span>{unit}</span>
                </span>
                <span className="muted">Year</span>
                <input
                  aria-label={`${label}: Year`}
                  value={figure.year ?? ""}
                  placeholder="e.g. 2023"
                  inputMode="numeric"
                  onChange={(e) => form.set(key, { ...figure, year: e.target.value })}
                />
              </div>
            );
          })}
        </div>
        <SourceLink
          form={form}
          name={`a23.${CONTEXT_AREA}.poverty`}
          hint="the census, household surveys or a social vulnerability index (statistics office)"
        />
      </ContextCard>
      {[
        ["livelihoods", "Main livelihoods", "Suggested", "What do most residents do for a living?"],
        [
          "profile",
          "Socio-economic profile and trends",
          "Optional · raises your C40 assessment level",
          "Describe living conditions in the city and how they are changing.",
        ],
        [
          "future",
          "Future socio-economic projections",
          "Where available",
          "How the economy and population may change by 2050.",
        ],
      ].map(([id, title, note, placeholder]) => (
        <ContextCard key={id} title={title} note={note} form={form} name={`a23.${CONTEXT_AREA}.${id}`}>
          <TextAnswer
            form={form}
            name={`a23.${CONTEXT_AREA}.${id}`}
            label={title}
            placeholder={placeholder}
          />
          {id !== "livelihoods" && (
            <SourceLink
              form={form}
              name={`a23.${CONTEXT_AREA}.${id}`}
              hint={
                id === "future"
                  ? "national or city development plans"
                  : "the climate action plan or the city development plan"
              }
            />
          )}
        </ContextCard>
      ))}
    </>
  );
}
