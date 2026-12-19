import { SourceLink, StepHeading } from "@/components/assessment/fields";
import {
  AGE_BANDS, CONTEXT_AREA, percentageTotalValid, populationFigureIssue, type ContextFeature, type Figure,
} from "@domain/context-model";
import { RIVERTON_POPULATION, type AssessmentForm } from "@domain/workflow";

import styles from "./context.module.css";
import { ContextCard, FigureInput, GivenSource, Stronger, TextAnswer } from "./fields";
import { i18n } from "@/i18n";

const t = i18n.getFixedT(null, "context");

export function Location({ form }: { form: AssessmentForm }) {
  const key = `a21.${CONTEXT_AREA}.natural_features`;
  const features = form.value<ContextFeature[]>(key, [{ type: "", name: "", effect: "", description: "" }]);
  function update(index: number, patch: Partial<ContextFeature>) {
    form.set(key, features.map((feature, i) => (i === index ? { ...feature, ...patch } : feature)));
  }
  const sourceOptions = form.documents.map((document) => ({ id: document.documentId, label: document.details?.title || document.file }));
  const fields = [
    { key: "type", title: "type", label: "feature-type", options: form.taxonomy.featureTypes },
    { key: "name", title: "name", label: "feature-name", placeholder: "e-g-lowmoor-channel" },
    { key: "effect", title: "effect-on-risk", label: "feature-effect-on-risk", options: form.taxonomy.featureEffects },
    { key: "description", title: "what-it-does", label: "feature-description", placeholder: "e-g-floods-low-lying-streets-after-heavy" },
    { key: "source", title: "source-2", label: "feature-source", options: sourceOptions },
  ] as const;
  return (
    <>
      <StepHeading title={t("a2-1-location-and-geography")} lead={t("where-the-city-is-and-the-natural-features")} optional />
      <div className={styles.pair}>
        <ContextCard title={t("location-map")} status={<span className="tag">{t("confirmed")}</span>}>
          <div className={styles.map}>{t("map-riverton-within-meridia")}</div>
          <GivenSource>{t("municipal-boundary-shapefile")}</GivenSource>
        </ContextCard>
        <ContextCard title={t("location-in-the-country")} form={form} name={`a21.${CONTEXT_AREA}.location`}>
          <TextAnswer form={form} name={`a21.${CONTEXT_AREA}.location`} label={t("location-in-the-country")}
            placeholder={t("describe-where-the-city-is-in-the-country")} rows={4} />
          <SourceLink form={form} name={`a21.${CONTEXT_AREA}.location`} hint={t("the-climate-action-plan-or-a-national-atlas")} />
        </ContextCard>
      </div>
      <Stronger form={form} added={features.some((feature) => !!feature.name)}>
        <ContextCard title={t("natural-features-and-resources")} note={t("optional-raises-your-c40-assessment-level")} form={form}
          name={key}>
          <p className="muted">
            {form.clima
              ? t("clima-listed-the-natural-features-and-resources-in")
              : t("list-the-natural-features-and-resources-and-whether")}
          </p>
          <div className={styles.featureRows}>
            {features.map((feature, index) => (
              <div className={styles.feature} key={index}>
                {fields.map(field => {
                  const input = {
                    "aria-label": t(field.label, { value1: index + 1 }), value: feature[field.key] ?? "",
                    onChange: (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) => update(index, { [field.key]: e.target.value }),
                  };
                  return (
                    <label className={styles.figure} key={field.key}>
                      {t(field.title)}
                      {"options" in field ? (
                        <select {...input}>
                          <option value="">{t("choose-2")}</option>
                          {field.options.map(o => <option key={o.id} value={o.id}>{o.label}</option>)}
                        </select>
                      ) : <input {...input} placeholder={t(field.placeholder)} />}
                    </label>
                  );
                })}
              </div>
            ))}
          </div>
          {form.clima && (<p className="muted">{t("each-row-links-to-the-page-it-comes")}</p>)}
          <div>
            <button className="secondary"
              onClick={() => form.set(key, [...features, { type: "", name: "", effect: "", description: "" }]) }>
              {t("add-a-feature")}
            </button>
          </div>
          <SourceLink form={form} name={key} hint={t("the-climate-action-plan-environmental-reports-or-land")} />
        </ContextCard>
      </Stronger>
    </>
  );
}

