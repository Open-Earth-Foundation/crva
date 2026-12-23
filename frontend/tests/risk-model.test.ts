import { expect, it } from "vitest";
import { climateDemo } from "@/lib/crva/climate-demo";
import { prioritiesDemo } from "@/lib/crva/priorities-demo";
import { climateHazards, climateReceptors, hazardIncreases, impactSummary, matrixIsSet } from "@domain/climate-model";
import { climateComplete } from "@domain/climate-progress";
import { movePriority, priorityList } from "@domain/priorities-model";
import { prioritiesComplete } from "@domain/priorities-progress";
import { answer, makeForm as climate } from "./fixtures/climate";
import { makeForm as priority, risks } from "./fixtures/priority";

it("compares selected hazards and resolves custom groups and sector IDs", () => {
  const form = climate();
  form.set("a25.riverton_city.vulnerable_groups", ["custom_fishers"]);
  form.set("a25.riverton_city.custom_groups", [{ id: "custom_fishers", label: "Fishers" }]);
  expect(climateReceptors(form, false)).toEqual([{ id: "custom_fishers", label: "Fishers" }]);
  expect(climateReceptors(form, true).map(r => r.id)).toEqual(["energy"]);
  expect(climateHazards(form, true)).toEqual(climateHazards(form));
  form.setLevel("b12.extreme_heat.likelihood", { value: "low" });
  form.setLevel("b22.medium.extreme_heat.likelihood", { value: "high" });
  expect(hazardIncreases(form, "extreme_heat")).toBe(true);
  expect(hazardIncreases(form, "river_flood")).toBe(false);
});

it.each([false, true])("requires N/A reasons and a summary, excluding N/A impacts (Clima %s)", clima => {
  const form = climate({ clima });
  const heat = "c11.extreme_heat.older_people.impact";
  form.setLevel(heat, { value: "N/A" });
  form.setLevel("c11.river_flood.older_people.impact", { value: "high", reason: "Homes flood." });
  expect(matrixIsSet(form, "c11")).toBe(false);
  form.levels[heat].naReason = "No residents exposed.";
  expect(climateComplete(form, "c11")).toBe(false);
  form.set("c11.riverton_city.summary", impactSummary(form, "c11"));
  expect(climateComplete(form, "c11")).toBe(true);
  expect(impactSummary(form, "c11")).toContain("Older people: River Flood");
  expect(impactSummary(form, "c11")).not.toContain("Extreme Heat");
});

it("fills missing impacts and the summary while respecting local decisions", () => {
  const form = climate({ clima: true });
  const key = "c11.extreme_heat.older_people";
  form.set(key + ".description", "City edit");
  form.setLevel(key + ".impact", { value: "low", reason: "Local judgement" });
  climateDemo(form);
  expect(form.value(key + ".description", "")).toBe("City edit");
  expect(form.levels[key + ".impact"].reason).toBe("Local judgement");
  expect(form.levels["c11.river_flood.older_people.impact"].value).toBe("medium");
  expect(climateComplete(form, "c11")).toBe(true);
});

it("ignores stale and duplicate priorities and preserves the first choice", () => {
  const form = priority({ priorityRiskIds: ["risk_5", "deleted", "risk_5"] });
  expect(priorityList(form).map(r => r.id)).toEqual(["risk_5"]);
  expect(movePriority(["risk_5"], "missing", 0)).toEqual(["risk_5"]);
  form.priorityRiskIds = ["risk_5"];
  prioritiesDemo(form);
  expect(form.priorityRiskIds).toEqual(["risk_5", "risk_1", "risk_2", "risk_3", "risk_4"]);
});

it.each([false, true])("requires four rated factors per effect and explained priorities (Clima %s)", clima => {
  const form = priority({ step: "d1", clima, keyRisks: clima ? risks : [] });
  const parks = "parks_and_green_corridors";
  form.adaptiveFactors = [{ id: parks, name: "My parks", effect: "helps", categoryId: "physical_environmental", hazardIds: [] }];
  form.set(`d1.${parks}.description`, "City edit");
  form.setLevel(`d1.${parks}.strength`, { value: "low", reason: "City rating" });
  form.answers["b12.riverton_city.hazards"] = answer(["extreme_heat", "river_flood", "pluvial_flood"]);
  form.answers["a25.riverton_city.vulnerable_groups"] = answer(["older_people", "people_in_poverty", "informal_workers"]);
  for (const step of ["d1", "e1", "e2"] as const) {
    form.step = step;
    prioritiesDemo(form);
    expect(prioritiesComplete(form, step)).toBe(true);
  }
  expect(form.value(`d1.${parks}.description`, "")).toBe("City edit");
  expect(form.levels[`d1.${parks}.strength`].reason).toBe("City rating");
  form.set(`e2.${form.priorityRiskIds[0]}.why_it_matters`, "");
  expect(prioritiesComplete(form, "e2")).toBe(false);
  const [first, ...rest] = form.adaptiveFactors;
  const key = `d1.${first.id}`;
  delete form.answers[key + ".description"];
  form.setLevel(key + ".strength", { value: "N/A", naReason: "Not applicable locally." });
  expect(prioritiesComplete(form, "d1")).toBe(true);
  delete form.levels[key + ".strength"];
  expect(prioritiesComplete(form, "d1")).toBe(false);
  form.adaptiveFactors = rest;
  expect(prioritiesComplete(form, "d1")).toBe(false);
});
