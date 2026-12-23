import { climateComplete } from "./climate-progress";
import { climateHazards, climateReceptors } from "./climate-model";
import { contextComplete } from "./context-progress";
import { prioritiesComplete } from "./priorities-progress";
import { isStep, partTitle, parts, required, steps, type AssessmentState, type Step } from "./workflow";

export function completed(form: AssessmentState, step: Step): boolean {
  if (step.startsWith("a")) return contextComplete(form, step);
  if (step.startsWith("b") || step.startsWith("c")) return climateComplete(form, step);
  return prioritiesComplete(form, step);
}

/** Only live core inputs need approval. Optional evidence and answers for
 * removed entities are retained for editing but cannot block reporting. */
export function needsConfirmation(form: AssessmentState, key: string) {
  const tokens = key.split(".");
  const [step, id] = tokens;
  if (!isStep(step) || !required(step) || form.answers[key]?.confirmed) return false;
  const field = tokens.at(-1) ?? "";
  if (step === "a1") return ["boundary", "description", "ipcc_terms"].includes(field);
  if (step === "a22") return ["gender", "age_profile", "life_expectancy"].includes(field);
  if (step === "a24")
    return (
      field === "key_sectors" || (["description", "key_assets"].includes(field) && climateReceptors(form, true).some((s) => s.id === id))
    );
  if (step === "a25")
    return (
      field === "vulnerable_groups" ||
      (["description", "size", "location"].includes(field) && climateReceptors(form, false).some((g) => g.id === id))
    );
  if (step === "b12" || step === "b22") {
    if (field === "hazards") return true;
    const future = step === "b22";
    if (future && id !== "medium") return false;
    const hazard = future ? tokens[2] : id;
    if (!climateHazards(form, future).some((h) => h.id === hazard)) return false;
    if (!field.endsWith("_reason")) return field === "description" || field === "timescale";
    return form.levels[key.slice(0, -"_reason".length)]?.value !== "N/A";
  }
  if (step.startsWith("c")) {
    const future = step.startsWith("c2");
    if (future && id !== "medium") return false;
    if (field === "summary") return true;
    if (future) return false; // Future impact descriptions are optional, including the medium scenario.
    if (field !== "description") return false;
    return (
      form.levels[key.replace(/\.description$/, ".impact")]?.value !== "N/A" &&
      climateHazards(form, future).some((h) => h.id === tokens.at(-3)) &&
      climateReceptors(form, step.endsWith("2")).some((r) => r.id === tokens.at(-2))
    );
  }
  if (step === "d1")
    return (
      field === "factors" ||
      (field === "description" && form.adaptiveFactors.some((f) => f.id === id) && form.levels[`d1.${id}.strength`]?.value !== "N/A")
    );
  if (step === "e1") {
    if (field === "key_risks") return true;
    const risk = form.keyRisks.find((r) => r.id === id);
    return (
      !!risk &&
      (field === "description" || (field === "why_today" && form.levels[`e1.${id}.today`]?.value !== "N/A") ||
        (field === "why_2050" && form.levels[`e1.${id}.in_2050`]?.value !== "N/A") ||
        (field === "cascading_description" && risk.cascading))
    );
  }
  return step === "e2" && field === "why_it_matters" && form.priorityRiskIds.includes(id);
}

/** Shows the rules of `backend/app/completeness.py`, which decides, while the city types. Both run
 * `contracts/completeness-cases.json`. */
export function progressFor(form: AssessmentState) {
  const complete = steps.filter((step) => completed(form, step));
  const missing = steps.filter((step) => required(step) && !complete.includes(step));
  const unconfirmed = Object.keys(form.answers).filter((key) => needsConfirmation(form, key));
  const progress = parts.map((part) => {
    const core = part.steps.filter(required);
    const done = core.filter((step) => complete.includes(step)).length;
    return { ...part, title: partTitle(part.id), done, total: core.length, percent: Math.round((done / core.length) * 100) };
  });
  return { complete, missing, unconfirmed, progress, ready: missing.length === 0 && unconfirmed.length === 0 };
}

export type Progress = ReturnType<typeof progressFor>;
