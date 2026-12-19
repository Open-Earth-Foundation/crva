import { climateHazards, climateReceptors, impactBase } from "./climate-model";
import { CONTEXT_AREA } from "./context-model";
import { redactPrivateSourceNames } from "./report-model";
import type { AssessmentForm, Level, Risk, Step } from "./workflow";

export const RESULT_LEVELS = ["very_low", "low", "medium", "high", "very_high"] as const;
export type ResultPeriod = "today" | "in_2050";

export function resultLevelRank(value: string | undefined): number {
  return RESULT_LEVELS.indexOf(value as (typeof RESULT_LEVELS)[number]);
}

export function resultLevelLabel(form: AssessmentForm, value: string | undefined): string {
  if (!value) return "Not rated";
  if (value === "N/A") return "N/A";
  if (value === "dont_know") return "Don’t know";
  return (
    form.taxonomy.levels.find((level) => level.id === value)?.label ??
    {
      very_low: "Very Low",
      low: "Low",
      medium: "Medium",
      high: "High",
      very_high: "Very high",
      dont_know: "Don’t know",
    }[value] ??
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
  return typeof value === "string" && /^[<>≤≥]\s*\d+(?:\.\d+)?$/.test(value.trim())
    ? value.trim()
    : undefined;
}

export function resultFigure(form: AssessmentForm, key: string): number | null {
  return resultNumber(form.value<unknown>(key, null));
}

export function resultReason(form: AssessmentForm, key: string, answerKey?: string): string {
  return (
    form.levels[key]?.reason?.trim() ||
    (answerKey ? resultText(form, answerKey).trim() : "") ||
    "No reason given"
  );
}

export function resultRiskNames(form: AssessmentForm, risk: Risk) {
  const groups = climateReceptors(form, false);
  const sectors = climateReceptors(form, true);
  return {
    hazard: form.taxonomy.hazards.find((hazard) => hazard.id === risk.hazardId)?.label ?? risk.hazardId,
    receptors: [
      ...risk.groupIds.map(
        (id) =>
          groups.find((group) => group.id === id)?.label ??
          form.taxonomy.groupOptions.find((group) => group.id === id)?.label ??
          id,
      ),
      ...risk.sectorIds.map(
        (id) =>
          sectors.find((sector) => sector.id === id)?.label ??
          form.taxonomy.keySectors.flatMap((key) => key.subSectors).find((sector) => sector.id === id)
            ?.label ??
          id,
      ),
    ],
  };
}

export type MatrixRisk = {
  risk: Risk;
  number: number;
  priority: boolean;
  likelihood: Level | undefined;
  impact: Level | undefined;
  likelihoodKey: string;
  impactKey: string | null;
  x: number;
  y: number;
  receptor: string;
};

/** Matrix coordinates come from B/C only. E remains the city's separate risk judgement. */
export function dashboardRiskEntries(form: AssessmentForm, future: boolean): MatrixRisk[] {
  const hazardIds = new Set(climateHazards(form, future).map((hazard) => hazard.id));
  const priorities = form.priorityRiskIds
    .map((id) => form.keyRisks.find((risk) => risk.id === id))
    .filter((risk): risk is Risk => !!risk);
  const ordered = [...priorities, ...form.keyRisks.filter((risk) => !form.priorityRiskIds.includes(risk.id))];
  return ordered.map((risk, index) => {
    const likelihoodKey = `${future ? "b22.medium" : "b12"}.${risk.hazardId}.likelihood`;
    const targets = (
      hazardIds.has(risk.hazardId)
        ? [
            ...risk.groupIds.map((id) => ({
              id,
              key: `${impactBase(future ? "c21" : "c11", risk.hazardId, id)}.impact`,
            })),
            ...risk.sectorIds.map((id) => ({
              id,
              key: `${impactBase(future ? "c22" : "c12", risk.hazardId, id)}.impact`,
            })),
          ]
        : []
    )
      .filter(
        (target) =>
          resultLevelRank(form.levels[target.key]?.value) >= 0 ||
          form.levels[target.key]?.value === "dont_know",
      )
      .sort((a, b) => {
        const aUnknown = form.levels[a.key]?.value === "dont_know",
          bUnknown = form.levels[b.key]?.value === "dont_know";
        return (
          Number(bUnknown) - Number(aUnknown) ||
          resultLevelRank(form.levels[b.key]?.value) - resultLevelRank(form.levels[a.key]?.value)
        );
      });
    const target = targets[0];
    const likelihood = hazardIds.has(risk.hazardId) ? form.levels[likelihoodKey] : undefined,
      impact = target ? form.levels[target.key] : undefined;
    const names = resultRiskNames(form, risk);
    return {
      risk,
      number: index + 1,
      priority: index < priorities.length,
      likelihood,
      impact,
      likelihoodKey,
      impactKey: target?.key ?? null,
      x: resultLevelRank(impact?.value),
      y: resultLevelRank(likelihood?.value),
      receptor: names.receptors.join(" · ") || "No affected group or sector selected",
    };
  });
}

export function resultBand(likelihood: number, impact: number): number {
  const score = (likelihood + 1) * (impact + 1);
  return score >= 20 ? 4 : score >= 15 ? 3 : score >= 5 ? 2 : 1;
}

export const RESULT_SUPPORTING: { title: string; step: Step; keys: string[] }[] = [
  {
    title: "Location and natural features",
    step: "a21",
    keys: [`a21.${CONTEXT_AREA}.location`, `a21.${CONTEXT_AREA}.natural_features`],
  },
  {
    title: "Future population",
    step: "a22",
    keys: [`a22.${CONTEXT_AREA}.population_2050`, `a22.${CONTEXT_AREA}.over_65_share_2050`],
  },
  {
    title: "Socio-economic profile",
    step: "a23",
    keys: [`a23.${CONTEXT_AREA}.profile`, `a23.${CONTEXT_AREA}.poverty`],
  },
  {
    title: "Temperature and rainfall records",
    step: "b11",
    keys: [`b11.${CONTEXT_AREA}.temperature_average`, `b11.${CONTEXT_AREA}.rainfall_year`],
  },
  {
    title: "Future climate and scenarios",
    step: "b21",
    keys: ["b21.medium.temperature_change", "b21.medium.rainfall_change"],
  },
  {
    title: "Hazard changes and local stories",
    step: "b12",
    keys: [`b12.${CONTEXT_AREA}.hazard_change`, `b12.${CONTEXT_AREA}.local_stories`],
  },
  {
    title: "Risk zones and cascading hazards",
    step: "b22",
    keys: [`b22.${CONTEXT_AREA}.risk_zones`, `b22.${CONTEXT_AREA}.cascading_hazards`],
  },
  { title: "Most affected areas today", step: "c13", keys: [`c13.${CONTEXT_AREA}.affected_areas`] },
  { title: "Most affected areas in 2050", step: "c23", keys: ["c23.medium.affected_areas"] },
];

function hasValue(value: unknown): boolean {
  if (value === null || value === undefined || value === "") return false;
  if (typeof value === "string") return !!value.trim();
  if (Array.isArray(value)) return value.some(hasValue);
  if (typeof value === "object") return Object.values(value).some(hasValue);
  return true;
}

export function dashboardSupporting(form: AssessmentForm) {
  return RESULT_SUPPORTING.map((item) => ({
    ...item,
    added: item.keys.some((key) => hasValue(form.answers[key]?.value)),
  }));
}

export { climateAllHazards as dashboardHazards } from "./climate-model";

export function dashboardExport(form: AssessmentForm, version: number) {
  return redactPrivateSourceNames(form, {
    title: form.crva.title,
    version,
    mode: form.crva.mode,
    sources: form.documents
      .filter(
        (document) =>
          form.taxonomy.licences.find((licence) => licence.id === document.details.licence)?.shareable,
      )
      .map((document) => ({ file: document.file, details: document.details })),
    coverage: form.coverage,
    answers: form.answers,
    levels: form.levels,
    keyRisks: form.keyRisks,
    priorityRiskIds: form.priorityRiskIds,
    adaptiveFactors: form.adaptiveFactors,
    terms: form.terms,
  });
}

function csvCell(value: unknown): string {
  const raw = value === null || value === undefined ? "" : String(value);
  const safe = /^\s*[=+\-@\t\r]/.test(raw) ? `'${raw}` : raw;
  return `"${safe.replaceAll('"', '""')}"`;
}

export function dashboardCsv(form: AssessmentForm): string {
  return redactPrivateSourceNames(form, [
    ["Key", "Level", "Reason", "Confidence"],
    ...Object.entries(form.levels).map(([key, level]) => [
      key,
      resultLevelLabel(form, level.value),
      level.value === "N/A" ? level.naReason : level.reason,
      level.confidence,
    ]),
  ])
    .map((row) => row.map(csvCell).join(","))
    .join("\r\n");
}
