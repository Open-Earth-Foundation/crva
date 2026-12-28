import { renderForm, typeKeys, choose } from "./form";
import { fireEvent, screen, within } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { CityContext } from "@/components/context";
import { contextComplete } from "@domain/context-progress";
import { groupListKey, sectorListKey } from "@domain/context-model";
import { userAnswer } from "@domain/answers";
import { type AssessmentForm, type Step, type Suggestion } from "@domain/workflow";
import { makeForm } from "./fixtures/context";

const described = { "a1.riverton_city.description": userAnswer("The whole city.") };
const sectorList = sectorListKey(makeForm("a24")), groupList = groupListKey(makeForm("a25"));

function renderContext(step: Step, overrides: Partial<AssessmentForm> = {}) {
  return renderForm(CityContext, makeForm(step, overrides));
}

function suggestion(key: string, value: unknown, kind: Suggestion["kind"] = "field"): Suggestion {
  return { key, kind, value, noEvidence: false, citation: null };
}

const click = (name: string | RegExp) => fireEvent.click(screen.getByRole("button", { name }));
const change = (label: string, value: string) => fireEvent.change(screen.getByLabelText(label), { target: { value } });
const pick = (label: string, option: string) => choose(screen.getByRole("combobox", { name: label }), option);

afterEach(() => vi.restoreAllMocks());

