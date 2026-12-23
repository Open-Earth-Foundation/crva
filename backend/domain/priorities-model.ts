import { userAnswer, withoutItems } from "./answers";
import { climateAllHazards, climateReceptors } from "./climate-model";
import { text } from "./text";
import { riskKey, type AssessmentState, type Inputs, type Risk } from "./workflow";

export type CustomGroupMapping = { customGroupId: string; customGroupName: string; commonGroupId: string };

const sameIds = (left: string[], right: string[]) =>
  JSON.stringify([...new Set(left)].sort()) === JSON.stringify([...new Set(right)].sort());

/** Labels and list order do not change the subject of a city's judgement. */
export function riskDependenciesChanged(before: Risk, after: Risk) {
  const custom = (risk: Risk) => risk.basisCells.map((key) => key.split(".").at(-2) ?? "").filter((id) => id.startsWith("custom_"));
  return (
    before.hazardId !== after.hazardId || !sameIds(before.groupIds, after.groupIds) || !sameIds(before.sectorIds, after.sectorIds) ||
    !sameIds(custom(before), custom(after))
  );
}

/** Keep the reasoning that no longer fits as a previous assessment, and ask for a new one. */
export function reassessRiskChanges(inputs: Inputs, risks: Risk[]): Inputs {
  const answers = { ...inputs.answers }, levels = { ...inputs.levels };
  const keyRisks = risks.map((risk) => {
    const previous = inputs.keyRisks.find((item) => item.id === risk.id);
    if (!previous || !riskDependenciesChanged(previous, risk)) return risk;
    const prefix = `e1.${risk.id}`;
    const fields = [
      `${prefix}.description`, `${prefix}.why_today`, `${prefix}.why_2050`, `${prefix}.cascading_description`,
      `e2.${risk.id}.why_it_matters`,
    ];
    const { name, hazardId, sectorIds, groupIds, basisCells, expertNote } = previous;
    const archived: Risk["previousAssessments"][number] = {
      risk: { name, hazardId, sectorIds, groupIds, basisCells, expertNote },
      today: levels[`${prefix}.today`], in2050: levels[`${prefix}.in_2050`],
      answers: Object.fromEntries(
        [...fields, `${prefix}.custom_group_mappings`].flatMap((key) => answers[key] ? [[key, answers[key]]] : []),
      ),
    };
    for (const field of fields) {
      if (!answers[field]) continue;
      const value = field === `${prefix}.description` ? answers[field].value : "";
      answers[field] = { ...userAnswer(value, answers[field]), sourceLink: undefined };
    }
    delete levels[`${prefix}.today`];
    delete levels[`${prefix}.in_2050`];
    return { ...risk, expertNote: null, previousAssessments: [...(previous.previousAssessments ?? []), archived] };
  });
  return { ...inputs, answers, levels, keyRisks };
}

export const withoutHistory = (risks: Risk[]): Risk[] => risks.map((risk) => ({ ...risk, previousAssessments: [] }));

/** Save the E1 list. A removed risk takes its answers, ratings and rank with it. */
export function changeRisks(inputs: Inputs, risks: Risk[], area: Pick<AssessmentState, "taxonomy">): Inputs {
  const removed = inputs.keyRisks.map((risk) => risk.id).filter((id) => !risks.some((risk) => risk.id === id));
  const next = reassessRiskChanges(inputs, risks), key = riskKey(area);
  const answers = withoutItems(next.answers, ["e1", "e2"], removed);
  return {
    ...next, levels: withoutItems(next.levels, ["e1", "e2"], removed),
    priorityRiskIds: removed.length ? next.priorityRiskIds.filter((id) => !removed.includes(id)) : next.priorityRiskIds,
    answers: { ...answers, [key]: userAnswer(withoutHistory(next.keyRisks), inputs.answers[key]) },
  };
}

export function riskIssues(form: AssessmentState, risk: Risk): string[] {
  const issues: string[] = [];
  if (!climateAllHazards(form).some((h) => h.id === risk.hazardId))
    issues.push(text("hazard-not-selected"));
  const groups = climateReceptors(form, false).map((g) => g.id);
  const mappings = form.value<CustomGroupMapping[]>(`e1.${risk.id}.custom_group_mappings`, []);
  if (
    risk.groupIds.some((id) => !groups.includes(id) && !mappings.some((m) => m.commonGroupId === id && groups.includes(m.customGroupId)))
  )
    issues.push(text("group-not-selected"));
  const sectors = climateReceptors(form, true).map((s) => s.id);
  if (risk.sectorIds.some((id) => !sectors.includes(id)))
    issues.push(text("sector-not-selected"));
  return issues;
}

export function riskNames(form: AssessmentState, risk: Risk) {
  const sectors = form.taxonomy.keySectors.flatMap((s) => s.subSectors);
  const mappings = form.value<CustomGroupMapping[]>(`e1.${risk.id}.custom_group_mappings`, []);
  const groups = risk.groupIds.map(
    (id) =>
      mappings.filter((m) => m.commonGroupId === id).map((m) => m.customGroupName).join(" / ") ||
      form.taxonomy.groupOptions.find((g) => g.id === id)?.label ||
      id,
  );
  const sectorNames = risk.sectorIds.map((id) => sectors.find((s) => s.id === id)?.label ?? id);
  return {
    hazard: form.taxonomy.hazards.find((h) => h.id === risk.hazardId)?.label ?? risk.hazardId,
    groups, sectors: sectorNames, receptors: [...groups, ...sectorNames],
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
  return value ? (form.taxonomy.levels.find((l) => l.id === value)?.label ?? value) : text("not-set");
}

export function movePriority(ids: string[], id: string, index: number): string[] {
  if (!ids.includes(id)) return ids;
  const next = ids.filter((item) => item !== id);
  next.splice(Math.max(0, Math.min(index, next.length)), 0, id);
  return next;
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
