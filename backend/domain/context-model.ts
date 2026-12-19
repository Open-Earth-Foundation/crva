import type { AssessmentState } from "./workflow";

export const CONTEXT_AREA = "riverton_city";
export const sectorListKey = `a24.${CONTEXT_AREA}.key_sectors`;
export const groupListKey = `a25.${CONTEXT_AREA}.vulnerable_groups`;

export type ContextSector = { keySector: string; subSectors: string[] };
export type ContextFeature = { type: string; name: string; effect: string; description: string; source?: string; };
export type TeamMember = { id: string; name: string; occupation: string; role: string };
export const RIVERTON_TEAM: TeamMember[] = [
  { id: "lead", name: "Ana Pérez", occupation: "Lead Climate Change Directorate", role: "Admin" },
];
export const RIVERTON_BOUNDARY = "The assessment covers the City of Riverton (187 km²), using the official administrative boundary.";
export type CustomGroup = { id: string; label: string };
export type Figure = { value?: string | number; unit?: string; year?: string | number };
export const AGE_BANDS = ["0–14", "15–29", "30–44", "45–64", "65+"];
export type PopulationFigure = "percent" | "year" | "life";

export function populationFigureIssue(value: unknown, kind: PopulationFigure): string | undefined {
  const text = String(value ?? "").trim();
  if (!text) return "Enter a value.";
  const lessThan = kind === "percent" && /^<\s*\d+(?:\.\d+)?$/.test(text);
  const numeric = lessThan ? text.replace(/^<\s*/, "") : text;
  const number = Number(numeric);
  if (!/^\d+(?:\.\d+)?$/.test(numeric) || !Number.isFinite(number)) return "Enter a number.";
  if (kind === "year")
    return Number.isInteger(number) && number >= 1000 && number <= new Date().getFullYear()
      ? undefined
      : `Enter a whole year from 1000 to ${new Date().getFullYear()}.`;
  if (kind === "life")
    return number > 0 && number <= 130 ? undefined : "Enter years greater than 0 and no more than 130.";
  return number >= 0 && number <= 100 && (!lessThan || number > 0) ? undefined : "Enter a percentage from 0 to 100 (for example, <1).";
}

/** Allow rounded percentages and less-than observations such as the census's <1. */
export function percentageTotalValid(values: unknown[]): boolean {
  if (values.some((value) => populationFigureIssue(value, "percent"))) return false;
  const lower = values.reduce<number>((sum, value) => sum + (String(value).trim().startsWith("<") ? 0 : Number(value)), 0);
  const upper = values.reduce<number>((sum, value) => sum + Number(String(value).trim().replace(/^<\s*/, "")), 0);
  return lower <= 101 && upper >= 99;
}

export function entered(value: unknown): boolean {
  if (value === null || value === undefined) return false;
  if (typeof value === "string") return !!value.trim();
  if (Array.isArray(value)) return value.some(entered);
  if (typeof value === "object") return Object.values(value).some(entered);
  return true;
}

export function meaningfulText(value: unknown): boolean {
  return typeof value === "string" ? !!value.trim() : Array.isArray(value) && value.some(meaningfulText);
}

export function contextSectors(form: AssessmentState): ContextSector[] {
  return form.value<ContextSector[]>(sectorListKey, []);
}

export function contextGroups(form: AssessmentState): string[] {
  return form.value<string[]>(groupListKey, []);
}

export function groupName(form: AssessmentState, id: string) {
  return (
    [...form.taxonomy.groupOptions, ...form.value<CustomGroup[]>(`a25.${CONTEXT_AREA}.custom_groups`, [])].find((group) => group.id === id)?.label ?? id
  );
}

export function uniqueRecordId(name: string, ids: string[], prefix = "", fallback = "city_record") {
  const slug = name.normalize("NFKD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/[^a-z0-9]+/g, "_").replace(/^_|_$/g, "");
  const stem = prefix + (slug || fallback);
  let id = stem, index = 2;
  while (ids.includes(id)) id = `${stem}_${index++}`;
  return id;
}

export function customGroupId(label: string, existing: string[]) {
  return uniqueRecordId(label, existing, "custom_", "group");
}
