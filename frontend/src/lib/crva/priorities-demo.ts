import type { AssessmentForm, Factor, Risk } from "@domain/workflow";

type FactorSample = Factor & { description: string; strength: string };
const factorSamples: FactorSample[] = [
  {
    id: "heat_early_warning_system",
    name: "Heat early warning system",
    effect: "helps",
    categoryId: "service",
    hazardIds: ["extreme_heat"],
    description: "Alerts reach residents and health centres before heatwaves.",
    strength: "high",
  },
  {
    id: "parks_and_green_corridors",
    name: "Parks and green corridors",
    effect: "helps",
    categoryId: "physical_environmental",
    hazardIds: [],
    description: "Green areas lower temperatures and absorb heavy rain in some neighbourhoods.",
    strength: "medium",
  },
  {
    id: "a_dedicated_climate_team",
    name: "A dedicated climate team",
    effect: "helps",
    categoryId: "governmental",
    hazardIds: [],
    description: "The Climate Change Directorate leads climate work across departments.",
    strength: "high",
  },
  {
    id: "heat_shelters",
    name: "Heat shelters",
    effect: "helps",
    categoryId: "service",
    hazardIds: ["extreme_heat"],
    description: "Air-conditioned public buildings open as shelters during heatwaves.",
    strength: "medium",
  },
  {
    id: "informal_settlements_in_flood_prone_areas",
    name: "Informal settlements in flood-prone areas",
    effect: "holds",
    categoryId: "physical_environmental",
    hazardIds: ["river_flood"],
    description: "About 7% of residents live in informal settlements, many in low-lying areas.",
    strength: "high",
  },
  {
    id: "many_informal_jobs",
    name: "Many informal jobs",
    effect: "holds",
    categoryId: "socio_economic",
    hazardIds: [],
    description: "A third of workers are informal, with no sick pay or protection when hazards hit.",
    strength: "high",
  },
  {
    id: "no_dedicated_adaptation_budget",
    name: "No dedicated adaptation budget",
    effect: "holds",
    categoryId: "governmental",
    hazardIds: [],
    description: "There is no budget line for adaptation, so projects compete with other spending.",
    strength: "high",
  },
  {
    id: "old_drainage_network",
    name: "Old drainage network",
    effect: "holds",
    categoryId: "physical_environmental",
    hazardIds: ["pluvial_flood"],
    description: "Storm drains were built for less rain than falls today and overflow during heavy rain.",
    strength: "high",
  },
];

const riskSamples = [
  {
    id: "heat_illness_older_people",
    name: "Heat illness among older people",
    hazard: "extreme_heat",
    group: "older_people",
    sector: "",
    description:
      "Hospital visits among people over 65 rise during heatwaves, and heatwaves are expected to double by 2050.",
    today: "high",
  },
  {
    id: "flooding_informal_settlements",
    name: "River flooding of homes in informal settlements",
    hazard: "river_flood",
    group: "people_in_poverty",
    sector: "",
    description:
      "Many settlements sit in low-lying areas along the Lowmoor channel that flood often, and flooding is expected to increase.",
    today: "high",
  },
  {
    id: "lost_income_informal_workers",
    name: "Lost income for informal workers in heatwaves",
    hazard: "extreme_heat",
    group: "informal_workers",
    sector: "",
    description: "Outdoor informal workers lose working days during heatwaves, with no sick pay.",
    today: "medium",
  },
  {
    id: "heat_informal_settlements",
    name: "Heat in informal settlements",
    hazard: "extreme_heat",
    group: "people_in_poverty",
    sector: "",
    description: "Dense housing with little shade traps heat, and many households cannot afford cooling.",
    today: "high",
  },
  {
    id: "power_cuts_heatwaves",
    name: "Power cuts during heatwaves",
    hazard: "extreme_heat",
    group: "",
    sector: "energy",
    description:
      "Peak demand during heatwaves causes grid failures, which also stop water pumping and strain hospitals.",
    today: "medium",
  },
  {
    id: "transport_disruption_heavy_rain",
    name: "Transport disruption from heavy rain",
    hazard: "pluvial_flood",
    group: "",
    sector: "transport",
    description: "Heavy rain floods streets and underpasses, stopping buses and slowing traffic for hours.",
    today: "medium",
  },
];

