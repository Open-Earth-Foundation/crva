import { describe, expect, it } from "vitest";

import { restoreDrafts, userAnswer } from "@/lib/crva/assessment-api";
import {
  reassessRiskChanges,
  riskDependenciesChanged,
  type PreviousRiskAssessment,
} from "@/lib/crva/priorities-model";
import { needsConfirmation } from "@/lib/crva/progress";
import { assessmentState, type Inputs, type Risk, type Taxonomy } from "@/lib/crva/workflow";

const risk: Risk = {
  id: "illness",
  name: "Heat illness",
  hazardId: "extreme_heat",
  groupIds: ["older_people", "people_in_poverty"],
  sectorIds: [],
  basisCells: ["c11.extreme_heat.older_people.impact"],
  cascading: false,
  linkedRiskIds: [],
  expertNote: "Clinician evidence about heat.",
};

function existing(): Inputs {
  return {
    answers: {
      "e1.illness.description": {
        ...userAnswer("Heat causes hospital visits."),
        sourceLink: "Heat report · p. 12",
      },
      "e1.illness.why_today": {
        ...userAnswer("Heat caused admissions in 2023."),
        sourceLink: "Heat report · p. 12",
      },
      "e1.illness.why_2050": userAnswer("More heatwaves are expected."),
      "e2.illness.why_it_matters": userAnswer("Protect isolated older residents from heat."),
    },
    levels: {
      "e1.illness.today": { value: "high", reason: "Heat caused admissions in 2023.", confidence: "high" },
      "e1.illness.in_2050": { value: "high", reason: "More heatwaves are expected." },
    },
    terms: { mappings: [], confirmed: true },
    adaptiveFactors: [],
    keyRisks: [risk],
    priorityRiskIds: [risk.id],
  };
}

describe("risk reassignment", () => {
  it("archives prior judgements and clears active ratings, reasons and citations on a hazard change", () => {
    const before = existing(),
      changed = { ...risk, hazardId: "river_flood" };
    const next = reassessRiskChanges(before, [changed]);
    expect(next.levels["e1.illness.today"]).toMatchObject({ value: "", reason: null, confidence: null });
    expect(next.levels["e1.illness.in_2050"].value).toBe("");
    expect(next.answers["e1.illness.why_today"].value).toBe("");
    expect(next.answers["e2.illness.why_it_matters"].value).toBe("");
    expect(next.answers["e1.illness.description"]).toMatchObject({
      value: "Heat causes hospital visits.",
      confirmed: true,
    });
    expect(next.answers["e1.illness.description"].sourceLink).toBeUndefined();
    expect(next.keyRisks[0].expertNote).toBeNull();
    const history = next.answers["e1.illness.assessment_history"].value as PreviousRiskAssessment[];
    expect(history[0].risk).toEqual(risk);
    expect(history[0].levels.today?.value).toBe("high");
    expect(history[0].answers["e1.illness.why_today"].value).toBe("Heat caused admissions in 2023.");
    expect(history[0].answers["e1.illness.description"].sourceLink).toBe("Heat report · p. 12");
    expect(next.priorityRiskIds).toEqual(before.priorityRiskIds);
    expect(before.levels["e1.illness.today"].value).toBe("high");
  });

  it("keeps explicit rating clears after reload even if the API retains old level rows", () => {
    const before = existing();
    const next = reassessRiskChanges(before, [{ ...risk, groupIds: ["people_in_poverty"] }]);
    const restored = restoreDrafts({ ...next, levels: before.levels });
    expect(restored.levels["e1.illness.today"].value).toBe("");
    expect(restored.levels["e1.illness.in_2050"].value).toBe("");
    expect(restored.answers["e2.illness.why_it_matters"].value).toBe("");
    expect(restored.answers["e1.illness.assessment_history"].value).toHaveLength(1);
  });

  it("keeps retained user and edited descriptions valid for the step-save contract", () => {
    for (const previous of [
      userAnswer("Retained city description"),
      { ...userAnswer("Edited draft description"), origin: "aiDraft" as const, edited: true },
    ]) {
      const before = existing();
      before.answers["e1.illness.description"] = previous;
      const next = reassessRiskChanges(before, [{ ...risk, hazardId: "river_flood" }]);
      expect(next.answers["e1.illness.description"]).toMatchObject({
        value: previous.value,
        confirmed: true,
      });
      expect(
        Object.values(next.answers).every(
          (answer) => !(answer.origin === "user" || answer.edited) || answer.confirmed,
        ),
      ).toBe(true);
    }
  });

  it("preserves every judgement for name-only changes and reordered receptor sets", () => {
    const before = existing(),
      renamed = { ...risk, name: "Renamed heat risk", groupIds: [...risk.groupIds].reverse() };
    expect(riskDependenciesChanged(risk, renamed)).toBe(false);
    const next = reassessRiskChanges(before, [renamed]);
    expect(next.levels).toBe(before.levels);
    expect(next.answers).toBe(before.answers);
    expect(next.keyRisks[0].expertNote).toBe(risk.expertNote);
  });

  it("treats a different local group as a new subject even when mapped to the same common group", () => {
    const before = { ...risk, basisCells: ["c11.extreme_heat.custom_market_workers.impact"] };
    const after = { ...before, basisCells: ["c21.medium.extreme_heat.custom_delivery_workers.impact"] };
    expect(riskDependenciesChanged(before, after)).toBe(true);
  });

  it("retains successive previous assessments without duplicating them for later label edits", () => {
    const secondRisk = { ...risk, hazardId: "river_flood" };
    const second = reassessRiskChanges(existing(), [secondRisk]);
    const third = reassessRiskChanges(second, [{ ...secondRisk, groupIds: ["people_in_poverty"] }]);
    const renamed = reassessRiskChanges(third, [{ ...third.keyRisks[0], name: "A clearer name" }]);
    expect(renamed.answers["e1.illness.assessment_history"].value).toHaveLength(2);
  });
});

describe("live required confirmations", () => {
  it("excludes optional future descriptions and reasons hidden by N/A, preserving required confirmations", () => {
    const data = existing();
    const keys = [
      "c21.medium.extreme_heat.older_people.description",
      "c22.medium.extreme_heat.energy.description",
      "d1.warning.description",
      "e1.illness.why_today",
      "e1.illness.why_2050",
      "e1.illness.description",
      "c11.extreme_heat.older_people.description",
    ];
    data.answers = {
      ...Object.fromEntries(keys.map((key) => [key, { ...userAnswer("Example draft"), confirmed: false }])),
      "b12.riverton_city.hazards": userAnswer(["extreme_heat"]),
      "a25.riverton_city.vulnerable_groups": userAnswer(["older_people"]),
    };
    data.adaptiveFactors = [
      { id: "warning", name: "Warning service", categoryId: "service", effect: "helps", hazardIds: [] },
    ];
    data.levels["d1.warning.strength"] = { value: "N/A", naReason: "Does not apply here." };
    data.levels["e1.illness.today"] = { value: "N/A", naReason: "Future-only risk." };
    const form = assessmentState(
      data,
      { hazards: [], groupOptions: [], keySectors: [] } as unknown as Taxonomy,
      true,
    );
    expect(keys.filter((key) => needsConfirmation(form, key))).toEqual([
      "e1.illness.why_2050",
      "e1.illness.description",
      "c11.extreme_heat.older_people.description",
    ]);
  });
});
