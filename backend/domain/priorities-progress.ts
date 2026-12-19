import type { AssessmentState, Step } from "./workflow";
import { levelIsSet } from "./climate-model";
import { priorityList, riskIssues } from "./priorities-model";

export function prioritiesComplete(form: AssessmentState, step: Step): boolean {
  if (step === "d1") {
    return (["helps", "holds"] as const).every((effect) => {
      const factors = form.adaptiveFactors.filter((f) => f.effect === effect);
      return (
        factors.length >= 4 &&
        factors.every(
          (f) =>
            Boolean(f.name.trim()) &&
            levelIsSet(form, `d1.${f.id}.strength`) &&
            (form.levels[`d1.${f.id}.strength`]?.value === "N/A" ||
              Boolean(
                form.value(`d1.${f.id}.description`, "").trim() ||
                form.levels[`d1.${f.id}.strength`]?.reason?.trim(),
              )),
        )
      );
    });
  }
  if (step === "e1")
    return (
      form.keyRisks.length > 0 &&
      form.keyRisks.every(
        (r) =>
          r.name.trim() &&
          (r.groupIds.length || r.sectorIds.length) &&
          r.hazardId &&
          !riskIssues(form, r).length &&
          Boolean(form.value(`e1.${r.id}.description`, "").trim()) &&
          levelIsSet(form, `e1.${r.id}.today`) &&
          levelIsSet(form, `e1.${r.id}.in_2050`),
      )
    );
  if (step === "e2") {
    const selected = priorityList(form);
    return (
      selected.length >= 5 &&
      selected.every((r) => Boolean(form.value(`e2.${r.id}.why_it_matters`, "").trim()))
    );
  }
  return false;
}