type Gender = { women?: string | number; men?: string | number; otherOrNotReported?: string | number; year?: string | number; };
type Life = { women?: string | number; men?: string | number; average?: string | number; year?: string | number; };
type Age = { bands: { band: string; percent: string | number }[]; year?: string | number };

export function Population({ form }: { form: AssessmentForm }) {
  const genderKey = `a22.${CONTEXT_AREA}.gender`,
    ageKey = `a22.${CONTEXT_AREA}.age_profile`,
    lifeKey = `a22.${CONTEXT_AREA}.life_expectancy`;
  const gender = form.value<Gender>(genderKey, {}), life = form.value<Life>(lifeKey, {});
  const age = form.value<Age>(ageKey, { bands: AGE_BANDS.map((band) => ({ band, percent: "" })) });
  const popKey = `a22.${CONTEXT_AREA}.population_2050`, olderKey = `a22.${CONTEXT_AREA}.over_65_share_2050`;
  const pop = form.value<Figure>(popKey, {}), older = form.value<Figure>(olderKey, {});
  const genderValues = [
    gender.women, gender.men,
    ...(gender.otherOrNotReported !== undefined && gender.otherOrNotReported !== "" ? [gender.otherOrNotReported] : []),
  ];
  const ageValues = AGE_BANDS.map(band => age.bands.find(item => item.band === band)?.percent);
  function setAge(index: number, value: string) {
    const bands = AGE_BANDS.map((band, i) => ({ band, percent: i === index ? value : ageValues[i] ?? "" }));
    form.set(ageKey, { ...age, bands });
  }
  const totalIssue = (values: unknown[]) =>
    values.every((value) => !populationFigureIssue(value, "percent")) && !percentageTotalValid(values);
  return (
    <>
      <StepHeading title={t("a2-2-population")} lead={t("who-lives-in-the-city-today-and-how")} />
      <ContextCard title={t("total-population")} status={<span className="tag">{t("provided-by-oef")}</span>}>
        <div className={styles.population}>{RIVERTON_POPULATION.toLocaleString("en-US")}</div>
        <p className="muted">{t("census-year-2022")}</p>
        <GivenSource>{t("census-2022-via-oef")}</GivenSource>
      </ContextCard>
      <ContextCard title={t("gender-profile")} form={form} name={genderKey}>
        <div className={styles.figures}>
          {([["women", t("women")], ["men", t("men")], ["otherOrNotReported", t("other-not-reported")]] as const).map(([field, label]) => (
            <FigureInput key={field} validation="percent" label={label} accessibleLabel={t("gender-profile-2", { label })}
              value={gender[field]} unit="%" onChange={(value) => form.set(genderKey, { ...gender, [field]: value })} />
          ))}
          <FigureInput validation="year" label={t("year")} accessibleLabel={t("gender-profile-year")} value={gender.year}
            placeholder={t("e-g-2022")} onChange={(year) => form.set(genderKey, { ...gender, year })} />
        </div>
        {totalIssue(genderValues) && (<p className={styles.error}>{t("gender-percentages-should-total-about-100")}</p>)}
        <SourceLink form={form} name={genderKey} hint={t("the-population-census-or-official-statistics-national-statistics")} />
      </ContextCard>
      <ContextCard title={t("age-profile")} form={form} name={ageKey}>
        <div className={styles.figures}>
          {AGE_BANDS.map((band, index) => (
            <FigureInput key={band} validation="percent" label={band} accessibleLabel={t("age-profile-2", { band })} unit="%"
              value={ageValues[index]} onChange={value => setAge(index, value)} />
          ))}
          <FigureInput validation="year" label={t("year")} accessibleLabel={t("age-profile-year")} value={age.year}
            placeholder={t("e-g-2022")} onChange={(year) => form.set(ageKey, { ...age, year })} />
        </div>
        {totalIssue(ageValues) && <p className={styles.error}>{t("age-percentages-should-total-about-100")}</p>}
        <SourceLink form={form} name={ageKey} hint={t("the-population-census-by-age-group")} />
      </ContextCard>
      <ContextCard title={t("life-expectancy")} form={form} name={lifeKey}>
        <div className={styles.figures}>
          {([["women", t("women")], ["men", t("men")], ["average", t("average")]] as const).map(([field, label]) => (
            <FigureInput key={field} validation="life" label={label} accessibleLabel={t("life-expectancy-2", { label })} unit="years"
              value={life[field]} onChange={(value) => form.set(lifeKey, { ...life, [field]: value })} />
          ))}
          <FigureInput validation="year" label={t("year")} accessibleLabel={t("life-expectancy-year")} value={life.year}
            placeholder={t("e-g-2022")} onChange={(year) => form.set(lifeKey, { ...life, year })} />
        </div>
        <SourceLink form={form} name={lifeKey} hint={t("vital-statistics-life-tables-or-the-health-situation")} />
      </ContextCard>
      <Stronger form={form} added={!!(pop.value || older.value)}>
        <ContextCard title={t("expected-changes-in-population")} note={t("optional-raises-your-c40-assessment-level")} form={form}
          name={popKey}>
          <div className={styles.figures}>
            <FigureInput label={t("population-in-2050")} value={pop.value} unit="people"
              onChange={(value) => form.set(popKey, { ...pop, value, unit: "people" })} />
            <FigureInput label={t("people-over-65-in-2050")} value={older.value} unit="%"
              onChange={(value) => form.set(olderKey, { ...older, value, unit: "%" })} />
          </div>
          <SourceLink form={form} name={popKey} hint={t("national-or-city-population-projections-statistics-office")} />
        </ContextCard>
      </Stronger>
    </>
  );
}

