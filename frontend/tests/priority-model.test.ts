import { describe, expect, it, vi } from "vitest";
import { prioritiesDemo } from "@/lib/crva/priorities-demo";
import { movePriority, priorityList } from "@domain/priorities-model";
import { prioritiesComplete } from "@domain/priorities-progress";
import type { Factor } from "@domain/workflow";
import { answer, risks, makeForm } from "./fixtures/priority";

describe("priority rules and demo", () => {
  it("ignores stale priority ids and never counts duplicates", () => {
    const form = makeForm({ priorityRiskIds: ["risk_1", "deleted", "risk_1"] });
    expect(priorityList(form).map((r) => r.id)).toEqual(["risk_1"]);
    expect(movePriority(["risk_1", "risk_2"], "missing", 0)).toEqual(["risk_1", "risk_2"]);
  });

  it("requires four rated factors for each effect", () => {
    const form = makeForm({ step: "d1" });
    const factors: Factor[] = Array.from({ length: 8 }, (_, i) => ({
      id: `factor_${i}`, name: `Factor ${i}`, categoryId: "service", effect: i < 4 ? "helps" : "holds",
      hazardIds: [],
    }));
    form.adaptiveFactors = factors;
    factors.forEach((f) => {
      form.answers[`d1.${f.id}.description`] = answer("Local evidence");
      form.levels[`d1.${f.id}.strength`] = { value: "high" };
    });
    expect(prioritiesComplete(form, "d1")).toBe(true);
    form.adaptiveFactors = factors.slice(1);
    expect(prioritiesComplete(form, "d1")).toBe(false);
    form.adaptiveFactors = factors;
    delete form.levels["d1.factor_1.strength"];
    expect(prioritiesComplete(form, "d1")).toBe(false);
  });

  it("adds the missing fourth helping factor and supplies all ratings", () => {
    const form = makeForm({
      step: "d1",
      adaptiveFactors: [
        { id: "parks_and_green_corridors", name: "My parks", effect: "helps", categoryId: "physical_environmental", hazardIds: [] },
      ],
      answers: { "d1.parks_and_green_corridors.description": answer("City edit") },
      levels: { "d1.parks_and_green_corridors.strength": { value: "low", reason: "Local judgement" } },
    });
    prioritiesDemo(form);
    const factors = vi.mocked(form.setFactors).mock.calls[0][0];
    expect(factors.filter((f) => f.effect === "helps")).toHaveLength(4);
    expect(factors.filter((f) => f.effect === "holds")).toHaveLength(4);
    expect(factors.find((f) => f.id === "parks_and_green_corridors")?.name).toBe("My parks");
    expect(form.setLevel).not.toHaveBeenCalledWith("d1.parks_and_green_corridors.strength", expect.anything());
    expect(form.set).not.toHaveBeenCalledWith("d1.parks_and_green_corridors.description", expect.anything());
  });

  it("fills five priorities on request while preserving the city’s first choice", () => {
    const form = makeForm({ step: "e2", priorityRiskIds: ["risk_5"] });
    prioritiesDemo(form);
    expect(form.setPriorities).toHaveBeenCalledWith(["risk_5", "risk_1", "risk_2", "risk_3", "risk_4"]);
  });

  it("accepts a valid N/A factor without demanding its hidden description", () => {
    const form = makeForm({ step: "d1" });
    prioritiesDemo(form);
    const factor = form.adaptiveFactors[0];
    delete form.answers[`d1.${factor.id}.description`];
    form.levels[`d1.${factor.id}.strength`] = { value: "N/A", naReason: "This factor does not apply here." };
    expect(prioritiesComplete(form, "d1")).toBe(true);
  });

  it.each([false, true])(
    "completes the D/E sample journey with supplied or manual risks (Clima: %s)",
    (clima) => {
      const form = makeForm({ step: "d1", clima, keyRisks: clima ? risks : [] });
      form.answers["b12.riverton_city.hazards"] = answer(["extreme_heat", "river_flood", "pluvial_flood"]);
      form.answers["a25.riverton_city.vulnerable_groups"] = answer(["older_people", "people_in_poverty", "informal_workers"]);
      prioritiesDemo(form);
      expect(prioritiesComplete(form, "d1")).toBe(true);
      form.step = "e1";
      prioritiesDemo(form);
      expect(prioritiesComplete(form, "e1")).toBe(true);
      form.step = "e2";
      prioritiesDemo(form);
      expect(prioritiesComplete(form, "e2")).toBe(true);
      form.answers[`e2.${form.priorityRiskIds[0]}.why_it_matters`] = answer("");
      expect(prioritiesComplete(form, "e2")).toBe(false);
    },
  );
});
