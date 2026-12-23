import { renderForm, typeKeys } from "./form";
import { fireEvent, screen, within } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { ClimateSteps } from "@/components/climate";
import { climateHazards } from "@domain/climate-model";
import { type AssessmentForm } from "@domain/workflow";
import { answer, inputs, makeForm } from "./fixtures/climate";

const renderStep = (form: AssessmentForm) => renderForm(ClimateSteps, form);

describe("climate decisions", () => {
  it("opens the exact linked impact cell, brings it into view and focuses it", () => {
    const previous = HTMLElement.prototype.scrollIntoView;
    const scrolling = vi.fn();
    HTMLElement.prototype.scrollIntoView = scrolling;
    try {
      const latest = renderStep(
        makeForm({ impactKey: "c11.river_flood.older_people.impact", levels: { "c11.river_flood.older_people.impact": { value: "low" } } }),
      );
      const linked = screen.getByRole("button", { name: "River Flood × Older people" });
      expect(linked).toHaveAttribute("aria-pressed", "true");
      expect(linked).toHaveFocus();
      expect(scrolling.mock.instances).toContain(linked);
      expect(screen.getByRole("region", { name: "Edit impact: River Flood × Older people" })).toBeInTheDocument();
      expect(within(screen.getByRole("radiogroup", { name: "How big is the impact?" })).getByRole("radio", { name: "Low" })).toBeChecked();
      fireEvent.click(within(screen.getByRole("radiogroup", { name: "How big is the impact?" })).getByRole("radio", { name: "High" }));
      expect(latest().levels["c11.river_flood.older_people.impact"].value).toBe("high");
      expect(latest().levels["c11.extreme_heat.older_people.impact"]).toBeUndefined();
    } finally {
      HTMLElement.prototype.scrollIntoView = previous;
    }
  });

  it("honours the linked future scenario without altering medium-scenario decisions", () => {
    const latest = renderStep(
      makeForm({
        step: "c22", impactKey: "c22.high.river_flood.energy.impact",
        levels: { "c22.medium.river_flood.energy.impact": { value: "dont_know" }, "c22.high.river_flood.energy.impact": { value: "low" } },
      }),
    );
    expect(screen.getByRole("radio", { name: "High · recommended" })).toHaveAttribute("aria-checked", "true");
    expect(screen.getByRole("button", { name: "River Flood × Energy Infrastructure & Systems · 2050" })).toHaveFocus();
    expect(
      within(screen.getByRole("radiogroup", { name: "How big is the impact for Energy Infrastructure & Systems?" })).getByRole("radio", { name: "Low" }),
    ).toBeChecked();
    fireEvent.click(
      within(screen.getByRole("radiogroup", { name: "How big is the impact for Energy Infrastructure & Systems?" })).getByRole("radio", { name: "High" }),
    );
    expect(latest().levels["c22.high.river_flood.energy.impact"].value).toBe("high");
    expect(latest().levels["c22.medium.river_flood.energy.impact"].value).toBe("dont_know");
  });

  it("explains removed impact links and focuses the notice without changing answers", () => {
    const form = makeForm({ impactKey: "c11.river_flood.removed_group.impact" });
    const latest = renderStep(form);
    expect(screen.getByRole("status")).toHaveTextContent("The linked impact is no longer available");
    expect(screen.getByRole("status")).toHaveFocus();
    expect(screen.getByRole("region", { name: "Edit impact: River Flood × Older people" })).toBeInTheDocument();
    expect(latest().answers).toEqual(inputs);
    expect(latest().levels).toEqual({});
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
          key: "c11.extreme_heat.older_people.impact", kind: "evidence", value: "More hospital visits",
          citation: null, noEvidence: false,
        },
      ],
    });
    const latest = renderStep(form);
    expect(screen.getByRole("button", { name: "Draft summary" })).toBeDisabled();
    expect(Object.keys(latest().levels)).toHaveLength(0);
    fireEvent.click(within(screen.getByRole("radiogroup", { name: "How big is the impact?" })).getByRole("radio", { name: "High" }));
    expect(screen.getByRole("button", { name: "Draft summary" })).toBeDisabled();
    fireEvent.click(screen.getByRole("button", { name: "River Flood × Older people" }));
    fireEvent.click(within(screen.getByRole("radiogroup", { name: "How big is the impact?" })).getByRole("radio", { name: "Low" }));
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
          ...inputs, "b12.riverton_city.hazards": answer(["extreme_heat"]),
          "b12.extreme_heat.description": answer("City heat description"),
        },
      }),
    );
    fireEvent.click(screen.getByRole("button", { name: /Add another hazard/ }));
    fireEvent.click(screen.getByRole("button", { name: /River Flood/ }));
    expect(climateHazards(latest()).map((h) => h.id)).toEqual(["extreme_heat", "river_flood"]);
    fireEvent.change(screen.getByRole("textbox", { name: "Description of River Flood" }), { target: { value: "Floods by the river" } });
    fireEvent.click(screen.getByRole("button", { name: "Remove River Flood" }));
    expect(screen.getByRole("textbox", { name: "Description of Extreme Heat" })).toHaveValue("City heat description");
    expect(latest().value("b12.river_flood.description", "")).toBe("Floods by the river");
  });

  it("stores future impact decisions separately for medium and high scenarios", () => {
    const latest = renderStep(makeForm({ step: "c21" }));
    fireEvent.click(within(screen.getByRole("radiogroup", { name: "How big is the impact?" })).getByRole("radio", { name: "High" }));
    fireEvent.click(screen.getByRole("radio", { name: "High · recommended" }));
    expect(within(screen.getByRole("radiogroup", { name: "How big is the impact?" })).getByRole("radio", { name: "High" })).not.toBeChecked();
    fireEvent.click(within(screen.getByRole("radiogroup", { name: "How big is the impact?" })).getByRole("radio", { name: "Low" }));
    expect(latest().levels["c21.medium.extreme_heat.older_people.impact"].value).toBe("high");
    expect(latest().levels["c21.high.extreme_heat.older_people.impact"].value).toBe("low");
  });

  it("shows a level again as open once the city clears it", () => {
    const cleared = "c11.extreme_heat.older_people.impact";
    renderStep(makeForm({ clima: true, levels: { [cleared]: { value: "" }, "c11.river_flood.older_people.impact": { value: "low" } } }));
    const cell = (hazard: string) => screen.getByRole("button", { name: `${hazard} × Older people` });
    expect(cell("Extreme Heat")).toHaveTextContent("Pick scales");
    expect(cell("River Flood")).toHaveTextContent("Low");
    expect(screen.getByRole("button", { name: "Draft summary" })).toBeDisabled();
  });

  it("retains structured climate indicator metadata when the value changes", () => {
    const latest = renderStep(
      makeForm({ step: "b11", answers: { "b11.riverton_city.temperature_highest": answer({ value: 43, unit: "°C", year: 2023 }) } }),
    );
    fireEvent.change(screen.getByRole("textbox", { name: "Highest recorded" }), { target: { value: "44" } });
    expect(latest().value("b11.riverton_city.temperature_highest", {})).toEqual({ value: 44, unit: "°C", year: 2023 });
    fireEvent.change(screen.getByRole("textbox", { name: "Highest recorded: Year" }), { target: { value: "2024" } });
    expect(latest().value("b11.riverton_city.temperature_highest", {})).toEqual({ value: 44, unit: "°C", year: "2024" });
  });

  it.each([["18.4", 18.4], ["-0.5", -0.5], ["1.05", 1.05], ["2.0", 2]])(
    "saves a climate figure typed as %s one key at a time", (text, value) => {
      const latest = renderStep(makeForm({ step: "b11" }));
      typeKeys("Highest recorded", text);
      expect(screen.getByRole("textbox", { name: "Highest recorded" })).toHaveValue(text);
      expect(latest().value("b11.riverton_city.temperature_highest", {})).toEqual({ value, unit: "°C" });
    });

  it("uses the same district map with independent hazards, scenarios and existing manual notes", async () => {
    const latest = renderStep(makeForm({ step: "c23" }));
    fireEvent.change(screen.getByRole("textbox", { name: "Area 1" }), { target: { value: "Riverside" } });
    fireEvent.change(screen.getByRole("textbox", { name: "Why area 1 is affected" }), { target: { value: "Low-lying streets" } });
    const file = {
      name: "districts.geojson", size: 190,
      text: async () =>
        JSON.stringify({
          type: "FeatureCollection",
          features: [
            {
              type: "Feature", properties: { name: "Riverside" },
              geometry: { type: "Polygon", coordinates: [[[0, 0], [1, 0], [1, 1], [0, 0]]] },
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
    expect(latest().value("c23.high.affected_areas", [])).toEqual([{ name: "Riverside", hazards: ["river_flood"], reason: "" }]);
    expect(latest().value("c23.medium.affected_areas", [])).toEqual([
      { name: "Riverside", hazards: ["extreme_heat"], reason: "Low-lying streets" },
    ]);
    fireEvent.change(input, { target: { files: [{ ...file, text: async () => "broken" }] } });
    expect(await screen.findByRole("alert")).toHaveTextContent("not valid GeoJSON");
    expect(district).toBeChecked();
  });

  it("keeps manual entry available when there are no boundaries or hazards", async () => {
    const latest = renderStep(makeForm({ step: "c13", answers: {} }));
    fireEvent.change(screen.getByLabelText("District boundary file"), { target: { files: [{ size: 2000001 }] } });
    expect(await screen.findByRole("alert")).toHaveTextContent("2 MB");
    fireEvent.change(screen.getByRole("textbox", { name: "Area 1" }), { target: { value: "Dockside" } });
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
