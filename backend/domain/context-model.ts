import { text } from "./text";
import { areaKey, type AssessmentState } from "./workflow";

type Area = Pick<AssessmentState, "taxonomy">;
export const sectorListKey = (form: Area) => areaKey(form, "a24", "key_sectors");
export const groupListKey = (form: Area) => areaKey(form, "a25", "vulnerable_groups");

export type ContextSector = { keySector: string; subSectors: string[] };
export type ContextFeature = { type: string; name: string; effect: string; description: string; source?: string; };
export type TeamMember = { id: string; name: string; occupation: string; role: string };
export type CustomGroup = { id: string; label: string };
export type Figure = { value?: string | number; unit?: string; year?: string | number };
export const AGE_BANDS = ["0–14", "15–29", "30–44", "45–64", "65+"];
export type PopulationFigure = "percent" | "year" | "life";

export function populationFigureIssue(value: unknown, kind: PopulationFigure): string | undefined {
  const typed = String(value ?? "").trim();
  if (!typed) return text("enter-a-value");
  const lessThan = kind === "percent" && /^<\s*\d+(?:\.\d+)?$/.test(typed);
  const numeric = lessThan ? typed.replace(/^<\s*/, "") : typed;
  const number = Number(numeric);
  if (!/^\d+(?:\.\d+)?$/.test(numeric) || !Number.isFinite(number)) return text("enter-a-number");
  const thisYear = new Date().getFullYear();
  if (kind === "year")
    return Number.isInteger(number) && number >= 1000 && number <= thisYear ? undefined : text("enter-a-year", { thisYear });
  if (kind === "life") return number > 0 && number <= 130 ? undefined : text("enter-years-of-life");
  return number >= 0 && number <= 100 && (!lessThan || number > 0) ? undefined : text("enter-a-percentage");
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
  return form.value<ContextSector[]>(sectorListKey(form), []);
}

export function contextGroups(form: AssessmentState): string[] {
  return form.value<string[]>(groupListKey(form), []);
}

export function groupName(form: AssessmentState, id: string) {
  return (
    [...form.taxonomy.groupOptions, ...form.value<CustomGroup[]>(areaKey(form, "a25", "custom_groups"), [])].find((group) => group.id === id)?.label ?? id
  );
}

export function recordSlug(name: string, fallback = "city_record") {
  const slug = name.normalize("NFKD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/[^a-z0-9]+/g, "_").replace(/^_|_$/g, "");
  return slug || fallback;
}

/** An id that was never used, so a new item cannot pick up the answers and ratings of a
 * removed one with the same name. `randomUUID` is missing on plain-HTTP pages. */
export function newRecordId(name: string, fallback?: string) {
  const random = Array.from(crypto.getRandomValues(new Uint8Array(5)), (byte) => byte.toString(16).padStart(2, "0"));
  return `${recordSlug(name, fallback)}_${random.join("")}`;
}

export const customGroupId = (label: string) => `custom_${newRecordId(label, "group")}`;
