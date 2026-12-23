"""Reference contract: the pick lists and what OEF already knows about the city."""

from typing import Literal

from pydantic import Field

from app.contract.base import ApiModel


class TaxonomyItem(ApiModel):
    """A pick-list entry. Answer, level and suggestion keys use `id`."""

    id: str
    label: str


class KeySector(TaxonomyItem):
    sub_sectors: list[TaxonomyItem]


class LevelItem(TaxonomyItem):
    description: str


class ScenarioItem(TaxonomyItem):
    required: bool


class AreaItem(TaxonomyItem):
    """An area a source can cover. The one with scope `city` is the `{area}` of answer keys."""

    scope: Literal["city", "wider"]


class LicenceItem(TaxonomyItem):
    shareable: bool


class EssentialSource(ApiModel):
    """One of the 13 essential sources on the coverage checklist."""

    n: int
    name: str
    usual_names: list[str]
    helper: str


class Taxonomy(ApiModel):
    hazards: list[TaxonomyItem]
    key_sectors: list[KeySector]
    group_options: list[TaxonomyItem]
    ipcc_terms: list[TaxonomyItem]
    levels: list[LevelItem]
    timescales: list[TaxonomyItem]
    scenarios: list[ScenarioItem]
    areas: list[AreaItem]
    languages: list[TaxonomyItem]
    licences: list[LicenceItem]
    feature_types: list[TaxonomyItem]
    feature_effects: list[TaxonomyItem]
    factor_categories: list[TaxonomyItem]
    essential_sources: list[EssentialSource]


class CityPopulation(ApiModel):
    value: int
    year: int | None = None


class ProvidedSource(ApiModel):
    """An essential source OEF supplies, so the city does not upload it."""

    n: int = Field(ge=1, le=13)
    title: str
    publisher: str | None = None
    year: int | None = None


class CityProfile(ApiModel):
    """What OEF already knows about the city. `null` means not provided: never guess a value."""

    name: str | None
    boundary: str | None = Field(
        description="A description of the official area, which the city can use as its A1 answer."
    )
    population: CityPopulation | None
    provided_sources: list[ProvidedSource]
