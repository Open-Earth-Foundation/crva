import { Badge, Button, TextField } from "@open-earth-foundation/gds-react";
import { StepHeading } from "@/components/assessment/fields";
import {
  AGE_BANDS, percentageTotalValid, populationFigureIssue, type ContextFeature, type Figure,
} from "@domain/context-model";
import { providedLabel, sourceOptions } from "@domain/sources";
import { areaKey, type AssessmentForm } from "@domain/workflow";

import { FieldLabel } from "@/components/gds-helpers";
import styles from "./context.module.css";
import { ContextCard, FigureInput, GivenSource, Stronger, TextAnswer } from "./fields";
import { useTranslation } from "react-i18next";

export function Location({ form }: { form: AssessmentForm }) {
  const { t } = useTranslation("context");
  const key = areaKey(form, "a21", "natural_features"), locationKey = areaKey(form, "a21", "location");
  const boundarySource = providedLabel(form, 1);
  const emptyFeature = { type: "", name: "", effect: "", description: "" };
  const features = form.value<ContextFeature[]>(key, [emptyFeature]);
  function update(index: number, patch: Partial<ContextFeature>) {
    form.set(key, features.map((feature, i) => (i === index ? { ...feature, ...patch } : feature)));
  }
  const fields = [
    { key: "type", title: "type", label: "feature-type", options: form.taxonomy.featureTypes },
    { key: "name", title: "name", label: "feature-name", placeholder: "e-g-river-or-channel" },
    { key: "effect", title: "effect-on-risk", label: "feature-effect-on-risk", options: form.taxonomy.featureEffects },
    { key: "description", title: "what-it-does", label: "feature-description", placeholder: "e-g-floods-low-lying-streets-after-heavy" },
    { key: "source", title: "source-2", label: "feature-source", options: sourceOptions(form) },
  ] as const;
  return (
    <>
      <StepHeading title={t("a2-1-location-and-geography")} lead={t("where-the-city-is-and-the-natural-features")} optional />
      <div className={boundarySource && styles.pair}>
        {boundarySource && (
          <ContextCard title={t("location-map")} status={<Badge>{t("provided-by-oef")}</Badge>}>
            <div className={styles.map}>{t("map-the-city-in-its-country")}</div>
            <GivenSource>{boundarySource}</GivenSource>
          </ContextCard>
        )}
        <ContextCard title={t("location-in-the-country")} form={form} name={locationKey} sourceHint={t("the-climate-action-plan-or-a-national-atlas")}>
          <TextAnswer form={form} name={locationKey} label={t("location-in-the-country")}
            placeholder={t("describe-where-the-city-is-in-the-country")} rows={4} />
        </ContextCard>
      </div>
      <Stronger form={form} added={features.some((feature) => !!feature.name)}>
        <ContextCard title={t("natural-features-and-resources")} note={t("optional-raises-your-c40-assessment-level")} form={form}
          name={key} sourceHint={t("the-climate-action-plan-environmental-reports-or-land")}>
          <p className="muted">
            {form.clima
              ? t("clima-listed-the-natural-features-and-resources-in")
              : t("list-the-natural-features-and-resources-and-whether")}
          </p>
          <div className={styles.featureRows}>
            {features.map((feature, index) => (
              <div className={styles.feature} key={index}>
                {fields.map(field => {
                  const name = t(field.label, { value1: index + 1 });
                  const input = {
                    value: feature[field.key] ?? "",
                    onChange: (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) => update(index, { [field.key]: e.target.value }),
                  };
                  return "options" in field ? (
                    <label className={styles.figure} key={field.key}>
                      {t(field.title)}
                      <select {...input} aria-label={name}>
                        <option value="">{t("choose-2")}</option>
                        {field.options.map(o => <option key={o.id} value={o.id}>{o.label}</option>)}
                      </select>
                    </label>
                  ) : (
                    <TextField {...input} key={field.key} label={<FieldLabel accessible={name}>{t(field.title)}</FieldLabel>}
                      placeholder={t(field.placeholder)} />
                  );
                })}
              </div>
            ))}
          </div>
          {form.clima && (<p className="muted">{t("each-row-links-to-the-page-it-comes")}</p>)}
          <div>
            <Button variant="secondary" onClick={() => form.set(key, [...features, emptyFeature])}>
              {t("add-a-feature")}
            </Button>
          </div>
        </ContextCard>
      </Stronger>
    </>
  );
}

