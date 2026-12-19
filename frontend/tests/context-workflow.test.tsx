import { renderForm } from "./form";
import { fireEvent, screen, within } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { CityContext } from "@/components/context";
import { contextComplete } from "@domain/context-progress";
import { groupListKey, sectorListKey } from "@domain/context-model";
import { type AssessmentForm, type Step, type Suggestion } from "@domain/workflow";
import { makeForm } from "./fixtures/context";

function renderContext(step: Step, overrides: Partial<AssessmentForm> = {}) {
  return renderForm(CityContext, makeForm(step, overrides));
}

function suggestion(key: string, value: unknown, kind: Suggestion["kind"] = "field"): Suggestion {
  return { key, kind, value, noEvidence: false, citation: null };
}

afterEach(() => vi.restoreAllMocks());

describe("City context", () => {
  it("keeps manual term selection and explicit confirmation separate", () => {
    const form = renderContext("a1");
    fireEvent.change(screen.getByLabelText("Add a term"), { target: { value: "Local flood threat" } });
    fireEvent.click(screen.getByRole("button", { name: "Add term" }));
    expect(contextComplete(form(), "a1")).toBe(false);
    fireEvent.change(screen.getByLabelText("IPCC term for Local flood threat"), { target: { value: "hazard" } });
    expect(form().terms.mappings[0].ipccTerm).toBe("hazard");
    expect(contextComplete(form(), "a1")).toBe(false);
    fireEvent.click(screen.getByRole("checkbox", { name: /I confirm the terms/ }));
    expect(contextComplete(form(), "a1")).toBe(true);
  });

  it("scans terms only when requested and leaves ambiguous matches for the city", async () => {
    const fetch = vi.spyOn(globalThis, "fetch").mockResolvedValue(
      Response.json([
        {
          term: "Riesgo hídrico", ipccTerm: null, choices: ["river_flood", "risk"], status: "choose",
          kind: "hazardType", where: { documentId: null, page: 3 },
        },
      ]),
    );
    const form = renderContext("a1");
    expect(fetch).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole("button", { name: /Scan my documents/ }));
    await screen.findByText("“Riesgo hídrico”");
    const request = fetch.mock.calls[0][0] as Request;
    expect(new URL(request.url).pathname).toContain("/terms/map");
    expect(await request.json()).toEqual({ crvaId: "crva-1" });
    expect(form().terms.confirmed).toBe(false);
    expect(screen.getByLabelText("IPCC term for Riesgo hídrico")).toHaveValue("");
  });

  it("requires explicit assisted terminology confirmation and resets it after a correction", () => {
    const form = renderContext("a1", {
      clima: true,
      terms: {
        confirmed: false,
        mappings: [{ term: "Threat level", ipccTerm: "hazard", kind: "riskConcept", status: "ok", where: { documentId: null, page: 12 } }],
      },
    });
    expect(contextComplete(form(), "a1")).toBe(false);
    fireEvent.click(screen.getByRole("checkbox", { name: /I confirm the terms/ }));
    expect(contextComplete(form(), "a1")).toBe(true);
    fireEvent.change(screen.getByLabelText("IPCC term for Threat level"), { target: { value: "risk" } });
    expect(form().terms).toMatchObject({ confirmed: false, mappings: [{ ipccTerm: "risk" }] });
    expect(contextComplete(form(), "a1")).toBe(false);
  });

  it("merges a pending term scan with the latest manual additions and mapping corrections", async () => {
    let finish!: (response: Response) => void;
    vi.spyOn(globalThis, "fetch").mockImplementation(() => new Promise<Response>((resolve) => { finish = resolve; }));
    const form = renderContext("a1", {
      terms: {
        confirmed: false,
        mappings: [{ term: "Threat", ipccTerm: "hazard", kind: "riskConcept", status: "ok", where: { documentId: null, page: null } }],
      },
    });
    fireEvent.click(screen.getByRole("button", { name: /Scan my documents/ }));
    fireEvent.change(screen.getByLabelText("IPCC term for Threat"), { target: { value: "risk" } });
    fireEvent.change(screen.getByLabelText("Add a term"), { target: { value: "Local heat" } });
    fireEvent.click(screen.getByRole("button", { name: "Add term" }));
    fireEvent.change(screen.getByLabelText("IPCC term for Local heat"), { target: { value: "hazard" } });
    fireEvent.click(screen.getByRole("checkbox", { name: /I confirm the terms/ }));
    expect(form().terms.confirmed).toBe(true);
    finish(
      Response.json([
        { term: "Threat", ipccTerm: "hazard", kind: "riskConcept", status: "ok", where: { documentId: null, page: 1 } },
        { term: "Local heat", ipccTerm: "risk", kind: "riskConcept", status: "ok", where: { documentId: null, page: 2 } },
        { term: "New scanned term", ipccTerm: "hazard", kind: "riskConcept", status: "ok", where: { documentId: null, page: 3 } },
      ]),
    );
    await screen.findByText("“New scanned term”");
    expect(form().terms.mappings.map(({ term, ipccTerm }) => ({ term, ipccTerm }))).toEqual([
      { term: "Threat", ipccTerm: "risk" }, { term: "Local heat", ipccTerm: "hazard" },
      { term: "New scanned term", ipccTerm: "hazard" },
    ]);
    expect(form().terms.confirmed).toBe(false);
  });

  it("preserves assisted population values when one figure changes", () => {
    const form = renderContext("a22", {
      clima: true,
      suggestions: [suggestion("a22.riverton_city.gender", { women: 53, men: 47, otherOrNotReported: "<1", year: 2022 })],
    });
    expect(screen.getByLabelText("Gender profile: Women")).toHaveValue("53");
    fireEvent.change(screen.getByLabelText("Gender profile: Women"), { target: { value: "52" } });
    expect(form().answers["a22.riverton_city.gender"].value).toEqual({ women: "52", men: 47, otherOrNotReported: "<1", year: 2022 });
    expect(screen.getByLabelText("Gender profile: Men")).toHaveValue("47");
  });

  it("adds, edits and removes a team member without changing the lead", () => {
    const form = renderContext("a1");
    fireEvent.click(screen.getByRole("button", { name: "+ Add team member" }));
    fireEvent.change(screen.getByLabelText("Team member 2 name"), { target: { value: "Sam Lee" } });
    fireEvent.change(screen.getByLabelText("Team member 2 role"), { target: { value: "Editor" } });
    expect(form().value<{ name: string; role: string }[]>("a1.riverton_city.team", [])[1]).toMatchObject({
      name: "Sam Lee", role: "Editor",
    });
    fireEvent.click(screen.getByRole("button", { name: "Remove team member 2" }));
    expect(screen.getByText("Ana Pérez")).toBeInTheDocument();
    expect(screen.queryByLabelText("Team member 2 name")).not.toBeInTheDocument();
  });

  it("keeps sector drafts independent while adding, selecting and removing cards", () => {
    const form = renderContext("a24", {
      clima: true,
      suggestions: [
        suggestion(sectorListKey, { keySector: "critical_infrastructure", subSectors: ["energy"] }, "listItem"),
        suggestion("a24.energy.description", "Grid power demand grows in heatwaves."),
      ],
    });
    expect(screen.getByLabelText("Description")).toHaveValue("Grid power demand grows in heatwaves.");
    fireEvent.click(screen.getByRole("button", { name: /Add another key sector/ }));
    fireEvent.change(screen.getByLabelText("Key sector to add"), { target: { value: "public_social_services" } });
    fireEvent.click(within(screen.getByRole("dialog")).getByRole("checkbox", { name: "Healthcare" }));
    fireEvent.click(screen.getByRole("button", { name: "Add selected sector" }));
    fireEvent.change(screen.getByLabelText("Description"), { target: { value: "Two public hospitals." } });
    fireEvent.click(screen.getByRole("button", { name: /Critical Infrastructure & Services.*Sector and sub-sector added/ }));
    expect(screen.getByLabelText("Description")).toHaveValue("Grid power demand grows in heatwaves.");
    expect(form().value("a24.healthcare.description", "")).toBe("Two public hospitals.");
    fireEvent.click(screen.getByRole("button", { name: "Remove Critical Infrastructure & Services" }));
    expect(screen.getByLabelText("Description")).toHaveValue("Two public hospitals.");
  });

  it("lets the city choose a family and exactly which sectors feed the impact matrices", () => {
    const form = renderContext("a24");
    fireEvent.click(screen.getByRole("button", { name: "+ Add a key sector" }));
    expect(screen.getByRole("button", { name: "Add selected sector" })).toBeDisabled();
    fireEvent.change(screen.getByLabelText("Key sector to add"), { target: { value: "critical_infrastructure" } });
    fireEvent.click(screen.getByRole("checkbox", { name: "Energy Infrastructure & Systems" }));
    fireEvent.click(screen.getByRole("button", { name: "Add selected sector" }));
    expect(form().value(sectorListKey, [])).toEqual([{ keySector: "critical_infrastructure", subSectors: ["energy"] }]);
    expect(contextComplete(form(), "a24")).toBe(false);
    fireEvent.change(screen.getByLabelText("Description"), { target: { value: "The city relies on grid energy." } });
    fireEvent.change(screen.getByLabelText("Key assets"), { target: { value: "Central substation" } });
    expect(contextComplete(form(), "a24")).toBe(true);
    fireEvent.click(screen.getByRole("checkbox", { name: "Transport Infrastructure" }));
    expect(form().value(sectorListKey, [])).toEqual([{ keySector: "critical_infrastructure", subSectors: ["energy", "transport"] }]);
    expect(contextComplete(form(), "a24")).toBe(true);
    fireEvent.click(screen.getByRole("checkbox", { name: "Energy Infrastructure & Systems" }));
    expect(form().value(sectorListKey, [])).toEqual([{ keySector: "critical_infrastructure", subSectors: ["transport"] }]);
    expect(contextComplete(form(), "a24")).toBe(false);
    expect(form().value("a24.energy.description", "")).toBe("The city relies on grid energy.");
  });

  it("lets the city correct a supplied group percentage while preserving its unit", () => {
    const form = renderContext("a25", {
      clima: true,
      suggestions: [
        suggestion(groupListKey, "older_people", "listItem"),
        suggestion("a25.older_people.size", { value: 0.18, unit: "share of residents" }),
      ],
    });
    expect(screen.getByLabelText("Size of Older people (65+)")).toHaveValue("18");
    fireEvent.change(screen.getByLabelText("Size of Older people (65+)"), { target: { value: "20" } });
    expect(form().value("a25.older_people.size", {})).toEqual({ value: 0.2, unit: "share of residents" });
    expect(contextComplete(form(), "a25")).toBe(false);
    fireEvent.change(screen.getByLabelText("Who Older people (65+) are"), { target: { value: "Older residents exposed to heat." } });
    fireEvent.change(screen.getByLabelText("Where Older people (65+) live"), { target: { value: "Across the city." } });
    expect(contextComplete(form(), "a25")).toBe(true);
  });

  it("retains a custom group's editable size and description after toggling", () => {
    const form = renderContext("a25");
    fireEvent.change(screen.getByLabelText("Your own group"), { target: { value: "Outdoor market traders" } });
    fireEvent.click(screen.getByRole("button", { name: "+ Add your own group" }));
    fireEvent.change(screen.getByLabelText("Size of Outdoor market traders"), { target: { value: "1" } });
    fireEvent.change(screen.getByLabelText("Size of Outdoor market traders"), { target: { value: "120" } });
    fireEvent.change(screen.getByLabelText("Who Outdoor market traders are"), { target: { value: "Work outdoors in heat." } });
    fireEvent.click(screen.getByRole("button", { name: "✓ Outdoor market traders" }));
    expect(form().value(groupListKey, [])).toEqual([]);
    fireEvent.click(screen.getByRole("button", { name: "+ Outdoor market traders" }));
    expect(screen.getByLabelText("Size of Outdoor market traders")).toHaveValue("120");
    expect(screen.getByLabelText("Who Outdoor market traders are")).toHaveValue("Work outdoors in heat.");
  });

  it("keeps taxonomy group chips and their editable row labels independent after toggling", () => {
    const form = renderContext("a25");
    fireEvent.click(screen.getByRole("button", { name: "+ Older people (65+)" }));
    fireEvent.click(screen.getByRole("button", { name: "+ People in poverty" }));
    expect(screen.getByRole("button", { name: "✓ Older people (65+)" })).toHaveAttribute("aria-pressed", "true");
    expect(screen.getByRole("button", { name: "✓ People in poverty" })).toHaveAttribute("aria-pressed", "true");
    fireEvent.change(screen.getByRole("textbox", { name: "Who People in poverty are" }), {
      target: { value: "Residents with fewer resources." },
    });
    fireEvent.click(screen.getByRole("button", { name: "✓ Older people (65+)" }));
    expect(screen.getByRole("button", { name: "+ Older people (65+)" })).toHaveAttribute("aria-pressed", "false");
    expect(screen.queryByRole("textbox", { name: "Who Older people (65+) are" })).not.toBeInTheDocument();
    expect(screen.getByRole("textbox", { name: "Who People in poverty are" })).toHaveValue("Residents with fewer resources.");
    expect(form().value(groupListKey, [])).toEqual(["people_in_poverty"]);
  });

  it("adds an optional natural feature and preserves each row", () => {
    const form = renderContext("a21");
    fireEvent.click(screen.getByText("Make this stronger · optional"));
    fireEvent.change(screen.getByLabelText("Feature 1 name"), { target: { value: "Central wetland" } });
    fireEvent.click(screen.getByRole("button", { name: "+ Add a feature" }));
    expect(screen.getByLabelText("Feature 1 name")).toHaveValue("Central wetland");
    expect(screen.getByLabelText("Feature 2 name")).toHaveValue("");
    expect(form().value<unknown[]>("a21.riverton_city.natural_features", [])).toHaveLength(2);
  });
});
