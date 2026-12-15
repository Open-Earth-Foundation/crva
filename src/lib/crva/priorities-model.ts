import type { Answer, AssessmentState, Inputs, Level, Risk } from "./workflow";
import { climateAllHazards, climateReceptors } from "./climate-model";
import { userAnswer, withLevel } from "./assessment-api";

export type CustomGroupMapping = { customGroupId: string; customGroupName: string; commonGroupId: string };

export type PreviousRiskAssessment = {
  risk: Risk;
  levels: { today?: Level; in2050?: Level };
  answers: Record<string, Answer>;
};

const sameIds = (left: string[], right: string[]) =>
  JSON.stringify([...new Set(left)].sort()) === JSON.stringify([...new Set(right)].sort());

/** Labels and list order do not change the subject of a city's judgement. */
export function riskDependenciesChanged(before: Risk, after: Risk) {
  const custom = (risk: Risk) =>
    risk.basisCells.map((key) => key.split(".").at(-2) ?? "").filter((id) => id.startsWith("custom_"));
  return (
    before.hazardId !== after.hazardId ||
    !sameIds(before.groupIds, after.groupIds) ||
    !sameIds(before.sectorIds, after.sectorIds) ||
    !sameIds(custom(before), custom(after))
  );
}

/** Archive obsolete reasoning, and use explicit level clears that survive APIs without DELETE. */
export function reassessRiskChanges(inputs: Inputs, risks: Risk[]): Inputs {
  let next = { ...inputs, keyRisks: risks };
  for (const risk of risks) {
    const previous = inputs.keyRisks.find((item) => item.id === risk.id);
    if (!previous || !riskDependenciesChanged(previous, risk)) continue;
    const prefix = `e1.${risk.id}`,
      historyKey = `${prefix}.assessment_history`;
    const fields = [
      `${prefix}.description`,
      `${prefix}.why_today`,
      `${prefix}.why_2050`,
      `${prefix}.cascading_description`,
      `e2.${risk.id}.why_it_matters`,
    ];
    const archived: PreviousRiskAssessment = {
      risk: previous,
      levels: { today: inputs.levels[`${prefix}.today`], in2050: inputs.levels[`${prefix}.in_2050`] },
      answers: Object.fromEntries(
        [...fields, `${prefix}.custom_group_mappings`].flatMap((key) =>
          inputs.answers[key] ? [[key, inputs.answers[key]]] : [],
        ),
      ),
    };
    const oldHistory = inputs.answers[historyKey]?.value;
    const history = Array.isArray(oldHistory) ? oldHistory : [];
    const answers = { ...next.answers, [historyKey]: userAnswer([...history, archived]) };
    for (const field of fields) {
      if (!answers[field]) continue;
      answers[field] =
        field === `${prefix}.description`
          ? { ...userAnswer(answers[field].value, answers[field]), sourceLink: undefined }
          : { ...userAnswer("", answers[field]), sourceLink: undefined };
    }
    next = {
      ...next,
      answers,
      keyRisks: next.keyRisks.map((item) => (item.id === risk.id ? { ...item, expertNote: null } : item)),
    };
    for (const period of ["today", "in_2050"])
      next = withLevel(next, `${prefix}.${period}`, {
        value: "",
        reason: null,
        confidence: null,
        naReason: null,
      });
  }
  return next;
}

export function riskIssues(form: AssessmentState, risk: Risk): string[] {
  const issues: string[] = [];
  if (!climateAllHazards(form).some((h) => h.id === risk.hazardId))
    issues.push("The hazard is no longer selected in part B.");
  const groups = climateReceptors(form, false).map((g) => g.id);
  const mappings = form.value<CustomGroupMapping[]>(`e1.${risk.id}.custom_group_mappings`, []);
  if (
    risk.groupIds.some(
      (id) =>
        !groups.includes(id) &&
        !mappings.some((m) => m.commonGroupId === id && groups.includes(m.customGroupId)),
    )
  )
    issues.push("A group is no longer selected in part A.");
  const sectors = climateReceptors(form, true).map((s) => s.id);
  if (risk.sectorIds.some((id) => !sectors.includes(id)))
    issues.push("A sector is no longer selected in part A.");
  return issues;
}

export function riskNames(form: AssessmentState, risk: Risk) {
  const sectors = form.taxonomy.keySectors.flatMap((s) => s.subSectors);
  const mappings = form.value<CustomGroupMapping[]>(`e1.${risk.id}.custom_group_mappings`, []);
  const groups = risk.groupIds.map(
    (id) =>
      mappings
        .filter((m) => m.commonGroupId === id)
        .map((m) => m.customGroupName)
        .join(" / ") ||
      form.taxonomy.groupOptions.find((g) => g.id === id)?.label ||
      id,
  );
  const sectorNames = risk.sectorIds.map((id) => sectors.find((s) => s.id === id)?.label ?? id);
  return {
    hazard: form.taxonomy.hazards.find((h) => h.id === risk.hazardId)?.label ?? risk.hazardId,
    groups,
    sectors: sectorNames,
    receptors: [...groups, ...sectorNames],
  };
}

export function priorityList(form: AssessmentState): Risk[] {
  return [...new Set(form.priorityRiskIds)].flatMap((id) => {
    const risk = form.keyRisks.find((r) => r.id === id);
    return risk ? [risk] : [];
  });
}

export function levelLabel(form: AssessmentState, key: string): string {
  const value = form.levels[key]?.value;
  return value ? (form.taxonomy.levels.find((l) => l.id === value)?.label ?? value) : "Not set";
}

export function movePriority(ids: string[], id: string, index: number): string[] {
  if (!ids.includes(id)) return ids;
  const next = ids.filter((item) => item !== id);
  next.splice(Math.max(0, Math.min(index, next.length)), 0, id);
  return next;
}

export function uniqueRecordId(name: string, ids: string[]): string {
  const stem =
    name
      .normalize("NFKD")
      .replace(/[\u0300-\u036f]/g, "")
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "_")
      .replace(/^_|_$/g, "") || "city_record";
  let id = stem;
  let index = 2;
  while (ids.includes(id)) id = `${stem}_${index++}`;
  return id;
}

export function basisLabel(form: AssessmentState, key: string) {
  const parts = key.split(".");
  const future = parts[0].startsWith("c2");
  const hazard = parts[future ? 2 : 1];
  const receptor = parts[future ? 3 : 2];
  const name =
    form.taxonomy.groupOptions.find((g) => g.id === receptor)?.label ??
    form.taxonomy.keySectors.flatMap((s) => s.subSectors).find((s) => s.id === receptor)?.label ??
    receptor;
  return `${parts[0].toUpperCase().replace(/([12])([12])$/, "$1.$2")} ${form.taxonomy.hazards.find((h) => h.id === hazard)?.label ?? hazard} × ${name}: ${levelLabel(form, key)}`;
}