/** Called only by the explicit sample-data button, never while rendering. */
export function prioritiesDemo(form: AssessmentForm) {
  const set = (key: string, value: unknown) => {
    if (!Object.hasOwn(form.answers, key)) form.set(key, value);
  };
  const rate = (key: string, value: string, reason: string) => {
    const current = form.levels[key];
    if (!current?.value)
      form.setLevel(key, {
        ...current,
        value,
        reason: current?.reason || reason,
        confidence: current?.confidence ?? "high",
      });
  };
  if (form.step === "d1") {
    const factors = [...form.adaptiveFactors];
    for (const sample of factorSamples) {
      if (
        factors.filter((f) => f.effect === sample.effect).length >= 4 ||
        factors.some((f) => f.id === sample.id)
      )
        continue;
      const { description: _description, strength: _strength, ...factor } = sample;
      void _description;
      void _strength;
      if (form.taxonomy.factorCategories.some((c) => c.id === factor.categoryId)) factors.push(factor);
    }
    if (factors.length !== form.adaptiveFactors.length) form.setFactors(factors);
    factors.forEach((factor) => {
      const sample = factorSamples.find((f) => f.id === factor.id);
      const description =
        sample?.description ??
        `${factor.name} ${factor.effect === "helps" ? "supports" : "limits"} the city’s capacity to prepare for and recover from climate hazards.`;
      set(`d1.${factor.id}.description`, description);
      rate(`d1.${factor.id}.strength`, sample?.strength ?? "medium", description);
    });
    return;
  }
  if (form.step !== "e1" && form.step !== "e2") return;
  const risks = [...form.keyRisks];
  for (const sample of riskSamples) {
    if (risks.length >= 5 || risks.some((r) => r.id === sample.id)) continue;
    if (!form.taxonomy.hazards.some((h) => h.id === sample.hazard)) continue;
    if (sample.group && !form.taxonomy.groupOptions.some((g) => g.id === sample.group)) continue;
    if (
      sample.sector &&
      !form.taxonomy.keySectors.some((s) => s.subSectors.some((sub) => sub.id === sample.sector))
    )
      continue;
    const base = `${sample.group ? "c11" : "c12"}.${sample.hazard}.${sample.group || sample.sector}.impact`;
    const risk: Risk = {
      id: sample.id,
      name: sample.name,
      hazardId: sample.hazard,
      groupIds: sample.group ? [sample.group] : [],
      sectorIds: sample.sector ? [sample.sector] : [],
      basisCells: [base],
      cascading: sample.id === "flooding_informal_settlements",
      linkedRiskIds: [],
    };
    risks.push(risk);
  }
  if (risks.length !== form.keyRisks.length) form.setRisks(risks);
  risks.forEach((risk) => {
    const sample = riskSamples.find((r) => r.id === risk.id);
    const description =
      sample?.description ?? `${risk.name} affects the city’s residents or services during climate hazards.`;
    set(`e1.${risk.id}.description`, description);
    set(
      `e1.${risk.id}.why_today`,
      `${description} This matches the ${sample?.today ?? "medium"} level today.`,
    );
    set(
      `e1.${risk.id}.why_2050`,
      "More frequent or intense climate hazards could increase the disruption by 2050. Adaptation measures will need to keep pace.",
    );
    rate(`e1.${risk.id}.today`, sample?.today ?? "medium", description);
    rate(
      `e1.${risk.id}.in_2050`,
      "high",
      "Climate hazards are expected to increase by 2050, affecting more residents and services.",
    );
    if (form.step === "e2") set(`e2.${risk.id}.why_it_matters`, description);
  });
  if (form.step === "e2") {
    const ids = [...new Set(form.priorityRiskIds.filter((id) => risks.some((r) => r.id === id)))];
    for (const risk of risks) if (ids.length < 5 && !ids.includes(risk.id)) ids.push(risk.id);
    form.setPriorities(ids);
    set(
      "e2.riverton_city.progress_tracking",
      "The Climate Change Directorate reviews priority risks every year and after major events, and reports progress in the Climate Action Plan update.",
    );
  }
}
