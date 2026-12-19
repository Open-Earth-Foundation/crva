import { describe, expect, it } from "vitest";
import { dashboardCsv, dashboardRiskEntries, dashboardSupporting, resultNumber, resultLevelLabel, resultLevelRank } from "@domain/results-model";
import { makeForm } from "./fixtures/results";

describe("dashboard result derivation", () => {
  it("places risks using B/C levels independently of the E risk rating", () => {
    const form = makeForm();
    const [entry] = dashboardRiskEntries(form, false);
    expect(entry.x).toBe(2);
    expect(entry.y).toBe(3);
    expect(form.levels["e1.older-risk.today"].value).toBe("low");
    const [future] = dashboardRiskEntries(form, true);
    expect(future.x).toBe(3);
    expect(future.y).toBe(4);
    const absent = dashboardRiskEntries(form, false).find((item) => item.risk.id === "flood-risk");
    expect(absent?.x).toBe(-1);
    expect(absent?.y).toBe(-1);
  });

  it("uses the highest applicable receptor impact while excluding N/A", () => {
    const form = makeForm();
    form.keyRisks[0].sectorIds = ["energy"];
    expect(dashboardRiskEntries(form, true)[0].impactKey).toBe("c22.medium.heat.energy.impact");
    expect(dashboardRiskEntries(form, false)[0].impactKey).toBe("c11.heat.older.impact");
  });

  it("preserves an unknown impact in risk details and exports without assigning matrix coordinates", () => {
    const form = makeForm();
    form.keyRisks[0].sectorIds = ["energy"];
    form.levels["c11.heat.older.impact"] = { value: "dont_know" };
    const entry = dashboardRiskEntries(form, false)[0];
    expect(entry.impact?.value).toBe("dont_know");
    expect(entry.impactKey).toBe("c11.heat.older.impact");
    expect(entry.x).toBe(-1);
    expect(resultLevelRank("dont_know")).toBe(-1);
    expect(resultLevelLabel(form, entry.impact?.value)).toBe("Don’t know");
    expect(resultLevelLabel(form, undefined)).toBe("Not rated");
    expect(dashboardCsv(form)).toContain('"c11.heat.older.impact","Don’t know"');
  });

  it("does not invent chart data and distinguishes zero from an absent figure", () => {
    expect(resultNumber("  ")).toBeNull();
    expect(resultNumber(null)).toBeNull();
    expect(resultNumber({ value: "0" })).toBe(0);
    expect(resultNumber({ value: "1,250" })).toBe(1250);
    expect(resultNumber("not available")).toBeNull();
    expect(dashboardSupporting(makeForm()).every((item) => !item.added)).toBe(true);
  });

  it("quotes CSV content and neutralises spreadsheet formulas", () => {
    const form = makeForm({ levels: { '=HYPERLINK("bad")': { value: "high", reason: "  =SUM(1,2)", confidence: "low" } } });
    expect(dashboardCsv(form)).toContain('"\'=HYPERLINK(""bad"")"');
    expect(dashboardCsv(form)).toContain('"\'  =SUM(1,2)"');
  });
});
