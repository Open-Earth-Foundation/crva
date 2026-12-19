"""Reference routes: the pick lists and the field keys every step uses."""

from typing import Annotated

from fastapi import APIRouter, Depends, Query

from app.contract.reference import Taxonomy
from app.contract.steps import Step, StepField
from app.deps import city_id, require_bearer
from app.mock.fixtures.loader import load_fixture
from app.mock.scenarios import Scenario, scenario, simulate_latency

router = APIRouter(tags=["reference"], dependencies=[Depends(require_bearer), Depends(city_id)])


@router.get("/crva/taxonomy", response_model=Taxonomy)
async def get_taxonomy(sc: Scenario = Depends(scenario)) -> dict:
    await simulate_latency(sc)
    return load_fixture("taxonomy")


# The order here is also the display order of the field catalog.
FIELDS = {
    "a1.{area}": "ipcc_terms boundary description",
    "a21.{area}": "natural_features location",
    "a22.{area}": "age_profile gender life_expectancy over_65_share_2050 population_2050",
    "a23.{area}": "food_insecurity future higher_education informal_settlements informal_work livelihoods median_household_income poverty profile unemployment",
    "a24.{area}": "key_sectors sector_growth",
    "a24.{subSector}": "description key_assets",
    "a25.{area}": "vulnerable_groups groups_vs_risk_areas",
    "a25.{group}": "description location size",
    "b11.{area}": "data_period historic_trends rainfall_year seasons temperature_average temperature_highest temperature_hottest_month trend_baseline wettest_day wettest_months",
    "b12.{area}": "hazards hazard_change hazard_maps hazard_season local_stories",
    "b12.{hazard}": "description frequency intensity likelihood",
    "b21.{area}": "scenarios models_and_method very_hot_days_today",
    "b21.{scenario}": "heavy_rain_days rainfall_biggest_change rainfall_change temperature_biggest_change temperature_change very_hot_days",
    "b22.{area}": "hazards cascading_hazards hazard_season high_scenario risk_zones",
    "b22.{scenario}.{hazard}": "frequency intensity likelihood timescale",
    "c11.{hazard}.{group}": "description impact",
    "c12.{hazard}.{subSector}": "description impact",
    "c12.{subSector}": "cost days_lost economy_share jobs people_affected sector_links",
    "c13.{area}": "affected_areas",
    "c21.{scenario}.{hazard}.{group}": "description impact",
    "c22.{scenario}.{hazard}.{subSector}": "description impact",
    "c23.{scenario}": "affected_areas affected_areas_note",
    "d1.{area}": "factors",
    "d1.{factor}": "description strength",
    "e1.{area}": "key_risks",
    "e1.{keyRisk}": "cascading_description description in_2050 today why_2050 why_today",
    "e2.{area}": "progress_tracking",
    "e2.{keyRisk}": "why_it_matters",
}
LABELS = {
    "ipcc_terms": "IPCC terms",
    "factors": "What helps and what holds the city back",
    "in_2050": "Level in 2050",
    "today": "Level today",
    "why_2050": "Why this level in 2050",
    "why_today": "Why this level today",
}
LISTS = {
    "ipcc_terms",
    "natural_features",
    "key_sectors",
    "vulnerable_groups",
    "hazards",
    "scenarios",
    "affected_areas",
    "factors",
    "key_risks",
}
LEVELS = {"frequency", "intensity", "likelihood", "impact", "strength", "in_2050", "today"}


@router.get("/crva/fields", response_model=list[StepField])
async def get_fields(
    step: Annotated[Step | None, Query()] = None, sc: Scenario = Depends(scenario)
) -> list[dict]:
    """The answer and level keys of each step, so no client keys a field by its label."""
    await simulate_latency(sc)
    fields = []
    for prefix, names in FIELDS.items():
        owner = prefix.split(".", 1)[0]
        if step is not None and owner != step:
            continue
        for name in names.split():
            kind = "list" if name in LISTS else "level" if name in LEVELS else "field"
            label = LABELS.get(name, name.replace("_", " ").capitalize())
            fields.append({"step": owner, "key": f"{prefix}.{name}", "kind": kind, "label": label})
    return fields
