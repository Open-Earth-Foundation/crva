import { fireEvent, render, screen, within } from "@testing-library/react";
import { useState } from "react";
import { describe, expect, it, vi } from "vitest";
import { ClimateSteps } from "@/components/climate";
import { climateDemo } from "@/lib/crva/climate-demo";
import { climateComplete } from "@/lib/crva/climate-progress";
import {
  climateHazards,
  climateReceptors,
  hazardIncreases,
  impactSummary,
  matrixIsSet,
} from "@/lib/crva/climate-model";
import {
  proposedAnswers,
  type Answer,
  type AssessmentForm,
  type Level,
  type Taxonomy,
} from "@/lib/crva/workflow";

const taxonomy = {
  hazards: [
    { id: "extreme_heat", label: "Extreme Heat" },
    { id: "river_flood", label: "River Flood" },
  ],
  groupOptions: [{ id: "older_people", label: "Older people" }],
  keySectors: [
    {
      id: "critical_infrastructure",
      label: "Critical Infrastructure & Services",
      subSectors: [{ id: "energy", label: "Energy Infrastructure & Systems" }],
    },
  ],
  levels: [
    { id: "dont_know", label: "Don’t know", description: "More evidence is needed." },
    { id: "low", label: "Low", description: "Small effects." },
    { id: "high", label: "High", description: "Serious harm." },
  ],
  scenarios: [
    { id: "low", label: "Low · SSP1-2.6" },
    { id: "medium", label: "Medium · SSP2-4.5" },
    { id: "high", label: "High · SSP5-8.5" },
  ],
  timescales: [
    { id: "dont_know", label: "Don’t know" },
    { id: "2030s", label: "2030s" },
    { id: "2040s", label: "2040s" },
  ],
} as Taxonomy;
const answer = (value: unknown): Answer => ({ value, origin: "city", confirmed: true, edited: true });
const inputs: Record<string, Answer> = {
  "b12.riverton_city.hazards": answer(["extreme_heat", "river_flood"]),
  "a25.riverton_city.vulnerable_groups": answer(["older_people"]),
  "a24.riverton_city.key_sectors": answer([{ keySector: "critical_infrastructure", subSectors: ["energy"] }]),
};

function makeForm(overrides: Partial<AssessmentForm> = {}): AssessmentForm {
  const form = {
    step: "c11",
    cityId: "city-1",
    clima: false,
    taxonomy,
    suggestions: [],
    documents: [],
    answers: { ...inputs },
    levels: {},
    set: vi.fn(),
    setLevel: vi.fn(),
    confirm: vi.fn(),
    setSource: vi.fn(),
    go: vi.fn(),
    ...overrides,
  } as unknown as AssessmentForm;
  form.value = <T,>(key: string, fallback: T): T =>
    (form.answers[key]?.value ??
      (form.clima ? proposedAnswers(form.suggestions)[key]?.value : undefined) ??
      fallback) as T;
  return form;
}

function renderStep(initial: AssessmentForm) {
  let latest = initial;
  function Harness() {
    const [answers, setAnswers] = useState(initial.answers);
    const [levels, setLevels] = useState(initial.levels);
    latest = makeForm({
      ...initial,
      answers,
      levels,
      set: (key, value) => setAnswers((prev) => ({ ...prev, [key]: answer(value) })),
      setLevel: (key, value) => setLevels((prev) => ({ ...prev, [key]: value })),
    });
    return <ClimateSteps form={latest} />;
  }
  render(<Harness />);
  return () => latest;
}

