import type { AssessmentState } from "@/lib/crva/workflow";

export type ClimateItem = { id: string; label: string };
export type SelectedSector = { keySector: string; subSectors: string[] };
export type AffectedArea = { name: string; hazards: string[]; reason: string; source?: string };
export const AREA = "riverton_city";
export const districtMapKey = `c13.${AREA}.district_map`;

export function climateHazards(form: AssessmentState, future = false): ClimateItem[] {
  const today = form.value<string[]>(`b12.${AREA}.hazards`, []);
  const futureKey = `b22.${AREA}.hazards`;
  const ids = future && Object.hasOwn(form.answers, futureKey) ? form.value<string[]>(futureKey, []) : today;
  return ids.map((id) => form.taxonomy.hazards.find((h) => h.id === id) ?? { id, label: id });
}

export function climateAllHazards(form: AssessmentState) {
  return [
    ...new Map(
      [...climateHazards(form), ...climateHazards(form, true)].map((hazard) => [hazard.id, hazard]),
    ).values(),
  ];
}

export function climateReceptors(form: AssessmentState, sectors: boolean): ClimateItem[] {
  if (!sectors) {
    const custom = form.value<ClimateItem[]>(`a25.${AREA}.custom_groups`, []);
    return form
      .value<string[]>(`a25.${AREA}.vulnerable_groups`, [])
      .map((id) => [...form.taxonomy.groupOptions, ...custom].find((g) => g.id === id) ?? { id, label: id });
  }
  const selected = form.value<SelectedSector[]>(`a24.${AREA}.key_sectors`, []);
  const lookup = form.taxonomy.keySectors.flatMap((s) => s.subSectors);
  return [...new Set(selected.flatMap((s) => s.subSectors))].map(
    (id) => lookup.find((s) => s.id === id) ?? { id, label: id },
  );
}

export function impactBase(step: string, hazard: string, receptor: string, scenario = "medium"): string {
  return `${step}.${step.startsWith("c2") ? `${scenario}.` : ""}${hazard}.${receptor}`;
}

export function levelIsSet(form: AssessmentState, key: string): boolean {
  const level = form.levels[key];
  return Boolean(level?.value && (level.value !== "N/A" || level.naReason?.trim()));
}

export function matrixIsSet(form: AssessmentState, step: string, scenario = "medium"): boolean {
  const hazards = climateHazards(form, step.startsWith("c2"));
  const receptors = climateReceptors(form, step.endsWith("2"));
  return (
    hazards.length > 0 &&
    receptors.length > 0 &&
    hazards.every((h) =>
      receptors.every((r) => levelIsSet(form, `${impactBase(step, h.id, r.id, scenario)}.impact`)),
    )
  );
}

export function impactSummary(form: AssessmentState, step: string, scenario = "medium"): string {
  const hazards = climateHazards(form, step.startsWith("c2"));
  const receptors = climateReceptors(form, step.endsWith("2"));
  const hits = receptors.flatMap((r) => {
    const affected = hazards.filter((h) =>
      ["high", "very_high"].includes(form.levels[`${impactBase(step, h.id, r.id, scenario)}.impact`]?.value),
    );
    return affected.length ? [`${r.label}: ${affected.map((h) => h.label).join(", ")}`] : [];
  });
  return hits.length
    ? `Based on the levels you set, the most affected are: ${hits.join("; ")}.`
    : "No impact is set to High or Very high. Review the levels and describe which groups or sectors are most affected.";
}

export function hazardIncreases(form: AssessmentState, hazard: string, scenario = "medium"): boolean {
  const rank = ["very_low", "low", "medium", "high", "very_high"];
  return ["likelihood", "frequency", "intensity"].some((dimension) => {
    const now = rank.indexOf(form.levels[`b12.${hazard}.${dimension}`]?.value);
    const future = rank.indexOf(form.levels[`b22.${scenario}.${hazard}.${dimension}`]?.value);
    return now >= 0 && future > now;
  });
}