describe("City context", () => {
  it("requires explicit assisted terminology confirmation and resets it after a correction", async () => {
    const form = renderContext("a1", {
      clima: true, answers: described,
      terms: {
        confirmed: false,
        mappings: [{ term: "Threat level", ipccTerm: "hazard", kind: "riskConcept", status: "ok", where: { documentId: null, page: 12 } }],
      },
    });
    expect(contextComplete(form(), "a1")).toBe(false);
    fireEvent.click(screen.getByRole("checkbox", { name: /I confirm the terms/ }));
    expect(contextComplete(form(), "a1")).toBe(true);
    await pick("IPCC term for Threat level", "Risk");
    expect(form().terms).toMatchObject({ confirmed: false, mappings: [{ ipccTerm: "risk" }] });
    expect(contextComplete(form(), "a1")).toBe(false);
  });

  it("merges a pending term scan with the latest manual additions and mapping corrections", async () => {
    let finish!: (response: Response) => void;
    const fetch = vi.spyOn(globalThis, "fetch").mockImplementation(() => new Promise<Response>((resolve) => { finish = resolve; }));
    const form = renderContext("a1", { answers: described });
    change("Add a term", "Threat");
    click("Add term");
    expect(contextComplete(form(), "a1")).toBe(false);
    await pick("IPCC term for Threat", "Hazard");
    expect(contextComplete(form(), "a1")).toBe(false);
    expect(fetch).not.toHaveBeenCalled();
    click(/Scan my documents/);
    const request = fetch.mock.calls[0][0] as Request;
    expect(new URL(request.url).pathname).toContain("/terms/map");
    expect(await request.json()).toEqual({ crvaId: "crva-1" });
    await pick("IPCC term for Threat", "Risk");
    change("Add a term", "Local heat");
    click("Add term");
    await pick("IPCC term for Local heat", "Hazard");
    fireEvent.click(screen.getByRole("checkbox", { name: /I confirm the terms/ }));
    expect(contextComplete(form(), "a1")).toBe(true);
    const scanned = (term: string, ipccTerm: string | null, page: number) => ({
      term, ipccTerm, kind: "riskConcept", status: ipccTerm ? "ok" : "choose", where: { documentId: null, page },
    });
    finish(Response.json([
      scanned("Threat", "hazard", 1), scanned("Local heat", "risk", 2),
      { ...scanned("Riesgo hídrico", null, 3), choices: ["river_flood", "risk"], kind: "hazardType" },
      scanned("New scanned term", "hazard", 3),
    ]));
    await screen.findByText("“New scanned term”");
    expect(screen.getByRole("combobox", { name: "IPCC term for Riesgo hídrico" })).toHaveAttribute("data-placeholder");
    expect(form().terms.mappings.map(({ term, ipccTerm }) => ({ term, ipccTerm }))).toEqual([
      { term: "Threat", ipccTerm: "risk" }, { term: "Local heat", ipccTerm: "hazard" },
      { term: "Riesgo hídrico", ipccTerm: null }, { term: "New scanned term", ipccTerm: "hazard" },
    ]);
    expect(form().terms.confirmed).toBe(false);
  });

  it("starts without a team and uses the official area description only when the city chooses it", () => {
    const form = renderContext("a1");
    expect(form().value("a1.riverton_city.team", [])).toEqual([]);
    expect(form().value("a1.riverton_city.description", "")).toBe("");
    click(/official/i);
    expect(form().answers["a1.riverton_city.description"]).toMatchObject({ value: form().city.boundary, sourceLink: "provided:1" });
  });

  it("lets the city clear a natural feature's source after choosing one", async () => {
    const form = renderContext("a21");
    const source = () => form().value<{ source?: string }[]>("a21.riverton_city.natural_features", [])[0]?.source;
    await pick("Feature 1 source", "City boundary · 2024");
    expect(source()).toBe("provided:1");
    await pick("Feature 1 source", "Choose…");
    expect(source()).toBe("");
    expect(screen.getByRole("combobox", { name: "Feature 1 source" })).toHaveAttribute("data-placeholder");
  });

  it("preserves assisted population values when one figure changes", () => {
    const form = renderContext("a22", {
      clima: true,
      suggestions: [suggestion("a22.riverton_city.gender", { women: 53, men: 47, otherOrNotReported: "<1", year: 2022 })],
    });
    fireEvent.change(screen.getByRole("textbox", { name: "Gender profile: Women" }), { target: { value: "52" } });
    expect(form().answers["a22.riverton_city.gender"].value).toEqual({ women: "52", men: 47, otherOrNotReported: "<1", year: 2022 });
  });

  it("keeps sector drafts independent while adding, selecting and removing cards", async () => {
    const form = renderContext("a24", {
      clima: true,
      suggestions: [
        suggestion(sectorList, { keySector: "critical_infrastructure", subSectors: ["energy"] }, "listItem"),
        suggestion("a24.energy.description", "Grid power demand grows in heatwaves."),
      ],
    });
    click(/Add another key sector/);
    await pick("Key sector to add", "Essential Public & Social Services");
    fireEvent.click(within(screen.getByRole("dialog")).getByRole("checkbox", { name: "Healthcare" }));
    click("Add selected sector");
    change("Description", "Two public hospitals.");
    click(/Critical Infrastructure & Services.*Sector and sub-sector added/);
    expect(screen.getByLabelText("Description")).toHaveValue("Grid power demand grows in heatwaves.");
    expect(form().value("a24.healthcare.description", "")).toBe("Two public hospitals.");
    click("Remove Critical Infrastructure & Services");
    expect(screen.getByLabelText("Description")).toHaveValue("Two public hospitals.");
  });

  it("lets the city choose a family and exactly which sectors feed the impact matrices", async () => {
    const form = renderContext("a24");
    click("+ Add a key sector");
    expect(screen.getByRole("button", { name: "Add selected sector" })).toBeDisabled();
    await pick("Key sector to add", "Critical Infrastructure & Services");
    fireEvent.click(screen.getByRole("checkbox", { name: "Energy Infrastructure & Systems" }));
    click("Add selected sector");
    expect(form().value(sectorList, [])).toEqual([{ keySector: "critical_infrastructure", subSectors: ["energy"] }]);
    expect(contextComplete(form(), "a24")).toBe(false);
    change("Description", "The city relies on grid energy.");
    change("Key assets", "Central substation");
    expect(contextComplete(form(), "a24")).toBe(true);
    fireEvent.click(screen.getByRole("checkbox", { name: "Transport Infrastructure" }));
    expect(form().value(sectorList, [])).toEqual([{ keySector: "critical_infrastructure", subSectors: ["energy", "transport"] }]);
    fireEvent.click(screen.getByRole("checkbox", { name: "Energy Infrastructure & Systems" }));
    expect(form().value(sectorList, [])).toEqual([{ keySector: "critical_infrastructure", subSectors: ["transport"] }]);
    expect(contextComplete(form(), "a24")).toBe(false);
    expect(form().value("a24.energy.description", "")).toBe("The city relies on grid energy.");
  });

  it("lets the city correct a supplied group percentage while preserving its unit", () => {
    const form = renderContext("a25", {
      clima: true,
      suggestions: [
        suggestion(groupList, "older_people", "listItem"),
        suggestion("a25.older_people.size", { value: 0.18, unit: "share of residents" }),
      ],
    });
    expect(screen.getByLabelText("Size of Older people (65+)")).toHaveValue("18");
    change("Size of Older people (65+)", "20");
    expect(form().value("a25.older_people.size", {})).toEqual({ value: 0.2, unit: "share of residents" });
    expect(contextComplete(form(), "a25")).toBe(false);
    change("Who Older people (65+) are", "Older residents exposed to heat.");
    change("Where Older people (65+) live", "Across the city.");
    expect(contextComplete(form(), "a25")).toBe(true);
    click("+ People in poverty");
    change("Who People in poverty are", "Residents with fewer resources.");
    click("✓ Older people (65+)");
    expect(screen.getByRole("button", { name: "+ Older people (65+)" })).toHaveAttribute("aria-pressed", "false");
    expect(screen.queryByLabelText("Who Older people (65+) are")).toBeNull();
    expect(screen.getByLabelText("Who People in poverty are")).toHaveValue("Residents with fewer resources.");
    expect(form().value(groupList, [])).toEqual(["people_in_poverty"]);
  });

  it.each([["12.5", 0.125], ["0.5", 0.005], ["3.75", 0.0375], ["1.05", 0.0105]])(
    "saves a group percentage typed as %s one key at a time", (text, value) => {
      const unit = "share of residents";
      const form = renderContext("a25", { answers: { [groupList]: userAnswer(["older_people"]), "a25.older_people.size": userAnswer({ value: "", unit }) } });
      typeKeys("Size of Older people (65+)", text);
      expect(screen.getByLabelText("Size of Older people (65+)")).toHaveValue(text);
      expect(form().value("a25.older_people.size", {})).toEqual({ value, unit });
    });

  it("retains a custom group's editable size and description after toggling", () => {
    const form = renderContext("a25");
    change("Your own group", "Outdoor market traders");
    click("+ Add your own group");
    change("Size of Outdoor market traders", "120");
    change("Who Outdoor market traders are", "Work outdoors in heat.");
    click("✓ Outdoor market traders");
    expect(form().value(groupList, [])).toEqual([]);
    click("+ Outdoor market traders");
    expect(screen.getByLabelText("Size of Outdoor market traders")).toHaveValue("120");
    expect(screen.getByLabelText("Who Outdoor market traders are")).toHaveValue("Work outdoors in heat.");
  });
});
