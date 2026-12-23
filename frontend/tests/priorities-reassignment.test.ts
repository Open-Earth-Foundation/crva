import { expect, it } from "vitest";
import { userAnswer } from "@domain/answers";
import { newRecordId } from "@domain/context-model";
import { changeRisks, reassessRiskChanges, riskDependenciesChanged } from "@domain/priorities-model";
import { needsConfirmation } from "@domain/progress";
import { testForm, testRisk } from "./form";

const risk = testRisk("illness", {
  name: "Heat illness", groupIds: ["older", "poor"], basisCells: ["c11.heat.older.impact"], expertNote: "Clinician evidence",
});
const description = "e1.illness.description", today = "e1.illness.today", future = "e1.illness.in_2050";
const reason = "e2.illness.why_it_matters";
const before = testForm({
  keyRisks: [risk], priorityRiskIds: [risk.id], levels: { [today]: { value: "high" }, [future]: { value: "high" } },
  answers: {
    [description]: { ...userAnswer("Heat illness"), origin: "aiDraft", edited: true, sourceLink: "Heat report" },
    "e1.illness.why_today": userAnswer("Admissions"), [reason]: userAnswer("Protect older residents"),
  },
});

it("keeps the earlier assessment with the risk when it is about something else", () => {
  const flood = { ...risk, hazardId: "river_flood" };
  const changed = reassessRiskChanges(before, [flood]);
  expect(changed.levels).toEqual({});
  expect(changed.answers[description]).toMatchObject({ value: "Heat illness", confirmed: true, sourceLink: undefined });
  expect(changed.answers[reason].value).toBe("");
  expect(changed.answers["e1.illness.why_today"].value).toBe("");
  expect(changed.priorityRiskIds).toEqual([risk.id]);
  expect(changed.keyRisks[0].expertNote).toBeNull();
  const { name, hazardId, sectorIds, groupIds, basisCells, expertNote } = risk;
  expect(changed.keyRisks[0].previousAssessments).toEqual([{
    risk: { name, hazardId, sectorIds, groupIds, basisCells, expertNote },
    today: { value: "high" }, in2050: { value: "high" }, answers: before.answers,
  }]);
  const next = reassessRiskChanges(changed, [{ ...flood, groupIds: ["poor"] }]);
  expect(next.keyRisks[0].previousAssessments).toHaveLength(2);
});

it("does not give a new risk what the city wrote about a removed risk with the same name", () => {
  const removed = changeRisks(before, [], before);
  expect(removed.levels).toEqual({});
  expect(removed.priorityRiskIds).toEqual([]);
  expect(Object.keys(removed.answers)).toEqual(["e1.riverton_city.key_risks"]);
  const ids = [1, 2].map(() => newRecordId(risk.name));
  expect(new Set(ids).size).toBe(2);
  const added = changeRisks(before, [{ ...risk, id: ids[0] }], before);
  expect(Object.keys(added.answers).filter((key) => key.startsWith(`e1.${ids[0]}.`))).toEqual([]);
  expect(added.levels).toEqual({});
});

it("ignores label and ordering changes but distinguishes custom groups", () => {
  const renamed = reassessRiskChanges(before, [{ ...risk, name: "Renamed", groupIds: ["poor", "older"] }]);
  expect(renamed.answers).toEqual(before.answers);
  expect(renamed.levels).toEqual(before.levels);
  expect(renamed.keyRisks[0].previousAssessments).toEqual([]);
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
