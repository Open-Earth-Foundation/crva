"""When a CRVA is complete: every required step filled in and its core answers confirmed.

`backend/domain/*-progress.ts` shows the same rules in the app while the city types.
This module decides. Both run `contracts/completeness-cases.json`, so they cannot drift.
"""

import re
from dataclasses import dataclass
from datetime import UTC, datetime
from typing import Any

from app.contract.steps import STEPS, AdaptiveFactor, Answer, KeyRisk, LevelSet, TermsSave

PARTS: dict[str, tuple[str, ...]] = {
    part: tuple(s for s in STEPS if s[0] == part.lower()) for part in ("A", "B", "C", "D", "E")
}
OPTIONAL = {"a21", "a23", "b11", "b21", "c13", "c23"}
REQUIRED = tuple(step for step in STEPS if step not in OPTIONAL)
AGE_BANDS = ("0–14", "15–29", "30–44", "45–64", "65+")
MIN_FACTORS = 4  # of each kind: enabling and inhibiting
MIN_PRIORITIES = 5


def text(value: Any) -> str:
    return value.strip() if isinstance(value, str) else ""


def records(value: Any) -> list[dict]:
    return [item for item in value if isinstance(item, dict)] if isinstance(value, list) else []


def strings(value: Any) -> list[str]:
    return [item for item in value if isinstance(item, str)] if isinstance(value, list) else []


def record(value: Any) -> dict:
    return value if isinstance(value, dict) else {}


def entered(value: Any) -> bool:
    if isinstance(value, dict):
        return any(entered(item) for item in value.values())
    if isinstance(value, list):
        return any(entered(item) for item in value)
    return bool(value.strip()) if isinstance(value, str) else value is not None


def meaningful(value: Any) -> bool:
    return any(meaningful(item) for item in value) if isinstance(value, list) else bool(text(value))


def figure(value: Any) -> tuple[float, bool] | None:
    """A number the city typed, and whether it was a "less than" such as the census's <1."""
    if isinstance(value, bool) or not isinstance(value, str | int | float):
        return None
    match = re.fullmatch(r"(<\s*)?([0-9]+(?:\.[0-9]+)?)", str(value).strip())
    return (float(match[2]), bool(match[1])) if match else None


def is_year(value: Any) -> bool:
    number = figure(value)
    return (
        number is not None
        and not number[1]
        and number[0].is_integer()
        and 1000 <= number[0] <= datetime.now(UTC).year
    )


def is_life_expectancy(value: Any) -> bool:
    number = figure(value)
    return number is not None and not number[1] and 0 < number[0] <= 130


def percentages_add_up(values: list) -> bool:
    """About 100 in total, allowing rounded shares and "less than" figures."""
    numbers = [figure(value) for value in values]
    if any(n is None or n[0] > 100 or (n[1] and n[0] == 0) for n in numbers):
        return False
    lower = sum(0 if less_than else number for number, less_than in numbers)
    return lower <= 101 and sum(number for number, _ in numbers) >= 99


@dataclass(frozen=True)
class Assessment:
    """Everything the city saved, live or frozen in a version."""

    answers: dict[str, Answer]
    levels: dict[str, LevelSet]
    terms: TermsSave
    adaptive_factors: list[AdaptiveFactor]
    key_risks: list[KeyRisk]
    priority_risk_ids: list[str]
    taxonomy: dict
    area: str
    assisted: bool

    def value(self, key: str) -> Any:
        answer = self.answers.get(key)
        return answer.value if answer else None

    def text(self, key: str) -> str:
        return text(self.value(key))

    def rated(self, key: str) -> bool:
        level = self.levels.get(key)
        return level is not None and (level.value != "N/A" or bool(text(level.na_reason)))

    def not_applicable(self, key: str) -> bool:
        level = self.levels.get(key)
        return level is not None and level.value == "N/A"

    def reason(self, key: str) -> str:
        level = self.levels.get(key)
        return text(level.reason) if level else ""

    def hazards(self, future: bool = False) -> list[str]:
        future_key = f"b22.{self.area}.hazards"
        return strings(
            self.value(future_key if future and future_key in self.answers else f"b12.{self.area}.hazards")
        )

    def key_sectors(self) -> list[dict]:
        return records(self.value(f"a24.{self.area}.key_sectors"))

    def sectors(self) -> list[str]:
        return list(
            dict.fromkeys(s for sector in self.key_sectors() for s in strings(sector.get("subSectors")))
        )

    def groups(self) -> list[str]:
        return strings(self.value(f"a25.{self.area}.vulnerable_groups"))

    def receptors(self, step: str) -> list[str]:
        return self.sectors() if step.endswith("2") else self.groups()


