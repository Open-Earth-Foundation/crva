import type { AssessmentState, Step } from "@/lib/crva/workflow";
import {
  AREA,
  climateHazards,
  climateReceptors,
  impactBase,
  levelIsSet,
  matrixIsSet,
  type AffectedArea,
} from "./climate-model";

export function climateComplete(form: AssessmentState, step: Step): boolean {
  if (step === "b12" || step === "b22") {
    const future = step === "b22";
    const hazards = climateHazards(form, future);
    return (
      hazards.length > 0 &&
      hazards.every((hazard) => {
        const base = `${step}.${future ? "medium." : ""}${hazard.id}`;
        return (
          ["likelihood", "frequency", "intensity"].every((d) => levelIsSet(form, `${base}.${d}`)) &&
          (future
            ? Boolean(form.value(`${base}.timescale`, ""))
            : Boolean(form.value(`b12.${hazard.id}.description`, "").trim()))
        );
      })
    );
  }
  if (["c11", "c12", "c21", "c22"].includes(step)) {
    if (!matrixIsSet(form, step)) return false;
    if (!form.value(`${step}.${step.startsWith("c2") ? "medium" : AREA}.summary`, "").trim()) return false;
    if (form.clima || step.startsWith("c2")) return true;
    return climateHazards(form).every((h) =>
      climateReceptors(form, step.endsWith("2")).every((r) => {
        const base = impactBase(step, h.id, r.id);
        return (
          form.levels[`${base}.impact`]?.value === "N/A" ||
          Boolean(
            form.value(`${base}.description`, "").trim() || form.levels[`${base}.impact`]?.reason?.trim(),
          )
        );
      }),
    );
  }
  if (step === "c13" || step === "c23")
    return form
      .value<AffectedArea[]>(`${step}.${step === "c23" ? "medium" : AREA}.affected_areas`, [])
      .some((a) => a.name.trim() && a.hazards.length);
  return Object.keys(form.answers).some((k) => k.startsWith(`${step}.`));
}