type Gender = { women?: string | number; men?: string | number; otherOrNotReported?: string | number; year?: string | number; };
type Life = { women?: string | number; men?: string | number; average?: string | number; year?: string | number; };
type Age = { bands: { band: string; percent: string | number }[]; year?: string | number };

export function Population({ form }: { form: AssessmentForm }) {
  const { t } = useTranslation("context");
  const { population } = form.city, censusSource = providedLabel(form, 2);
  const genderKey = areaKey(form, "a22", "gender"), ageKey = areaKey(form, "a22", "age_profile"),
    lifeKey = areaKey(form, "a22", "life_expectancy");
  const gender = form.value<Gender>(genderKey, {}), life = form.value<Life>(lifeKey, {});
  const age = form.value<Age>(ageKey, { bands: AGE_BANDS.map((band) => ({ band, percent: "" })) });
  const popKey = areaKey(form, "a22", "population_2050"), olderKey = areaKey(form, "a22", "over_65_share_2050");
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
  const yearInput = (key: string, value: Gender | Life | Age, label: string) => (
    <FigureInput validation="year" label={t("year")} accessibleLabel={t(label)} value={value.year}
      placeholder={t("e-g-2022")} onChange={year => form.set(key, { ...value, year })} />
  );
  const totalIssue = (values: unknown[]) =>
    values.every((value) => !populationFigureIssue(value, "percent")) && !percentageTotalValid(values);
  return (
    <>
      <StepHeading title={t("a2-2-population")} lead={t("who-lives-in-the-city-today-and-how")} />
      <ContextCard title={t("total-population")} status={population && <Badge>{t("provided-by-oef")}</Badge>}>
        <div className={styles.population}>{population ? population.value.toLocaleString("en-US") : t("not-provided")}</div>
        {population?.year && <p className="muted">{t("census-year", { year: population.year })}</p>}
        {population && censusSource && <GivenSource>{censusSource}</GivenSource>}
      </ContextCard>
      <ContextCard title={t("gender-profile")} form={form} name={genderKey} sourceHint={t("the-population-census-or-official-statistics-national-statistics")}>
        <div className={styles.figures}>
          {([["women", t("women")], ["men", t("men")], ["otherOrNotReported", t("other-not-reported")]] as const).map(([field, label]) => (
            <FigureInput key={field} validation="percent" label={label} accessibleLabel={t("gender-profile-2", { label })}
              value={gender[field]} unit="%" onChange={(value) => form.set(genderKey, { ...gender, [field]: value })} />
          ))}
          {yearInput(genderKey, gender, "gender-profile-year")}
        </div>
        {totalIssue(genderValues) && (<p className={styles.error}>{t("gender-percentages-should-total-about-100")}</p>)}
      </ContextCard>
      <ContextCard title={t("age-profile")} form={form} name={ageKey} sourceHint={t("the-population-census-by-age-group")}>
        <div className={styles.figures}>
          {AGE_BANDS.map((band, index) => (
            <FigureInput key={band} validation="percent" label={band} accessibleLabel={t("age-profile-2", { band })} unit="%"
              value={ageValues[index]} onChange={value => setAge(index, value)} />
          ))}
          {yearInput(ageKey, age, "age-profile-year")}
        </div>
        {totalIssue(ageValues) && <p className={styles.error}>{t("age-percentages-should-total-about-100")}</p>}
      </ContextCard>
      <ContextCard title={t("life-expectancy")} form={form} name={lifeKey} sourceHint={t("vital-statistics-life-tables-or-the-health-situation")}>
        <div className={styles.figures}>
          {([["women", t("women")], ["men", t("men")], ["average", t("average")]] as const).map(([field, label]) => (
            <FigureInput key={field} validation="life" label={label} accessibleLabel={t("life-expectancy-2", { label })} unit="years"
              value={life[field]} onChange={(value) => form.set(lifeKey, { ...life, [field]: value })} />
          ))}
          {yearInput(lifeKey, life, "life-expectancy-year")}
        </div>
      </ContextCard>
      <Stronger form={form} added={!!(pop.value || older.value)}>
        <ContextCard title={t("expected-changes-in-population")} note={t("optional-raises-your-c40-assessment-level")} form={form}
          name={popKey} sourceHint={t("national-or-city-population-projections-statistics-office")}>
          <div className={styles.figures}>
            <FigureInput label={t("population-in-2050")} value={pop.value} unit="people"
              onChange={(value) => form.set(popKey, { ...pop, value, unit: "people" })} />
            <FigureInput label={t("people-over-65-in-2050")} value={older.value} unit="%"
              onChange={(value) => form.set(olderKey, { ...older, value, unit: "%" })} />
          </div>
        </ContextCard>
      </Stronger>
    </>
  );
}