def population_complete(crva: Assessment) -> bool:
    gender, age, life = (
        record(crva.value(f"a22.{crva.area}.{name}")) for name in ("gender", "age_profile", "life_expectancy")
    )
    other = gender.get("otherOrNotReported")
    average = life.get("average")
    bands = {band.get("band"): band.get("percent") for band in reversed(records(age.get("bands")))}
    return (
        all(is_year(item.get("year")) for item in (gender, age, life))
        and all(
            is_life_expectancy(value)
            for value in (life.get("women"), life.get("men"), *([average] if entered(average) else []))
        )
        and percentages_add_up([gender.get("women"), gender.get("men"), *([other] if entered(other) else [])])
        and percentages_add_up([bands.get(band) for band in AGE_BANDS])
    )


def sectors_complete(crva: Assessment) -> bool:
    known = {s["id"]: {sub["id"] for sub in s["subSectors"]} for s in crva.taxonomy["keySectors"]}
    chosen = crva.key_sectors()
    return bool(chosen) and all(
        (subs := strings(sector.get("subSectors")))
        and set(subs) <= known.get(sector.get("keySector"), set())
        and any(
            meaningful(crva.value(f"a24.{sub}.description"))
            and meaningful(crva.value(f"a24.{sub}.key_assets"))
            for sub in subs
        )
        for sector in chosen
    )


def hazards_complete(crva: Assessment, step: str) -> bool:
    future = step == "b22"
    hazards = crva.hazards(future)
    return bool(hazards) and all(
        all(crva.rated(f"{base}.{name}") for name in ("likelihood", "frequency", "intensity"))
        and entered(crva.value(f"{base}.timescale" if future else f"{base}.description"))
        for base in (f"{step}.{'medium.' if future else ''}{hazard}" for hazard in hazards)
    )


def impacts_complete(crva: Assessment, step: str) -> bool:
    future = step.startswith("c2")
    cells = [
        f"{step}.{'medium.' if future else ''}{hazard}.{receptor}"
        for hazard in crva.hazards(future)
        for receptor in crva.receptors(step)
    ]
    if not cells or not all(crva.rated(f"{cell}.impact") for cell in cells):
        return False
    if not crva.text(f"{step}.{'medium' if future else crva.area}.summary"):
        return False
    return (
        crva.assisted
        or future
        or all(
            crva.not_applicable(f"{cell}.impact")
            or crva.text(f"{cell}.description")
            or crva.reason(f"{cell}.impact")
            for cell in cells
        )
    )


def factors_complete(crva: Assessment) -> bool:
    return all(
        len(factors) >= MIN_FACTORS
        and all(
            text(factor.name)
            and crva.rated(key := f"d1.{factor.id}.strength")
            and (crva.not_applicable(key) or crva.text(f"d1.{factor.id}.description") or crva.reason(key))
            for factor in factors
        )
        for factors in (
            [f for f in crva.adaptive_factors if f.effect == effect] for effect in ("helps", "holds")
        )
    )


def risk_links_exist(crva: Assessment, risk: KeyRisk) -> bool:
    """The risk's hazard, groups and sectors are still selected in parts A and B."""
    groups = crva.groups()
    mapped = {
        item.get("commonGroupId")
        for item in records(crva.value(f"e1.{risk.id}.custom_group_mappings"))
        if item.get("customGroupId") in groups
    }
    return (
        risk.hazard_id in {*crva.hazards(), *crva.hazards(future=True)}
        and set(risk.group_ids) <= {*groups, *mapped}
        and set(risk.sector_ids) <= set(crva.sectors())
    )


