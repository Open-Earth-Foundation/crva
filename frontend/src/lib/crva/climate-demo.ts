import { demoFields } from "./demo";
import { cityArea, type AssessmentForm } from "@domain/workflow";
import { climateHazards, climateReceptors, impactBase, impactSummary } from "@domain/climate-model";

const demoHazards = ["extreme_heat", "river_flood", "pluvial_flood"];
const descriptions: Record<string, string> = {
  extreme_heat:
    "Periods of very high temperatures, mostly between December and February. Heat builds up more in dense central neighbourhoods with little green space.",
  river_flood: "The River Meri and the Lowmoor channel overflow after autumn storms, flooding low-lying eastern districts for days.",
  pluvial_flood: "Heavy rain overwhelms the old drainage network, flooding streets and underpasses several times a year.",
};

/** Explicit sample-data action. Existing city edits and decisions always win. */
export function climateDemo(form: AssessmentForm) {
  const { set, level } = demoFields(form);
  const step = form.step, area = cityArea(form);
  if (step === "b11") {
    const data: Record<string, unknown> = {
      temperature_average: { value: 18.4, unit: "°C" },
      temperature_hottest_month: { value: 25, unit: "°C", month: "Jan" },
      temperature_highest: { value: 43, unit: "°C", year: 2023 }, rainfall_year: { value: 1240, unit: "mm" },
      wettest_months: "Mar & Oct", wettest_day: { value: 142, unit: "mm", year: 2023 },
      trend_baseline: { from: 1961, to: 1990 }, data_period: { from: 1961, to: 2024 },
      historic_trends: "About 0.9 °C warmer than the 1961–1990 average. Days with very heavy rain are more frequent.",
      seasons: "Summers are hot and humid; most rain falls in autumn and spring. The centre is warmer than the edges of the city.",
    };
    Object.entries(data).forEach(([key, value]) => set(`b11.${area}.${key}`, value));
  } else if (step === "b21") {
    set(`b21.${area}.scenarios`, ["low", "medium", "high"]);
    set(`b21.${area}.very_hot_days_today`, { value: 18, unit: "days/yr" });
    (["low", "medium", "high"] as const).forEach((scenario, i) => {
      set(`b21.${scenario}.temperature_change`, { value: [0.8, 1.2, 1.8][i], unit: "°C" });
      set(`b21.${scenario}.very_hot_days`, { value: [24, 36, 48][i], unit: "days/yr" });
      set(`b21.${scenario}.temperature_biggest_change`, i ? "Summer" : "Summer nights");
      set(`b21.${scenario}.rainfall_change`, { value: [2, 5, 8][i], unit: "%" });
      set(`b21.${scenario}.heavy_rain_days`, ["About the same", "+10%", "+18%"][i]);
      set(`b21.${scenario}.rainfall_biggest_change`, i ? "Autumn and spring" : "Autumn");
    });
    set(
      `b21.${area}.models_and_method`,
      "Global climate models (CMIP6), downscaled to Riverton, baseline 1995–2014. National method: scenarios from the National Adaptation Plan.",
    );
  } else if (step === "b12" || step === "b22") {
    const future = step === "b22";
    const ids = climateHazards(form, future).map((h) => h.id);
    const hazards = ids.length || Object.hasOwn(form.answers, `${step}.${area}.hazards`) ? ids : demoHazards;
    set(`${step}.${area}.hazards`, hazards);
    hazards.forEach((hazard, i) => {
      set(`${step}.${hazard}.description`, descriptions[hazard] ?? "Describe this hazard using local records.");
      const base = `${step}.${future ? "medium." : ""}${hazard}`;
      ["likelihood", "frequency", "intensity"].forEach((dimension, d) =>
        level(
          `${base}.${dimension}`,
          future ? "high" : [["high", "high", "high"], ["high", "medium", "high"], ["medium", "high", "medium"]][i % 3][d],
          `${future ? "Climate projections to 2050" : "Emergency event records"} indicate recurring ${form.taxonomy.hazards.find((h) => h.id === hazard)?.label.toLowerCase() ?? hazard}.`,
        ),
      );
      if (future) set(`${base}.timescale`, hazard === "river_flood" ? "2040s" : "2030s");
    });
    if (!future) {
      set(`b12.${area}.hazard_change`, "Very hot days and heavy rain events have become more frequent.");
      set(`b12.${area}.hazard_season`, "Heat: December–February. River floods: autumn storms. Surface floods: spring and summer.");
      set(`b12.${area}.local_stories`, "Lowmoor and Dockside residents left their homes for several days during the April 2019 flood.");
    } else {
      set(`b22.${area}.cascading_hazards`, "Heatwaves cause power cuts, which stop water pumps and cooling in hospitals.");
      set(`b22.${area}.hazard_season`, "The hot season starts earlier and ends later; heavy rain becomes more intense.");
      set(`b22.${area}.high_scenario`, "More heatwave days and more frequent flooding than under the medium scenario.");
    }
  } else if (["c11", "c12", "c21", "c22"].includes(step)) {
    const future = step.startsWith("c2");
    const sectors = step.endsWith("2");
    const updatedLevels = { ...form.levels };
    climateHazards(form, future).forEach((h, hi) =>
      climateReceptors(form, sectors).forEach((r, ri) => {
        const base = impactBase(step, h.id, r.id);
        const reason = `${h.label} ${future ? "is expected to affect" : "affects"} ${r.label.toLowerCase()}, disrupting daily activities and access to services.`;
        const key = `${base}.impact`;
        updatedLevels[key] = level(key, future ? "high" : ["high", "medium", "low"][(hi + ri) % 3], reason);
        set(`${base}.description`, reason);
      }),
    );
    set(`${step}.${future ? "medium" : area}.summary`, impactSummary({ ...form, levels: updatedLevels }, step));
  } else if (step === "c13" || step === "c23") {
    set(`${step}.${step === "c23" ? "medium" : area}.affected_areas`, [
      {
        name: "Lowmoor and Dockside", hazards: ["river_flood", "extreme_heat"],
        reason: "Low-lying land on the Lowmoor channel with many informal settlements.",
      },
      { name: "Northgate", hazards: ["extreme_heat", "pluvial_flood"], reason: "Dense housing with little shade and weak drainage." },
      {
        name: step === "c23" ? "Southfields" : "Elm Brook",
        hazards: [step === "c23" ? "extreme_heat" : "pluvial_flood"],
        reason: step === "c23" ? "Shows more heat in the 2050 map." : "The buried stream overflows during very heavy rain.",
      },
    ]);
    if (step === "c23")
      set("c23.high.affected_areas_note", "Same areas as the medium scenario. Extreme Heat also affects Millbank and the Old Town.");
  }
}
