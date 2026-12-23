import type { AssessmentForm, Level } from "@domain/workflow";

// Demo fills can run before React applies the changes. Keep the filled rating for the matrix summary.
export function demoFields(form: AssessmentForm) {
  function set(key: string, value: unknown) {
    if (!Object.hasOwn(form.answers, key)) form.set(key, value);
  }
  function level(key: string, value: string, reason: string): Level {
    const current = form.levels[key];
    if (current?.value) return current;
    const next = { ...current, value, reason: current?.reason || reason, confidence: current?.confidence ?? "high" };
    form.setLevel(key, next);
    return next;
  }
  return { set, level };
}