const indicators = [
  ["poverty", t("poverty"), t("residents")], ["unemployment", t("unemployment"), "%"],
  ["informal_work", t("informal-work"), t("workers")], ["higher_education", t("higher-education"), t("adults")],
  ["informal_settlements", t("informal-settlements"), t("residents")],
  ["food_insecurity", t("food-insecurity"), t("households")],
  ["median_household_income", t("median-household-income"), t("mrd")],
] as const;

export function SocioEconomic({ form }: { form: AssessmentForm }) {
  return (
    <>
      <StepHeading title={t("a2-3-socio-economic-profile")} lead={t("the-citys-economy-and-living-conditions-and-how")} optional />
      <ContextCard title={t("socio-economic-indicators")} note={t("suggested")} form={form} name={`a23.${CONTEXT_AREA}.poverty`}>
        <div className={styles.indicators}>
          {indicators.map(([id, label, unit]) => {
            const key = `a23.${CONTEXT_AREA}.${id}`, figure = form.value<Figure>(key, {});
            return (
              <div className={styles.indicator} key={id}>
                <span>{label}</span>
                <span className={styles.unit}>
                  <input aria-label={label} value={figure.value ?? ""} placeholder="—" inputMode="decimal"
                    onChange={(e) => form.set(key, { ...figure, value: e.target.value, unit })} />
                  <span>{unit}</span>
                </span>
                <span className="muted">{t("year")}</span>
                <input aria-label={t("year-2", { label })} value={figure.year ?? ""} placeholder={t("e-g-2023")} inputMode="numeric"
                  onChange={(e) => form.set(key, { ...figure, year: e.target.value })} />
              </div>
            );
          })}
        </div>
        <SourceLink form={form} name={`a23.${CONTEXT_AREA}.poverty`} hint={t("the-census-household-surveys-or-a-social-vulnerability")} />
      </ContextCard>
      {[
        ["livelihoods", t("main-livelihoods"), t("suggested"), t("what-do-most-residents-do-for-a-living")],
        [
          "profile", t("socio-economic-profile-and-trends"), t("optional-raises-your-c40-assessment-level"),
          t("describe-living-conditions-in-the-city-and-how"),
        ],
        ["future", t("future-socio-economic-projections"), t("where-available"), t("how-the-economy-and-population-may-change-by")],
      ].map(([id, title, note, placeholder]) => (
        <ContextCard key={id} title={title} note={note} form={form} name={`a23.${CONTEXT_AREA}.${id}`}>
          <TextAnswer form={form} name={`a23.${CONTEXT_AREA}.${id}`} label={title} placeholder={placeholder} />
          {id !== "livelihoods" && (
            <SourceLink form={form} name={`a23.${CONTEXT_AREA}.${id}`}
              hint={ id === "future" ? t("national-or-city-development-plans") : t("the-climate-action-plan-or-the-city-development") }
            />
          )}
        </ContextCard>
      ))}
    </>
  );
}
