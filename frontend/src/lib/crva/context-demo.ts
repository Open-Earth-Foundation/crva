import {
  CONTEXT_AREA,
  RIVERTON_BOUNDARY,
  contextGroups,
  contextSectors,
  groupListKey,
  sectorListKey,
} from "@domain/context-model";
import type { AssessmentForm } from "@domain/workflow";

/** Local demonstration entries: no extraction, inference or network request. */
export function contextDemo(form: AssessmentForm) {
  const fill = (name: string, value: unknown, source?: string) => {
    const current = form.value<unknown>(name, null);
    if (
      current !== null &&
      current !== undefined &&
      current !== "" &&
      (!Array.isArray(current) || current.length)
    )
      return;
    form.set(name, value);
    if (source && !form.answers[name]?.sourceLink) form.setSource(name, source);
  };
  const key = (part: string, field: string) => `${part}.${CONTEXT_AREA}.${field}`;
  if (form.step === "a1") {
    fill(key("a1", "description"), RIVERTON_BOUNDARY, "City boundary · 2024");
    if (!form.terms.mappings.length)
      form.setTerms({
        confirmed: true,
        mappings: [
          {
            term: "Threat level",
            ipccTerm: "hazard",
            kind: "riskConcept",
            status: "ok",
            where: { documentId: null, page: 12 },
          },
        ],
      });
  }
  if (form.step === "a21") {
    fill(
      key("a21", "location"),
      "Riverton sits in the River Meri delta, in the east of Meridia, with 12 km of river frontage. It is a flat, low-lying city.",
      "Climate Action Plan 2020 · p. 6",
    );
    fill(
      key("a21", "natural_features"),
      [
        {
          type: "river",
          name: "River Meri",
          effect: "both",
          description: "Moderates heat, but autumn storms push water into low-lying districts.",
        },
        {
          type: "river",
          name: "Lowmoor channel",
          effect: "makes_worse",
          description: "Floods often; many informal settlements are on its banks.",
        },
        {
          type: "park",
          name: "Parks and green corridors",
          effect: "reduces",
          description: "Cool the air and soak up rainwater.",
        },
      ],
      "Climate Action Plan 2020 · p. 14–50",
    );
  }
  if (form.step === "a22") {
    fill(
      key("a22", "gender"),
      { women: 53, men: 47, otherOrNotReported: "<1", unit: "%", year: 2022 },
      "Census 2022 · National Statistics Office",
    );
    fill(
      key("a22", "age_profile"),
      {
        bands: ["0–14", "15–29", "30–44", "45–64", "65+"].map((band, i) => ({
          band,
          percent: [15, 22, 23, 22, 18][i],
        })),
        year: 2022,
      },
      "Census 2022 · National Statistics Office",
    );
    fill(
      key("a22", "life_expectancy"),
      { women: 80, men: 75, average: 77.6, unit: "years", year: 2022 },
      "Vital statistics 2022 · Ministry of Health",
    );
    fill(
      key("a22", "population_2050"),
      { value: 360000, unit: "people" },
      "Population projections 2022–2040 · National Statistics Office",
    );
    fill(key("a22", "over_65_share_2050"), { value: 23, unit: "%" });
  }
  if (form.step === "a23") {
    for (const [field, value, unit, year] of [
      ["poverty", 22, "% residents", 2019],
      ["unemployment", 7.5, "%", 2019],
      ["informal_work", 34, "% workers", 2019],
      ["higher_education", 38, "% adults", 2022],
      ["informal_settlements", 7, "% residents", 2022],
      ["food_insecurity", 9, "% households", 2023],
      ["median_household_income", 1250000, "MRD", 2023],
    ])
      fill(
        key("a23", String(field)),
        { value, unit, year },
        "Census 2022 · Climate Action Plan 2020 · Social vulnerability index 2023",
      );
    fill(
      key("a23", "livelihoods"),
      "Most residents work in services, commerce and public administration. Many low-income residents work informally in construction, domestic work, delivery and street vending.",
    );
    fill(
      key("a23", "profile"),
      "About 22% of residents live below the poverty line, and the share is rising. Unemployment is stable at 7.5%, but a third of workers are informal. 7% live in informal settlements, and 9% of households are food insecure.",
      "Climate Action Plan 2020 · p. 22–24 · Census 2022",
    );
    fill(
      key("a23", "future"),
      "By 2050, slow population growth and an older population. Service jobs keep growing, and informal work is expected to stay high without new policies.",
      "Climate Action Plan 2020 · p. 26",
    );
  }
  if (form.step === "a24") {
    if (!contextSectors(form).length)
      fill(
        sectorListKey,
        [
          {
            keySector: "critical_infrastructure",
            subSectors: ["energy", "transport", "water_sanitation", "solid_waste", "communications"],
          },
          { keySector: "public_social_services", subSectors: ["healthcare"] },
          { keySector: "built_environment", subSectors: ["residential"] },
        ],
        "Climate Action Plan 2020 · p. 20–28",
      );
    fill(
      "a24.energy.description",
      "The city relies on the national grid. Demand peaks in summer heatwaves because of air conditioning, which has led to power cuts.",
      "Climate Action Plan 2020 · p. 21–22",
    );
    fill(
      "a24.energy.key_assets",
      [
        "Power substations and distribution network",
        "Thermal power plants on the river",
        "Street lighting network",
      ],
      "Climate Action Plan 2020 · p. 21–22",
    );
    fill(
      "a24.healthcare.description",
      "Two public hospitals and 14 health centres serve the city. Emergency visits rise during heatwaves, and the eastern districts have fewer clinics.",
      "Climate Action Plan 2020 · p. 26–27",
    );
    fill("a24.healthcare.key_assets", [
      "Riverton General and Eastside hospitals",
      "14 primary health centres",
      "Ambulance base and emergency coordination centre",
    ]);
    fill(
      "a24.residential.description",
      "Most homes are low-rise. About 7% of residents live in informal settlements, many of them in low-lying areas along the Lowmoor channel that flood often.",
    );
    fill("a24.residential.key_assets", [
      "Informal settlements in Lowmoor and Dockside",
      "Social housing estates in Northgate",
      "Older multi-storey blocks in the centre",
    ]);
    fill(
      key("a24", "sector_growth"),
      "Services and logistics keep growing. Energy demand rises about 30% by 2050, mostly from cooling. Water demand stays stable.",
      "Climate Action Plan 2020 · p. 31",
    );
  }
  if (form.step === "a25") {
    if (!contextGroups(form).length)
      fill(groupListKey, ["older_people", "people_in_poverty", "informal_workers", "homeless_people"]);
    for (const [id, description, location, size] of [
      [
        "older_people",
        "More at risk in heatwaves, especially if living alone or with health problems.",
        "Spread across the city; more in the centre",
        0.18,
      ],
      [
        "people_in_poverty",
        "Less able to prepare for or recover from floods and heat; often in poorer housing.",
        "Eastern districts",
        0.22,
      ],
      [
        "informal_workers",
        "Lose income when hazards stop work; many jobs are outdoors with no protection.",
        "Across the city",
        0.34,
      ],
      [
        "homeless_people",
        "Directly exposed to heat, cold and storms with little shelter.",
        "Centre and transport hubs",
        null,
      ],
    ] as const) {
      fill(`a25.${id}.description`, description, "Climate Action Plan 2020 · p. 38–42");
      fill(`a25.${id}.location`, location);
      if (size !== null)
        fill(`a25.${id}.size`, {
          value: size,
          unit: id === "informal_workers" ? "share of workers" : "share of residents",
        });
    }
    fill(
      key("a25", "groups_vs_risk_areas"),
      "Most people in poverty and informal work live in the eastern districts. These areas also have the most flooding and heat: Lowmoor, Dockside, Northgate and Southfields.",
      "Social vulnerability index 2023 · Hazard maps",
    );
  }
}
