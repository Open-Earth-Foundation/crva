import { describe, expect, it } from "vitest";
import { climateDemo } from "@/lib/crva/climate-demo";
import { climateComplete } from "@domain/climate-progress";
import { climateHazards, climateReceptors, hazardIncreases, impactSummary, matrixIsSet } from "@domain/climate-model";
import { type Level } from "@domain/workflow";
import { answer, inputs, makeForm } from "./fixtures/climate";

describe("climate progress and demo", () => {
  it("follows selected sectors and custom groups", () => {
    const form = makeForm({
      answers: {
        ...inputs, "a25.riverton_city.vulnerable_groups": answer(["custom_fishers"]),
        "a25.riverton_city.custom_groups": answer([{ id: "custom_fishers", label: "Fishers" }]),
      },
    });
    expect(climateReceptors(form, false)).toEqual([{ id: "custom_fishers", label: "Fishers" }]);
    expect(climateReceptors(form, true).map((r) => r.id)).toEqual(["energy"]);
    expect(climateHazards(form, true)).toEqual(climateHazards(form));
  });

  it("requires a reason before counting N/A and never summarises it as high impact", () => {
    const levels: Record<string, Level> = {
      "c11.extreme_heat.older_people.impact": { value: "N/A" },
      "c11.river_flood.older_people.impact": { value: "high" },
    };
    const form = makeForm({ clima: true, levels });
    expect(matrixIsSet(form, "c11")).toBe(false);
    levels["c11.extreme_heat.older_people.impact"].naReason = "There are no exposed residents.";
    form.answers["c11.riverton_city.summary"] = answer("River Flood has the largest impact.");
    expect(climateComplete(form, "c11")).toBe(true);
    expect(impactSummary(form, "c11")).toContain("Older people: River Flood");
    expect(impactSummary(form, "c11")).not.toContain("Extreme Heat");
  });

  it("marks an increase only when a comparable hazard decision actually rises", () => {
    const form = makeForm({
      levels: { "b12.extreme_heat.likelihood": { value: "low" }, "b22.medium.extreme_heat.likelihood": { value: "high" } },
    });
    expect(hazardIncreases(form, "extreme_heat")).toBe(true);
    expect(hazardIncreases(form, "river_flood")).toBe(false);
  });

  it("demo fill preserves existing edits and level reasons", () => {
    const form = makeForm({
      answers: { ...inputs, "c11.extreme_heat.older_people.description": answer("Our own description") },
      levels: { "c11.extreme_heat.older_people.impact": { value: "low", reason: "Local judgement" } },
    });
    climateDemo(form);
    expect(form.set).not.toHaveBeenCalledWith("c11.extreme_heat.older_people.description", expect.anything());
    expect(form.setLevel).not.toHaveBeenCalledWith("c11.extreme_heat.older_people.impact", expect.anything());
    expect(form.setLevel).toHaveBeenCalledWith("c11.river_flood.older_people.impact", expect.objectContaining({ value: "medium" }));
  });

  it("accepts a manual N/A explanation without another description, and requires the summary", () => {
    const form = makeForm({
      levels: {
        "c11.extreme_heat.older_people.impact": { value: "N/A", naReason: "No residents are exposed." },
        "c11.river_flood.older_people.impact": { value: "high", reason: "Homes are flooded." },
      },
    });
    expect(climateComplete(form, "c11")).toBe(false);
    form.answers["c11.riverton_city.summary"] = answer("Flooding is the main impact.");
    expect(climateComplete(form, "c11")).toBe(true);
  });

  it("explicit demo completes the required Clima matrix summary from the same decisions", () => {
    const form = makeForm({ clima: true });
    climateDemo(form);
    expect(climateComplete(form, "c11")).toBe(true);
    expect(form.value("c11.riverton_city.summary", "")).toContain("Older people: Extreme Heat");
  });
});
