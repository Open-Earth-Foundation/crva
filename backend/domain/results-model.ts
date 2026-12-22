import { climateHazards, climateReceptors, impactBase } from "./climate-model";
import { entered } from "./context-model";
import { RESULT_LEVELS, redactPrivateSourceNames, canShare, exportCsv, reportLevel, reportRisks } from "./report-model";
import { sourceLabel } from "./sources";
import { text } from "./text";
import { areaKey, cityArea, type AssessmentForm, type Risk, type Step, type Version } from "./workflow";

export { RESULT_LEVELS };

export function resultLevelRank(value: string | undefined): number {
  return RESULT_LEVELS.indexOf(value ?? "");
}

export function resultLevelLabel(form: AssessmentForm, value: string | undefined): string {
  if (!value) return text("not-rated");
  if (value === "N/A") return text("na");
  if (value === "dont_know") return text("dont-know");
  return form.taxonomy.levels.find((level) => level.id === value)?.label ?? value.replaceAll("_", " ");
}

export function resultText(form: AssessmentForm, key: string, fallback = ""): string {
  const value = form.value<unknown>(key, fallback);
  return typeof value === "string" || typeof value === "number" ? String(value) : fallback;
}

export function resultNumber(value: unknown): number | null {
  if (value === null || value === undefined || value === "") return null;
  if (typeof value === "object" && "value" in value) return resultNumber(value.value);
  if (typeof value !== "number" && typeof value !== "string") return null;
  if (typeof value === "string" && !value.trim()) return null;
  const number = typeof value === "string" ? Number(value.replaceAll(",", "")) : value;
  return Number.isFinite(number) ? number : null;
}

export function resultBoundedValue(value: unknown): string | undefined {
  return typeof value === "string" && /^[<>≤≥]\s*\d+(?:\.\d+)?$/.test(value.trim()) ? value.trim() : undefined;
}

export function resultFigure(form: AssessmentForm, key: string): number | null {
  return resultNumber(form.value<unknown>(key, null));
}

export function resultReason(form: AssessmentForm, key: string, answerKey?: string): string {
  return (form.levels[key]?.reason?.trim() || (answerKey ? resultText(form, answerKey).trim() : "") || text("no-reason-given"));
}

export function resultRiskNames(form: AssessmentForm, risk: Risk) {
  const groups = [...climateReceptors(form, false), ...form.taxonomy.groupOptions];
  const sectors = form.taxonomy.keySectors.flatMap(key => key.subSectors);
  return {
    hazard: form.taxonomy.hazards.find(hazard => hazard.id === risk.hazardId)?.label ?? risk.hazardId,
    receptors: [
      ...risk.groupIds.map(id => groups.find(group => group.id === id)?.label ?? id),
      ...risk.sectorIds.map(id => sectors.find(sector => sector.id === id)?.label ?? id),
    ],
  };
}

type SupportingStep = Extract<Step, "a21" | "a22" | "a23" | "b11" | "b12" | "b21" | "b22" | "c13" | "c23">;

/** Matrix coordinates come from B/C only. E remains the city's separate risk judgement. */
export function dashboardRiskEntries(form: AssessmentForm, future: boolean) {
  const hazardIds = new Set(climateHazards(form, future).map((hazard) => hazard.id));
  const priorities = form.priorityRiskIds.map((id) => form.keyRisks.find((risk) => risk.id === id))
    .filter((risk): risk is Risk => !!risk);
  const ordered = [...priorities, ...form.keyRisks.filter((risk) => !form.priorityRiskIds.includes(risk.id))];
  return ordered.map((risk, index) => {
    const likelihoodKey = `${future ? "b22.medium" : "b12"}.${risk.hazardId}.likelihood`;
    const selected = hazardIds.has(risk.hazardId);
    const likelihood = selected ? form.levels[likelihoodKey] : undefined;
    const keys = selected ? [
      ...risk.groupIds.map(id => impactBase(future ? "c21" : "c11", risk.hazardId, id)),
      ...risk.sectorIds.map(id => impactBase(future ? "c22" : "c12", risk.hazardId, id)),
    ] : [];
    // An unknown impact takes precedence. Equal ratings keep the first receptor.
    let impactKey: string | null = null, highest = -1;
    for (const base of keys) {
      const key = base + ".impact";
      const value = form.levels[key]?.value;
      const rank = value === "dont_know" ? RESULT_LEVELS.length : resultLevelRank(value);
      if (rank > highest) {
        highest = rank;
        impactKey = key;
      }
    }
    const impact = impactKey ? form.levels[impactKey] : undefined;
    return {
      risk, number: index + 1, priority: index < priorities.length, likelihood, impact, likelihoodKey,
      impactKey, x: resultLevelRank(impact?.value), y: resultLevelRank(likelihood?.value),
    };
  });
}