def risks_complete(crva: Assessment) -> bool:
    return bool(crva.key_risks) and all(
        text(risk.name)
        and risk_links_exist(crva, risk)
        and crva.text(f"e1.{risk.id}.description")
        and crva.rated(f"e1.{risk.id}.today")
        and crva.rated(f"e1.{risk.id}.in_2050")
        for risk in crva.key_risks
    )


def step_complete(crva: Assessment, step: str) -> bool:
    if step == "a1":
        return (
            crva.terms.confirmed
            and all(mapping.ipcc_term for mapping in crva.terms.mappings)
            and bool(crva.text(f"a1.{crva.area}.description"))
        )
    if step == "a22":
        return population_complete(crva)
    if step == "a24":
        return sectors_complete(crva)
    if step == "a25":
        groups = crva.groups()
        return bool(groups) and all(
            meaningful(crva.value(f"a25.{group}.{name}"))
            for group in groups
            for name in ("description", "location")
        )
    if step in ("b12", "b22"):
        return hazards_complete(crva, step)
    if step == "d1":
        return factors_complete(crva)
    if step == "e1":
        return risks_complete(crva)
    if step == "e2":
        known = {risk.id for risk in crva.key_risks}
        ranked = [risk for risk in dict.fromkeys(crva.priority_risk_ids) if risk in known]
        return len(ranked) >= MIN_PRIORITIES and all(
            crva.text(f"e2.{risk}.why_it_matters") for risk in ranked
        )
    return impacts_complete(crva, step)


def is_core(crva: Assessment, key: str) -> bool:
    """Whether the report depends on this answer. Optional answers, and answers about a
    hazard, group, sector, factor or risk that was removed, never block reporting."""
    step, *path = key.split(".")
    if step not in REQUIRED or len(path) < 2:
        return False
    item, field = path[0], path[-1]
    if step == "a1":
        return field in ("boundary", "description", "ipcc_terms")
    if step == "a22":
        return field in ("gender", "age_profile", "life_expectancy")
    if step == "a24":
        return field == "key_sectors" or (field in ("description", "key_assets") and item in crva.sectors())
    if step == "a25":
        return field == "vulnerable_groups" or (
            field in ("description", "size", "location") and item in crva.groups()
        )
    if step in ("b12", "b22"):
        if field == "hazards":
            return True
        future = step == "b22"
        if (future and item != "medium") or path[-2] not in crva.hazards(future):
            return False
        if field.endswith("_reason"):
            return not crva.not_applicable(key.removesuffix("_reason"))
        return field in ("description", "timescale")
    if step.startswith("c"):
        future = step.startswith("c2")
        if field == "summary":
            return not future or item == "medium"
        return (
            not future
            and field == "description"
            and len(path) == 3
            and not crva.not_applicable(f"{step}.{path[0]}.{path[1]}.impact")
            and path[0] in crva.hazards()
            and path[1] in crva.receptors(step)
        )
    if step == "d1":
        return field == "factors" or (
            field == "description"
            and item in {factor.id for factor in crva.adaptive_factors}
            and not crva.not_applicable(f"d1.{item}.strength")
        )
    if step == "e1":
        if field == "key_risks":
            return True
        risk = next((risk for risk in crva.key_risks if risk.id == item), None)
        return risk is not None and (
            field == "description"
            or (field == "why_today" and not crva.not_applicable(f"e1.{item}.today"))
            or (field == "why_2050" and not crva.not_applicable(f"e1.{item}.in_2050"))
            or (field == "cascading_description" and risk.cascading)
        )
    return field == "why_it_matters" and item in crva.priority_risk_ids


def missing_steps(crva: Assessment) -> list[str]:
    return [step for step in REQUIRED if not step_complete(crva, step)]


def unconfirmed_answers(crva: Assessment) -> list[str]:
    return sorted(key for key, answer in crva.answers.items() if not answer.confirmed and is_core(crva, key))


def part_progress(crva: Assessment) -> dict[str, int]:
    """Percent of required steps done, per part letter."""
    missing = set(missing_steps(crva))
    core = {part: [step for step in steps if step in REQUIRED] for part, steps in PARTS.items()}
    return {
        part: round(100 * sum(step not in missing for step in steps) / len(steps))
        for part, steps in core.items()
    }
