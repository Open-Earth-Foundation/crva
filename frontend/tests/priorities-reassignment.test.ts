import { expect, it } from "vitest";
import { restoreDrafts, userAnswer } from "@domain/answers";
import { reassessRiskChanges, riskDependenciesChanged } from "@domain/priorities-model";
import { needsConfirmation } from "@domain/progress";
import { testForm } from "./form";

const risk = {
  id: "illness", name: "Heat illness", hazardId: "heat", groupIds: ["older", "poor"], sectorIds: [],
  basisCells: ["c11.heat.older.impact"], cascading: false, linkedRiskIds: [], expertNote: "Clinician evidence",
};
const description = "e1.illness.description", today = "e1.illness.today", future = "e1.illness.in_2050";
const history = "e1.illness.assessment_history", reason = "e2.illness.why_it_matters";
const before = testForm({
  keyRisks: [risk], priorityRiskIds: [risk.id], levels: { [today]: { value: "high" }, [future]: { value: "high" } },
  answers: {
    [description]: { ...userAnswer("Heat illness"), origin: "aiDraft", edited: true, sourceLink: "Heat report" },
    "e1.illness.why_today": userAnswer("Admissions"), [reason]: userAnswer("Protect older residents"),
  },
});

it("archives evidence on reassignment and keeps the cleared judgements after reload", () => {
  const flood = { ...risk, hazardId: "river_flood" };
  const changed = reassessRiskChanges(before, [flood]);
  const restored = restoreDrafts({ ...changed, levels: before.levels });
  for (const key of [today, future]) expect(restored.levels[key]).toMatchObject({ value: "", reason: null, confidence: null });
  expect(restored.answers[description]).toMatchObject({ value: "Heat illness", confirmed: true, sourceLink: undefined });
  expect(restored.answers[reason].value).toBe("");
  expect(restored.answers["e1.illness.why_today"].value).toBe("");
  expect(restored.keyRisks[0].expertNote).toBeNull();
  expect(restored.priorityRiskIds).toEqual([risk.id]);
  expect(restored.answers[history].value).toEqual([{ risk, levels: { today: { value: "high" }, in2050: { value: "high" } }, answers: before.answers }]);
  const next = reassessRiskChanges(restored, [{ ...flood, groupIds: ["poor"] }]);
  expect(next.answers[history].value).toHaveLength(2);
});

it("ignores label and ordering changes but distinguishes custom groups", () => {
  const renamed = reassessRiskChanges(before, [{ ...risk, name: "Renamed", groupIds: ["poor", "older"] }]);
  expect(renamed.answers).toBe(before.answers);
  expect(renamed.levels).toBe(before.levels);
  const local = (id: string) => ({ ...risk, basisCells: [`c11.heat.custom_${id}.impact`] });
  expect(riskDependenciesChanged(local("markets"), local("delivery"))).toBe(true);
});

it("only asks for confirmation of active required answers, excluding N/A reasons and removed rows", () => {
  const required = [description, "e1.illness.why_2050", "b12.heat.description", "c11.heat.older.description"];
  const keys = [...required, "e1.illness.why_today", "d1.warning.description", "b12.removed.description",
    "c11.heat.removed.description", "c21.medium.heat.older.description", "c22.medium.heat.energy.description",
    "a22.riverton_city.population_2050", "e2.unselected.why_it_matters", "a21.riverton_city.location", "b12.heat.seasons"];
  const form = testForm({
    clima: true, keyRisks: [risk], levels: { [today]: { value: "N/A" }, "d1.warning.strength": { value: "N/A" } },
    adaptiveFactors: [{ id: "warning", name: "Warning", categoryId: "service", effect: "helps", hazardIds: [] }],
    answers: {
      "b12.riverton_city.hazards": userAnswer(["heat"]), "a25.riverton_city.vulnerable_groups": userAnswer(["older"]),
      ...Object.fromEntries(keys.map(key => [key, { ...userAnswer("Draft"), confirmed: false }])),
    },
  });
  expect(keys.filter(key => needsConfirmation(form, key))).toEqual(required);
});