describe("climate decisions", () => {
  it("opens the exact linked impact cell, brings it into view and focuses it", () => {
    const previous = HTMLElement.prototype.scrollIntoView;
    const scrolling = vi.fn();
    HTMLElement.prototype.scrollIntoView = scrolling;
    try {
      const latest = renderStep(
        makeForm({
          impactKey: "c11.river_flood.older_people.impact",
          levels: { "c11.river_flood.older_people.impact": { value: "low" } },
        }),
      );
      const linked = screen.getByRole("button", { name: "River Flood × Older people" });
      expect(linked).toHaveAttribute("aria-pressed", "true");
      expect(linked).toHaveFocus();
      expect(scrolling.mock.instances).toContain(linked);
      expect(
        screen.getByRole("region", { name: "Edit impact: River Flood × Older people" }),
      ).toBeInTheDocument();
      expect(
        within(screen.getByRole("radiogroup", { name: "How big is the impact?" })).getByLabelText("Low"),
      ).toBeChecked();
      fireEvent.click(
        within(screen.getByRole("radiogroup", { name: "How big is the impact?" })).getByLabelText("High"),
      );
      expect(latest().levels["c11.river_flood.older_people.impact"].value).toBe("high");
      expect(latest().levels["c11.extreme_heat.older_people.impact"]).toBeUndefined();
    } finally {
      HTMLElement.prototype.scrollIntoView = previous;
    }
  });

  it("honours the linked future scenario without altering medium-scenario decisions", () => {
    const latest = renderStep(
      makeForm({
        step: "c22",
        impactKey: "c22.high.river_flood.energy.impact",
        levels: {
          "c22.medium.river_flood.energy.impact": { value: "high" },
          "c22.high.river_flood.energy.impact": { value: "low" },
        },
      }),
    );
    expect(screen.getByRole("radio", { name: "High · recommended" })).toHaveAttribute("aria-checked", "true");
    expect(
      screen.getByRole("button", { name: "River Flood × Energy Infrastructure & Systems · 2050" }),
    ).toHaveFocus();
    expect(
      within(
        screen.getByRole("radiogroup", {
          name: "How big is the impact for Energy Infrastructure & Systems?",
        }),
      ).getByLabelText("Low"),
    ).toBeChecked();
    fireEvent.click(
      within(
        screen.getByRole("radiogroup", {
          name: "How big is the impact for Energy Infrastructure & Systems?",
        }),
      ).getByLabelText("High"),
    );
    expect(latest().levels["c22.high.river_flood.energy.impact"].value).toBe("high");
    expect(latest().levels["c22.medium.river_flood.energy.impact"].value).toBe("high");
  });

  it("explains removed impact links and focuses the notice without changing answers", () => {
    const form = makeForm({ impactKey: "c11.river_flood.removed_group.impact" });
    renderStep(form);
    expect(screen.getByRole("status")).toHaveTextContent("The linked impact is no longer available");
    expect(screen.getByRole("status")).toHaveFocus();
    expect(
      screen.getByRole("region", { name: "Edit impact: River Flood × Older people" }),
    ).toBeInTheDocument();
    expect(form.set).not.toHaveBeenCalled();
    expect(form.setLevel).not.toHaveBeenCalled();
  });

  it("moves focus to the selected cell’s editor, including when reselecting it", () => {
    renderStep(makeForm());
    const linked = screen.getByRole("button", { name: "River Flood × Older people" });
    fireEvent.click(linked);
    const editor = screen.getByRole("region", { name: "Edit impact: River Flood × Older people" });
    expect(editor).toHaveFocus();
    linked.focus();
    fireEvent.click(linked);
    expect(editor).toHaveFocus();
  });

  it("keeps AI evidence separate from levels and waits for every matrix decision", () => {
    const form = makeForm({
      clima: true,
      suggestions: [
        {
          key: "c11.extreme_heat.older_people.impact",
          kind: "evidence",
          value: "More hospital visits",
          citation: null,
          noEvidence: false,
        },
      ],
    });
    const latest = renderStep(form);
    expect(screen.getByRole("button", { name: "Draft summary" })).toBeDisabled();
    expect(Object.keys(latest().levels)).toHaveLength(0);
    fireEvent.click(
      within(screen.getByRole("radiogroup", { name: "How big is the impact?" })).getByLabelText("High"),
    );
    expect(screen.getByRole("button", { name: "Draft summary" })).toBeDisabled();
    fireEvent.click(screen.getByRole("button", { name: "River Flood × Older people" }));
    fireEvent.click(
      within(screen.getByRole("radiogroup", { name: "How big is the impact?" })).getByLabelText("Low"),
    );
    fireEvent.click(screen.getByRole("button", { name: "Draft summary" }));
    expect(screen.getByRole("textbox", { name: "Most affected groups" })).toHaveValue(
      "Based on the levels you set, the most affected are: Older people: Extreme Heat.",
    );
    expect(latest().levels["c11.river_flood.older_people.impact"].value).toBe("low");
  });

  it("adds and removes taxonomy hazards without losing the remaining hazard answer", () => {
    const latest = renderStep(
      makeForm({
        step: "b12",
        answers: {
          ...inputs,
          "b12.riverton_city.hazards": answer(["extreme_heat"]),
          "b12.extreme_heat.description": answer("City heat description"),
        },
      }),
    );
    fireEvent.click(screen.getByRole("button", { name: /Add another hazard/ }));
    fireEvent.click(screen.getByRole("button", { name: /River Flood/ }));
    expect(climateHazards(latest()).map((h) => h.id)).toEqual(["extreme_heat", "river_flood"]);
    fireEvent.change(screen.getByRole("textbox", { name: "Description of River Flood" }), {
      target: { value: "Floods by the river" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Remove River Flood" }));
    expect(screen.getByRole("textbox", { name: "Description of Extreme Heat" })).toHaveValue(
      "City heat description",
    );
    expect(latest().value("b12.river_flood.description", "")).toBe("Floods by the river");
  });

  it("stores future impact decisions separately for medium and high scenarios", () => {
    const latest = renderStep(makeForm({ step: "c21" }));
    fireEvent.click(
      within(screen.getByRole("radiogroup", { name: "How big is the impact?" })).getByLabelText("High"),
    );
    fireEvent.click(screen.getByRole("radio", { name: "High · recommended" }));
    expect(
      within(screen.getByRole("radiogroup", { name: "How big is the impact?" })).getByLabelText("High"),
    ).not.toBeChecked();
    fireEvent.click(
      within(screen.getByRole("radiogroup", { name: "How big is the impact?" })).getByLabelText("Low"),
    );
    expect(latest().levels["c21.medium.extreme_heat.older_people.impact"].value).toBe("high");
    expect(latest().levels["c21.high.extreme_heat.older_people.impact"].value).toBe("low");
  });

  it("retains structured climate indicator metadata when the value changes", () => {
    const latest = renderStep(
      makeForm({
        step: "b11",
        answers: { "b11.riverton_city.temperature_highest": answer({ value: 43, unit: "°C", year: 2023 }) },
      }),
    );
    fireEvent.change(screen.getByRole("textbox", { name: "Highest recorded" }), { target: { value: "44" } });
    expect(latest().value("b11.riverton_city.temperature_highest", {})).toEqual({
      value: 44,
      unit: "°C",
      year: 2023,
    });
    fireEvent.change(screen.getByRole("textbox", { name: "Highest recorded: year" }), {
      target: { value: "2024" },
    });
    expect(latest().value("b11.riverton_city.temperature_highest", {})).toEqual({
      value: 44,
      unit: "°C",
      year: "2024",
    });
  });

  it("uses the same district map with independent hazards, scenarios and existing manual notes", async () => {
    const latest = renderStep(makeForm({ step: "c23" }));
    fireEvent.change(screen.getByRole("textbox", { name: "Area 1" }), { target: { value: "Riverside" } });
    fireEvent.change(screen.getByLabelText("Why area 1 is affected"), {
      target: { value: "Low-lying streets" },
    });
    const file = {
      name: "districts.geojson",
      size: 190,
      text: async () =>
        JSON.stringify({
          type: "FeatureCollection",
          features: [
            {
              type: "Feature",
              properties: { name: "Riverside" },
              geometry: {
                type: "Polygon",
                coordinates: [
                  [
                    [0, 0],
                    [1, 0],
                    [1, 1],
                    [0, 0],
                  ],
                ],
              },
            },
          ],
        }),
    };
    const input = screen.getByLabelText("District boundary file");
    fireEvent.change(input, { target: { files: [file] } });
    const district = await screen.findByRole("checkbox", { name: "Riverside" });
    fireEvent.click(district);
    const hazard = screen.getByRole("combobox", { name: "Hazard" });
    fireEvent.change(hazard, { target: { value: "river_flood" } });
    expect(district).not.toBeChecked();
    fireEvent.click(district);
    expect(latest().value("c23.medium.affected_areas", [])).toEqual([
      { name: "Riverside", hazards: ["extreme_heat", "river_flood"], reason: "Low-lying streets" },
    ]);
    fireEvent.click(district);
    fireEvent.click(screen.getByRole("radio", { name: "High · recommended" }));
    expect(district).not.toBeChecked();
    fireEvent.click(district);
    expect(latest().value("c23.high.affected_areas", [])).toEqual([
      { name: "Riverside", hazards: ["river_flood"], reason: "" },
    ]);
    expect(latest().value("c23.medium.affected_areas", [])).toEqual([
      { name: "Riverside", hazards: ["extreme_heat"], reason: "Low-lying streets" },
    ]);
    fireEvent.change(input, { target: { files: [{ ...file, text: async () => "broken" }] } });
    expect(await screen.findByRole("alert")).toHaveTextContent("not valid GeoJSON");
    expect(district).toBeChecked();
  });

  it("keeps manual entry available when there are no boundaries or hazards", async () => {
    const latest = renderStep(makeForm({ step: "c13", answers: {} }));
    fireEvent.change(screen.getByLabelText("District boundary file"), {
      target: { files: [{ size: 2000001 }] },
    });
    expect(await screen.findByRole("alert")).toHaveTextContent("2 MB");
    fireEvent.change(screen.getByLabelText("Area 1"), { target: { value: "Dockside" } });
    expect(latest().value("c13.riverton_city.affected_areas", [])).toMatchObject([{ name: "Dockside" }]);
  });
  it("preserves affected-area edits independently by scenario", () => {
    const latest = renderStep(makeForm({ step: "c23" }));
    fireEvent.change(screen.getByRole("textbox", { name: "Area 1" }), { target: { value: "Lowmoor" } });
    fireEvent.click(screen.getByRole("radio", { name: "High · recommended" }));
    expect(screen.getByRole("textbox", { name: "Area 1" })).toHaveValue("");
    fireEvent.click(screen.getByRole("radio", { name: "Medium · required" }));
    expect(screen.getByRole("textbox", { name: "Area 1" })).toHaveValue("Lowmoor");
    expect(latest().value<{ name: string }[]>("c23.medium.affected_areas", [])[0].name).toBe("Lowmoor");
  });
});

describe("climate progress and demo", () => {
  it("follows selected sectors and custom groups", () => {
    const form = makeForm({
      answers: {
        ...inputs,
        "a25.riverton_city.vulnerable_groups": answer(["custom_fishers"]),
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
      levels: {
        "b12.extreme_heat.likelihood": { value: "low" },
        "b22.medium.extreme_heat.likelihood": { value: "high" },
      },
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
    expect(form.setLevel).toHaveBeenCalledWith(
      "c11.river_flood.older_people.impact",
      expect.objectContaining({ value: "medium" }),
    );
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
    form.set = (key, value) => {
      form.answers[key] = answer(value);
    };
    form.setLevel = (key, value) => {
      form.levels[key] = value;
    };
    climateDemo(form);
    expect(climateComplete(form, "c11")).toBe(true);
    expect(form.value("c11.riverton_city.summary", "")).toContain("Older people: Extreme Heat");
  });
});