export function resultBand(likelihood: number, impact: number): number {
  const score = (likelihood + 1) * (impact + 1);
  return score >= 20 ? 4 : score >= 15 ? 3 : score >= 5 ? 2 : 1;
}

export function dashboardSupporting(form: AssessmentForm) {
  function section(step: SupportingStep, ...fields: string[]) {
    const owner = step === "b21" || step === "c23" ? "medium" : cityArea(form);
    const keys = fields.map(field => `${step}.${owner}.${field}`);
    return { step, title: text(`supporting-${step}`), keys, added: keys.some(key => entered(form.answers[key]?.value)) };
  }
  return [
    section("a21", "location", "natural_features"),
    section("a22", "population_2050", "over_65_share_2050"),
    section("a23", "profile", "poverty"),
    section("b11", "temperature_average", "rainfall_year"),
    section("b21", "temperature_change", "rainfall_change"),
    section("b12", "hazard_change", "local_stories"),
    section("b22", "risk_zones", "cascading_hazards"),
    section("c13", "affected_areas"),
    section("c23", "affected_areas"),
  ];
}

export { climateAllHazards as dashboardHazards } from "./climate-model";

/** Outside the app a source id says nothing, so exports name the source. */
function withSourceNames(form: AssessmentForm) {
  return Object.fromEntries(
    Object.entries(form.answers).map(([key, answer]) => [
      key, answer.sourceLink ? { ...answer, sourceLink: sourceLabel(form, answer.sourceLink) } : answer,
    ]),
  );
}

/** What the action-planning module gets: the ranked risks and who they affect. No answers, expert notes
 * or sources, and private document names are masked. */
export function hiapHandoff(form: AssessmentForm, version: Version) {
  const names = (risk: Risk) => ({
    vulnerableGroups: risk.groupIds.map((id) => climateReceptors(form, false).find((group) => group.id === id)?.label ??
      form.taxonomy.groupOptions.find((group) => group.id === id)?.label ?? id),
    sectors: risk.sectorIds.map(
      (id) => form.taxonomy.keySectors.flatMap((sector) => sector.subSectors).find((sector) => sector.id === id)?.label ?? id,
    ),
  });
  return redactPrivateSourceNames(form, {
    cityId: form.cityId, title: form.crva.title, version: version.version, generatedAt: version.createdAt,
    priorityRisks: reportRisks(form).map((risk) => ({
      rank: risk.rank, name: risk.name, hazard: risk.hazard, ...names(risk),
      today: reportLevel(form, `e1.${risk.id}.today`), in2050: reportLevel(form, `e1.${risk.id}.in_2050`),
    })),
  });
}

export function dashboardExport(form: AssessmentForm, version: number) {
  return redactPrivateSourceNames(form, {
    title: form.crva.title, version, mode: form.crva.mode,
    sources: form.documents.filter(doc => canShare(form, doc)).map(({ file, details }) => ({ file, details })),
    coverage: form.coverage, answers: withSourceNames(form), levels: form.levels, keyRisks: form.keyRisks,
    priorityRiskIds: form.priorityRiskIds, adaptiveFactors: form.adaptiveFactors, terms: form.terms,
  });
}

export function dashboardCsv(form: AssessmentForm): string {
  return exportCsv(form, [
    [text("csv-key"), text("csv-level"), text("csv-reason"), text("csv-confidence")],
    ...Object.entries(form.levels).map(([key, level]) => [
      key, resultLevelLabel(form, level.value), level.value === "N/A" ? level.naReason : level.reason,
      level.confidence,
    ]),
  ]);
}

export function climateSeries(form: AssessmentForm, today: string) {
  const values = (field: string) => (["low", "medium", "high"] as const).map(scenario => ({
    label: text(`scenario-${scenario}`),
    value: resultFigure(form, `b21.${scenario}.${field}`),
  }));
  return {
    heat: [{ label: today, value: resultFigure(form, areaKey(form, "b21", "very_hot_days_today")) }, ...values("very_hot_days")],
    rain: values("rainfall_change"),
  };
}
