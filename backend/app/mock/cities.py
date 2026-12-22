"""What the mock knows about a city. Only Riverton has sample data; any other city starts empty."""

import re

from app.mock.fixtures.loader import load_fixture

SAMPLE_CITY = "riverton"
UNKNOWN_CITY = {"name": None, "boundary": None, "population": None, "providedSources": []}
UNKNOWN_AREAS = [
    {"id": "city", "label": "City", "scope": "city"},
    {"id": "wider_area", "label": "Wider area", "scope": "wider"},
]


def has_samples(city: str) -> bool:
    return city == SAMPLE_CITY


def city_profile(city: str) -> dict:
    return load_fixture("city") if has_samples(city) else UNKNOWN_CITY


def taxonomy_for(city: str) -> dict:
    """The pick lists. Riverton's own areas and the people who could help are not shown elsewhere."""
    taxonomy = load_fixture("taxonomy")
    if has_samples(city):
        return taxonomy
    sources = [{**source, "helper": department(source["helper"])} for source in taxonomy["essentialSources"]]
    return {**taxonomy, "areas": UNKNOWN_AREAS, "essentialSources": sources}


def department(helper: str) -> str:
    """`Ava Patel (Health dpt.)` without the name."""
    found = re.search(r"\((.+)\)", helper)
    return found[1] if found else "City administration"


def area_id(city: str) -> str:
    """The `{area}` in answer keys such as `a1.{area}.description`."""
    return next(area["id"] for area in taxonomy_for(city)["areas"] if area["scope"] == "city")
