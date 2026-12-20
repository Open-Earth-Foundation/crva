import { afterEach, describe, expect, it, vi } from "vitest";
import { createDemoSourceFile, demoSourceDetails } from "@/lib/crva/sources-demo";
import { details } from "./fixtures/source";
import { contextDemo } from "@/lib/crva/context-demo";
import { contextComplete } from "@domain/context-progress";
import { customGroupId, populationFigureIssue } from "@domain/context-model";
import { makeForm } from "./fixtures/context";

afterEach(() => vi.restoreAllMocks());

describe("context demo and completion", () => {
  it("uses the sample PDF metadata without overwriting city edits", () => {
    const file = createDemoSourceFile("public_transport_2021.pdf");
    expect(file.type).toBe("application/pdf");
    expect(file.size).toBeGreaterThan(300);
    const { taxonomy } = makeForm("a1");
    expect(demoSourceDetails(file.name, { covers: [] }, taxonomy)).toMatchObject({ licence: "internal", covers: [6, 9] });
    expect(demoSourceDetails(file.name, details, taxonomy)).toEqual(details);
  });

  it("fills the current manual step locally while preserving existing edits", () => {
    const fetch = vi.spyOn(globalThis, "fetch");
    const form = makeForm("a22");
    form.set("a22.riverton_city.gender", { women: 51, men: 49, year: 2025 });
    contextDemo(form);
    expect(form.value("a22.riverton_city.gender", {})).toEqual({ women: 51, men: 49, year: 2025 });
    expect(contextComplete(form, "a22")).toBe(true);
    expect(fetch).not.toHaveBeenCalled();
    expect(Object.keys(form.answers).every((key) => key.startsWith("a22."))).toBe(true);
  });

  it("validates population percentages, all age bands, life expectancy and observation years", () => {
    const form = makeForm("a22");
    contextDemo(form);
    expect(contextComplete(form, "a22")).toBe(true);
    expect(populationFigureIssue("<1", "percent")).toBeUndefined();
    for (const [field, value] of [
      ["women", "banana"], ["men", -1], ["women", 120], ["year", new Date().getFullYear() + 1], ["year", 2022.5],
    ]) {
      const current = form.value<Record<string, unknown>>("a22.riverton_city.gender", {});
      form.set("a22.riverton_city.gender", { ...current, [field]: value });
      expect(contextComplete(form, "a22")).toBe(false);
      form.set("a22.riverton_city.gender", current);
    }
    const age = form.value<{ bands: { band: string; percent: number }[]; year: number }>(
      "a22.riverton_city.age_profile",
      { bands: [], year: 2022 },
    );
    form.set("a22.riverton_city.age_profile", { ...age, bands: age.bands.slice(1) });
    expect(contextComplete(form, "a22")).toBe(false);
    const bands = age.bands.map((band, i) => i ? band : { ...band, percent: "" });
    form.set("a22.riverton_city.age_profile", { ...age, bands });
    expect(contextComplete(form, "a22")).toBe(false);
    form.set("a22.riverton_city.age_profile", age);
    form.set("a22.riverton_city.life_expectancy", { women: -1, men: 75, year: 2022 });
    expect(contextComplete(form, "a22")).toBe(false);
  });

  it("gives custom groups stable, collision-safe identifiers", () => {
    expect(customGroupId("Café workers", [])).toBe("custom_cafe_workers");
    expect(customGroupId("Café workers", ["custom_cafe_workers"])).toBe("custom_cafe_workers_2");
  });
});
