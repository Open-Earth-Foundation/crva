import { downloadReport, reportZip } from "@/components/report/download";
import * as downloads from "@/lib/download";
import { afterEach, describe, expect, it, vi } from "vitest";
import { gcomLevel, hazardReportingRows, reportCsv, reportExport, reportGaps, reportUnknownAnswers } from "@domain/report-model";
import { climateComplete } from "@domain/climate-progress";
import { unknownCity } from "./form";
import { makeProps } from "./fixtures/report";

afterEach(() => vi.restoreAllMocks());

describe("Report data mapping and exports", () => {
  it("includes future-only hazards without reviving stale current ratings", () => {
    const props = makeProps(), form = props.form;
    form.taxonomy.hazards.push({ id: "river_flood", label: "River Flood" });
    form.answers["b22.riverton_city.hazards"] = { value: ["river_flood"], origin: "user", confirmed: true, edited: false };
    form.levels["b12.river_flood.likelihood"] = { value: "very_high" };
    form.levels["b22.medium.river_flood.likelihood"] = { value: "high" };
    const rows = hazardReportingRows(form);
    expect(rows.find((row) => row.id === "river_flood")).toMatchObject({
      assessedToday: false, assessedIn2050: true, probability: "Not assessed today", probabilityIn2050: "High",
    });
    expect(rows.find((row) => row.id === "extreme_heat")).toMatchObject({
      assessedIn2050: false, probabilityIn2050: "Not assessed in 2050", frequency: "Not set",
    });
  });

  it("does not reveal draft future selections or unconfirmed custom group labels", () => {
    const props = makeProps({ screen: "report-public" });
    props.form.taxonomy.hazards.push({ id: "river_flood", label: "River Flood" });
    props.form.answers["b22.riverton_city.hazards"] = { value: ["river_flood"], origin: "aiDraft", confirmed: false, edited: false };
    props.form.answers["a25.riverton_city.vulnerable_groups"].value = ["private_custom_group"];
    props.form.answers["a25.riverton_city.custom_groups"] = {
      value: [{ id: "private_custom_group", label: "Private group label" }], origin: "aiDraft", confirmed: false,
      edited: false,
    };
    const exported = JSON.stringify(reportExport(props));
    expect(exported).not.toMatch(/River Flood|river_flood|private_custom_group|Private group label/);
    expect(exported).toContain('"assessedIn2050":false');
  });

  it("maps five levels to GCoM and derives future changes and affected groups", () => {
    expect(["very_low", "low", "medium", "high", "very_high"].map(gcomLevel)).toEqual(["Low", "Low", "Moderate", "High", "High"]);
    const rows = hazardReportingRows(makeProps().form);
    expect(rows[0]).toMatchObject({
      label: "Heat wave", probability: "Moderate", consequence: "High", frequency: "Increase",
      intensity: "No change", when: "2030s", groups: ["Older people"],
    });
  });

  it("keeps explicit unknown ratings valid and separate from missing choices and severity", () => {
    const props = makeProps(), form = props.form;
    form.answers["b12.extreme_heat.description"] = { value: "Observed locally", origin: "user", confirmed: true, edited: false };
    for (const dimension of ["likelihood", "frequency", "intensity"])
      form.levels[`b12.extreme_heat.${dimension}`] = { value: "dont_know" };
    form.levels["c11.extreme_heat.older_people.impact"] = { value: "dont_know" };
    form.levels["e1.heat_illness.today"] = { value: "dont_know" };
    expect(climateComplete(form, "b12")).toBe(true);
    expect(hazardReportingRows(form)[0]).toMatchObject({
      probability: "Unknown", consequence: "Unknown", frequency: "Unknown", intensity: "Unknown",
    });
    expect(reportGaps(props)).toEqual([]);
    expect(reportUnknownAnswers(form)).toHaveLength(5);
    expect(reportCsv(props)).toContain("Don’t know");
    expect(reportExport(props)).toMatchObject({ completeness: { ready: true }, dataQuality: { unknownAnswerCount: 5 } });
    expect(reportExport({ ...props, screen: "report-public" })).toMatchObject({
      hazards: [{ probability: "Unknown", consequence: "Unknown" }], dataQuality: { unknownAnswerCount: 5 },
    });
    expect(gcomLevel("dont_know")).toBe("Unknown");
    expect(gcomLevel(undefined)).toBe("Not set");
    form.answers["b22.medium.extreme_heat.timescale"].value = "dont_know";
    expect(hazardReportingRows(form)[0].when).toBe("Unknown");
    expect(reportUnknownAnswers(form).some((answer) => answer.key === "b22.medium.extreme_heat.timescale")).toBe(true);
    form.levels["b12.removed_hazard.likelihood"] = { value: "dont_know" };
    expect(reportUnknownAnswers(form).some((answer) => answer.key.includes("removed_hazard"))).toBe(false);
  });

  it("states the same consequence in the public data as in the official report", () => {
    const props = makeProps(), form = props.form;
    form.taxonomy.keySectors = [{ id: "services", label: "Services", subSectors: [{ id: "energy", label: "Energy" }] }];
    form.answers["a24.riverton_city.key_sectors"] = {
      value: [{ keySector: "services", subSectors: ["energy"] }], origin: "user", confirmed: true, edited: false,
    };
    form.levels["c11.extreme_heat.older_people.impact"] = { value: "low" };
    form.levels["c12.extreme_heat.energy.impact"] = { value: "very_high" };
    expect(reportExport(props)).toMatchObject({ hazards: [{ consequence: "High" }] });
    const published = reportExport({ ...props, screen: "report-public" });
    expect(published).toMatchObject({ hazards: [{ consequence: "High" }] });
    expect(JSON.stringify(published)).not.toMatch(/energy|c12/i);
  });

  it("names a report after the assessed city", () => {
    const save = vi.spyOn(downloads, "downloadFile").mockImplementation(() => {});
    const props = makeProps();
    downloadReport(props, "json", "Report");
    props.form.city = unknownCity;
    props.form.crva.title = "Kraków <b>";
    downloadReport(props, "doc", props.form.crva.title);
    expect(save.mock.calls.map((call) => call[1])).toEqual(["riverton-crva-v2.json", "krakow_b-crva-v2.doc"]);
    expect(save.mock.calls[1][0]).toContain("<title>Kraków &lt;b></title>");
  });

  it("does not infer a maximum consequence when an active receptor impact is unknown", () => {
    const props = makeProps(), form = props.form;
    form.taxonomy.keySectors = [{ id: "services", label: "Services", subSectors: [{ id: "energy", label: "Energy" }] }];
    form.answers["a24.riverton_city.key_sectors"] = {
      value: [{ keySector: "services", subSectors: ["energy"] }], origin: "user", confirmed: true, edited: false,
    };
    form.levels["c12.extreme_heat.energy.impact"] = { value: "dont_know" };
    expect(hazardReportingRows(form)[0].consequence).toBe("Unknown");
    form.levels["c12.extreme_heat.energy.impact"] = { value: "N/A", naReason: "Outside the area" };
    expect(hazardReportingRows(form)[0].consequence).toBe("High");
  });

  it("escapes CSV formulas and quotes while respecting priority order", () => {
    const props = makeProps();
    props.form.keyRisks[0].name = '=HYPERLINK("example")';
    props.form.keyRisks.push({ ...props.form.keyRisks[0], id: "second", name: "Top priority" });
    props.form.priorityRiskIds.unshift("second");
    const csv = reportCsv(props);
    expect(csv).toContain('"\'=HYPERLINK(""example"")"');
    expect(csv.split("\r\n")[1]).toContain("Top priority");
  });

  it("creates a ZIP whose local file and central directory carry a standard CRC", () => {
    const zip = reportZip([{ name: "sample.txt", text: "123456789" }]);
    const view = new DataView(zip.buffer);
    expect(view.getUint32(0, true)).toBe(0x04034b50);
    expect(view.getUint32(14, true)).toBe(0xcbf43926);
    const size = view.getUint32(18, true), nameLength = view.getUint16(26, true);
    expect(new TextDecoder().decode(zip.slice(30 + nameLength, 30 + nameLength + size))).toBe("123456789");
    expect(view.getUint32(zip.length - 22, true)).toBe(0x06054b50);
    expect(view.getUint16(zip.length - 12, true)).toBe(1);
    const directory = view.getUint32(zip.length - 6, true);
    expect(view.getUint32(directory + 16, true)).toBe(0xcbf43926);
  });
});