/** The unit is saved with the answer, so it stays the same in every language. Only its text is translated. */
const INDICATORS = [
  { id: "poverty", text: "poverty", unit: "% residents", unitText: "residents" },
  { id: "unemployment", text: "unemployment", unit: "%", unitText: "percent" },
  { id: "informal_work", text: "informal-work", unit: "% workers", unitText: "workers" },
  { id: "higher_education", text: "higher-education", unit: "% adults", unitText: "adults" },
  { id: "informal_settlements", text: "informal-settlements", unit: "% residents", unitText: "residents" },
  { id: "food_insecurity", text: "food-insecurity", unit: "% households", unitText: "households" },
  { id: "median_household_income", text: "median-household-income", unit: "local currency", unitText: "local-currency" },
] as const;

export function SocioEconomic({ form }: { form: AssessmentForm }) {
  const { t } = useTranslation("context");
  return (
    <>
      <StepHeading title={t("a2-3-socio-economic-profile")} lead={t("the-citys-economy-and-living-conditions-and-how")} optional />
      <ContextCard title={t("socio-economic-indicators")} note={t("suggested")} form={form} name={areaKey(form, "a23", "poverty")} sourceHint={t("the-census-household-surveys-or-a-social-vulnerability")}>
        <div className={styles.indicators}>
          {INDICATORS.map(({ id, text, unit, unitText }) => {
            const key = areaKey(form, "a23", id), figure = form.value<Figure>(key, {}), label = t(text);
            return (
              <div className={styles.indicator} key={id}>
                <span>{label}</span>
                <TextField label={<FieldLabel accessible={label} />} value={figure.value ?? ""} placeholder="—" inputMode="decimal"
                  suffix={figure.unit && figure.unit !== unit ? figure.unit : t(unitText)}
                  onChange={(e) => form.set(key, { ...figure, value: e.target.value, unit: figure.unit ?? unit })} />
                <span className="muted">{t("year")}</span>
                <TextField label={<FieldLabel accessible={t("year-2", { label })} />} value={figure.year ?? ""} placeholder={t("e-g-2023")} inputMode="numeric"
                  onChange={(e) => form.set(key, { ...figure, year: e.target.value })} />
              </div>
            );
          })}
        </div>
      </ContextCard>
      {[
        ["livelihoods", t("main-livelihoods"), t("suggested"), t("what-do-most-residents-do-for-a-living")],
        [
          "profile", t("socio-economic-profile-and-trends"), t("optional-raises-your-c40-assessment-level"),
          t("describe-living-conditions-in-the-city-and-how"), t("the-climate-action-plan-or-the-city-development"),
        ],
        ["future", t("future-socio-economic-projections"), t("where-available"), t("how-the-economy-and-population-may-change-by"), t("national-or-city-development-plans")],
      ].map(([id, title, note, placeholder, hint]) => (
        <ContextCard key={id} title={title} note={note} sourceHint={hint} form={form} name={areaKey(form, "a23", id)}>
          <TextAnswer form={form} name={areaKey(form, "a23", id)} label={title} placeholder={placeholder} />
        </ContextCard>
      ))}
    </>
  );
}
