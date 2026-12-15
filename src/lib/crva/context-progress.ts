import {
  AGE_BANDS,
  CONTEXT_AREA,
  RIVERTON_BOUNDARY,
  contextGroups,
  contextSectors,
  meaningfulText,
  percentageTotalValid,
  populationFigureIssue,
  type ContextFeature,
} from "./context-model";
import type { AssessmentState, Step } from "./workflow";

function entered(value: unknown): boolean {
  if (value === null || value === undefined) return false;
  if (typeof value === "string") return !!value.trim();
  if (Array.isArray(value)) return value.length > 0 && value.some(entered);
  if (typeof value === "object") return Object.values(value).some(entered);
  return true;
}

/** Completion describes usable core answers; optional context never blocks navigation. */
export function contextComplete(form: AssessmentState, step: Step): boolean {
  const key = (part: string, field: string) => `${part}.${CONTEXT_AREA}.${field}`;
  if (step === "a1")
    return (
      form.terms.confirmed &&
      form.terms.mappings.every((mapping) => !!mapping.ipccTerm) &&
      entered(form.value(key("a1", "description"), RIVERTON_BOUNDARY))
    );
  if (step === "a21")
    return (
      entered(form.value(key("a21", "location"), "")) ||
      form
        .value<ContextFeature[]>(key("a21", "natural_features"), [])
        .some((feature) => entered(feature.name))
    );
  if (step === "a22") {
    const gender = form.value<Record<string, unknown>>(key("a22", "gender"), {});
    const age = form.value<{ bands?: { band: string; percent: unknown }[]; year?: unknown }>(
      key("a22", "age_profile"),
      {},
    );
    const life = form.value<Record<string, unknown>>(key("a22", "life_expectancy"), {});
    const genderValues = [
      gender.women,
      gender.men,
      ...(entered(gender.otherOrNotReported) ? [gender.otherOrNotReported] : []),
    ];
    const ages = AGE_BANDS.map((label) => age.bands?.find((band) => band.band === label)?.percent);
    return (
      [gender.year, life.year, age.year].every((value) => !populationFigureIssue(value, "year")) &&
      [life.women, life.men, ...(entered(life.average) ? [life.average] : [])].every(
        (value) => !populationFigureIssue(value, "life"),
      ) &&
      percentageTotalValid(genderValues) &&
      percentageTotalValid(ages)
    );
  }
  if (step === "a23")
    return [
      "poverty",
      "unemployment",
      "informal_work",
      "higher_education",
      "informal_settlements",
      "food_insecurity",
      "median_household_income",
      "livelihoods",
      "profile",
      "future",
    ].some((field) => entered(form.value(key("a23", field), null)));
  if (step === "a24") {
    const sectors = contextSectors(form);
    return (
      sectors.length > 0 &&
      sectors.every((sector) => {
        const definition = form.taxonomy.keySectors.find((item) => item.id === sector.keySector);
        return (
          sector.subSectors.length > 0 &&
          sector.subSectors.every((id) => definition?.subSectors.some((item) => item.id === id)) &&
          sector.subSectors.some(
            (id) =>
              meaningfulText(form.value(`a24.${id}.description`, "")) &&
              meaningfulText(form.value(`a24.${id}.key_assets`, "")),
          )
        );
      })
    );
  }
  if (step === "a25") {
    const groups = contextGroups(form);
    return (
      groups.length > 0 &&
      groups.every(
        (id) =>
          meaningfulText(form.value(`a25.${id}.description`, "")) &&
          meaningfulText(form.value(`a25.${id}.location`, "")),
      )
    );
  }
  return false;
}
