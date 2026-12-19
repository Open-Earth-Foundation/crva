import { SourceLink, StepHeading } from "@/components/assessment/fields";
import {
  AGE_BANDS,
  CONTEXT_AREA,
  percentageTotalValid,
  populationFigureIssue,
  type ContextFeature,
  type Figure,
} from "@domain/context-model";
import { RIVERTON_POPULATION, type AssessmentForm } from "@domain/workflow";

import styles from "./context.module.css";
import { ContextCard, FigureInput, GivenSource, Stronger, TextAnswer } from "./fields";
import { i18n } from "@/i18n";

const translate = i18n.getFixedT(null, "context");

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
        title={translate("a2-1-location-and-geography")}
        lead={translate("where-the-city-is-and-the-natural-features")}
        optional
      />
      <div className={styles.pair}>
        <ContextCard title={translate("location-map")} status={<span className="tag">{translate("confirmed")}</span>}>
          <div className={styles.map}>{translate("map-riverton-within-meridia")}</div>
          <GivenSource>{translate("municipal-boundary-shapefile")}</GivenSource>
        </ContextCard>
        <ContextCard title={translate("location-in-the-country")} form={form} name={`a21.${CONTEXT_AREA}.location`}>
          <TextAnswer
            form={form}
            name={`a21.${CONTEXT_AREA}.location`}
            label={translate("location-in-the-country")}
            placeholder={translate("describe-where-the-city-is-in-the-country")}
            rows={4}
          />
          <SourceLink
            form={form}
            name={`a21.${CONTEXT_AREA}.location`}
            hint={translate("the-climate-action-plan-or-a-national-atlas")}
          />
        </ContextCard>
      </div>
      <Stronger form={form} added={features.some((feature) => !!feature.name)}>
        <ContextCard
          title={translate("natural-features-and-resources")}
          note={translate("optional-raises-your-c40-assessment-level")}
          form={form}
          name={key}
        >
          <p className="muted">
            {form.clima
              ? translate("clima-listed-the-natural-features-and-resources-in")
              : translate("list-the-natural-features-and-resources-and-whether")}
          </p>
          <div className={styles.featureRows}>
            {features.map((feature, index) => (
              <div className={styles.feature} key={index}>
                <label className={styles.figure}>
                  {translate("type")}
                  <select
                    aria-label={translate("feature-type", { value1: index + 1 })}
                    value={feature.type}
                    onChange={(e) => update(index, { type: e.target.value })}
                  >
                    <option value="">{translate("choose-2")}</option>
                    {form.taxonomy.featureTypes.map((option) => (
                      <option key={option.id} value={option.id}>
                        {option.label}
                      </option>
                    ))}
                  </select>
                </label>
                <label className={styles.figure}>
                  {translate("name")}
                  <input
                    aria-label={translate("feature-name", { value1: index + 1 })}
                    value={feature.name}
                    placeholder={translate("e-g-lowmoor-channel")}
                    onChange={(e) => update(index, { name: e.target.value })}
                  />
                </label>
                <label className={styles.figure}>
                  {translate("effect-on-risk")}
                  <select
                    aria-label={translate("feature-effect-on-risk", { value1: index + 1 })}
                    value={feature.effect}
                    onChange={(e) => update(index, { effect: e.target.value })}
                  >
                    <option value="">{translate("choose-2")}</option>
                    {form.taxonomy.featureEffects.map((option) => (
                      <option key={option.id} value={option.id}>
                        {option.label}
                      </option>
                    ))}
                  </select>
                </label>
                <label className={styles.figure}>
                  {translate("what-it-does")}
                  <input
                    aria-label={translate("feature-description", { value1: index + 1 })}
                    value={feature.description}
                    placeholder={translate("e-g-floods-low-lying-streets-after-heavy")}
                    onChange={(e) => update(index, { description: e.target.value })}
                  />
                </label>
                <label className={styles.figure}>
                  {translate("source-2")}
                  <select
                    aria-label={translate("feature-source", { value1: index + 1 })}
                    value={feature.source ?? ""}
                    onChange={(e) => update(index, { source: e.target.value })}
                  >
                    <option value="">{translate("choose-2")}</option>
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
              {translate("each-row-links-to-the-page-it-comes")}
            </p>
          )}
          <div>
            <button
              className="secondary"
              onClick={() =>
                form.set(key, [...features, { type: "", name: "", effect: "", description: "" }])
              }
            >
              {translate("add-a-feature")}
            </button>
          </div>
          <SourceLink
            form={form}
            name={key}
            hint={translate("the-climate-action-plan-environmental-reports-or-land")}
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
        title={translate("a2-2-population")}
        lead={translate("who-lives-in-the-city-today-and-how")}
      />
      <ContextCard title={translate("total-population")} status={<span className="tag">{translate("provided-by-oef")}</span>}>
        <div className={styles.population}>{RIVERTON_POPULATION.toLocaleString("en-US")}</div>
        <p className="muted">{translate("census-year-2022")}</p>
        <GivenSource>{translate("census-2022-via-oef")}</GivenSource>
      </ContextCard>
      <ContextCard title={translate("gender-profile")} form={form} name={genderKey}>
        <div className={styles.figures}>
          {(
            [
              ["women", translate("women")],
              ["men", translate("men")],
              ["otherOrNotReported", translate("other-not-reported")],
            ] as const
          ).map(([field, label]) => (
            <FigureInput
              key={field}
              validation="percent"
              label={label}
              accessibleLabel={translate("gender-profile-2", { label })}
              value={gender[field]}
              unit="%"
              onChange={(value) => form.set(genderKey, { ...gender, [field]: value })}
            />
          ))}
          <FigureInput
            validation="year"
            label={translate("year")}
            accessibleLabel={translate("gender-profile-year")}
            value={gender.year}
            placeholder={translate("e-g-2022")}
            onChange={(year) => form.set(genderKey, { ...gender, year })}
          />
        </div>
        {totalIssue(genderValues) && (
          <p className={styles.error}>{translate("gender-percentages-should-total-about-100")}</p>
        )}
        <SourceLink
          form={form}
          name={genderKey}
          hint={translate("the-population-census-or-official-statistics-national-statistics")}
        />
      </ContextCard>
      <ContextCard title={translate("age-profile")} form={form} name={ageKey}>
        <div className={styles.figures}>
          {ageBands.map((band) => (
            <FigureInput
              key={band}
              validation="percent"
              label={band}
              accessibleLabel={translate("age-profile-2", { band })}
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
            label={translate("year")}
            accessibleLabel={translate("age-profile-year")}
            value={age.year}
            placeholder={translate("e-g-2022")}
            onChange={(year) => form.set(ageKey, { ...age, year })}
          />
        </div>
        {totalIssue(ageValues) && <p className={styles.error}>{translate("age-percentages-should-total-about-100")}</p>}
        <SourceLink form={form} name={ageKey} hint={translate("the-population-census-by-age-group")} />
      </ContextCard>
      <ContextCard title={translate("life-expectancy")} form={form} name={lifeKey}>
        <div className={styles.figures}>
          {(
            [
              ["women", translate("women")],
              ["men", translate("men")],
              ["average", translate("average")],
            ] as const
          ).map(([field, label]) => (
            <FigureInput
              key={field}
              validation="life"
              label={label}
              accessibleLabel={translate("life-expectancy-2", { label })}
              unit="years"
              value={life[field]}
              onChange={(value) => form.set(lifeKey, { ...life, [field]: value })}
            />
          ))}
          <FigureInput
            validation="year"
            label={translate("year")}
            accessibleLabel={translate("life-expectancy-year")}
            value={life.year}
            placeholder={translate("e-g-2022")}
            onChange={(year) => form.set(lifeKey, { ...life, year })}
          />
        </div>
        <SourceLink
          form={form}
          name={lifeKey}
          hint={translate("vital-statistics-life-tables-or-the-health-situation")}
        />
      </ContextCard>
      <Stronger form={form} added={!!(pop.value || older.value)}>
        <ContextCard
          title={translate("expected-changes-in-population")}
          note={translate("optional-raises-your-c40-assessment-level")}
          form={form}
          name={popKey}
        >
          <div className={styles.figures}>
            <FigureInput
              label={translate("population-in-2050")}
              value={pop.value}
              unit="people"
              onChange={(value) => form.set(popKey, { ...pop, value, unit: "people" })}
            />
            <FigureInput
              label={translate("people-over-65-in-2050")}
              value={older.value}
              unit="%"
              onChange={(value) => form.set(olderKey, { ...older, value, unit: "%" })}
            />
          </div>
          <SourceLink
            form={form}
            name={popKey}
            hint={translate("national-or-city-population-projections-statistics-office")}
          />
        </ContextCard>
      </Stronger>
    </>
  );
}

const indicators = [
  ["poverty", translate("poverty"), translate("residents")],
  ["unemployment", translate("unemployment"), "%"],
  ["informal_work", translate("informal-work"), translate("workers")],
  ["higher_education", translate("higher-education"), translate("adults")],
  ["informal_settlements", translate("informal-settlements"), translate("residents")],
  ["food_insecurity", translate("food-insecurity"), translate("households")],
  ["median_household_income", translate("median-household-income"), translate("mrd")],
] as const;

export function SocioEconomic({ form }: { form: AssessmentForm }) {
  return (
    <>
      <StepHeading
        title={translate("a2-3-socio-economic-profile")}
        lead={translate("the-citys-economy-and-living-conditions-and-how")}
        optional
      />
      <ContextCard
        title={translate("socio-economic-indicators")}
        note={translate("suggested")}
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
                <span className="muted">{translate("year")}</span>
                <input
                  aria-label={translate("year-2", { label })}
                  value={figure.year ?? ""}
                  placeholder={translate("e-g-2023")}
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
          hint={translate("the-census-household-surveys-or-a-social-vulnerability")}
        />
      </ContextCard>
      {[
        ["livelihoods", translate("main-livelihoods"), translate("suggested"), translate("what-do-most-residents-do-for-a-living")],
        [
          "profile",
          translate("socio-economic-profile-and-trends"),
          translate("optional-raises-your-c40-assessment-level"),
          translate("describe-living-conditions-in-the-city-and-how"),
        ],
        [
          "future",
          translate("future-socio-economic-projections"),
          translate("where-available"),
          translate("how-the-economy-and-population-may-change-by"),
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
                  ? translate("national-or-city-development-plans")
                  : translate("the-climate-action-plan-or-the-city-development")
              }
            />
          )}
        </ContextCard>
      ))}
    </>
  );
}
