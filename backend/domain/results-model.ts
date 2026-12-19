import { climateHazards, climateReceptors, impactBase } from "./climate-model";
import { CONTEXT_AREA, entered } from "./context-model";
import { RESULT_LEVELS, redactPrivateSourceNames, canShare, exportCsv } from "./report-model";
import type { AssessmentForm, Risk, Step } from "./workflow";

export { RESULT_LEVELS };

export function resultLevelRank(value: string | undefined): number {
  return RESULT_LEVELS.indexOf(value ?? "");
}

export function resultLevelLabel(form: AssessmentForm, value: string | undefined): string {
  if (!value) return "Not rated";
  if (value === "N/A") return "N/A";
  if (value === "dont_know") return "Don’t know";
  return (
    form.taxonomy.levels.find((level) => level.id === value)?.label ??
    { very_low: "Very Low", low: "Low", medium: "Medium", high: "High", very_high: "Very high", dont_know: "Don’t know" }[value] ??
    value
  );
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
  return (form.levels[key]?.reason?.trim() || (answerKey ? resultText(form, answerKey).trim() : "") || "No reason given");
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
  function section(step: Step, title: string, ...fields: string[]) {
    const owner = step === "b21" || step === "c23" ? "medium" : CONTEXT_AREA;
    const keys = fields.map(field => `${step}.${owner}.${field}`);
    return { step, title, keys, added: keys.some(key => entered(form.answers[key]?.value)) };
  }
  return [
    section("a21", "Location and natural features", "location", "natural_features"),
    section("a22", "Future population", "population_2050", "over_65_share_2050"),
    section("a23", "Socio-economic profile", "profile", "poverty"),
    section("b11", "Temperature and rainfall records", "temperature_average", "rainfall_year"),
    section("b21", "Future climate and scenarios", "temperature_change", "rainfall_change"),
    section("b12", "Hazard changes and local stories", "hazard_change", "local_stories"),
    section("b22", "Risk zones and cascading hazards", "risk_zones", "cascading_hazards"),
    section("c13", "Most affected areas today", "affected_areas"),
    section("c23", "Most affected areas in 2050", "affected_areas"),
  ];
}

export { climateAllHazards as dashboardHazards } from "./climate-model";

export function dashboardExport(form: AssessmentForm, version: number) {
  return redactPrivateSourceNames(form, {
    title: form.crva.title, version, mode: form.crva.mode,
    sources: form.documents.filter(doc => canShare(form, doc)).map(({ file, details }) => ({ file, details })),
    coverage: form.coverage, answers: form.answers, levels: form.levels, keyRisks: form.keyRisks,
    priorityRiskIds: form.priorityRiskIds, adaptiveFactors: form.adaptiveFactors, terms: form.terms,
  });
}

export function dashboardCsv(form: AssessmentForm): string {
  return exportCsv(form, [
    ["Key", "Level", "Reason", "Confidence"],
    ...Object.entries(form.levels).map(([key, level]) => [
      key, resultLevelLabel(form, level.value), level.value === "N/A" ? level.naReason : level.reason,
      level.confidence,
    ]),
  ]);
}

export function climateSeries(form: AssessmentForm, today: string, capitalize = false) {
  const values = (field: string) => ["low", "medium", "high"].map(scenario => ({
    label: capitalize ? scenario[0].toUpperCase() + scenario.slice(1) : scenario,
    value: resultFigure(form, `b21.${scenario}.${field}`),
  }));
  return {
    heat: [{ label: today, value: resultFigure(form, "b21.riverton_city.very_hot_days_today") }, ...values("very_hot_days")],
    rain: values("rainfall_change"),
  };
}
