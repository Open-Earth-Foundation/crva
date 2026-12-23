"""Assessment contract: the CRVA itself, as listed on the hub."""

from datetime import datetime
from typing import Literal

from pydantic import ConfigDict, Field

from app.contract.base import ApiModel, example
from app.contract.steps import Step

Mode = Literal["clima", "manual"]
CrvaStatus = Literal["draft", "generated", "ready_to_report"]


class Crva(ApiModel):
    """One assessment of one city."""

    id: str
    city_id: str
    title: str
    status: CrvaStatus
    mode: Mode
    ai_consent: bool
    part_progress: dict[str, int] = Field(
        description="Percent of required steps done per part letter A to E, computed from the saved answers."
    )
    changed_since_version: list[Literal["answers", "sources"]] = Field(
        description="What was saved after the latest version was generated. Ready to Report needs it empty."
    )
    resume_step: Step | None
    created_at: datetime


class CrvaCreate(ApiModel):
    """Body of POST /crva. The X-City-Id header wins over `cityId`."""

    model_config = example("CrvaCreate")

    city_id: str
    title: str = Field(min_length=1)
    mode: Mode
    ai_consent: bool


class CrvaPatch(ApiModel):
    """Body of PATCH /crva/{id}: only the fields sent change.

    Any other field is a 422. `status` moves only through POST /crva/{id}/generate
    and POST /crva/{id}/ready-to-report.
    """

    model_config = ConfigDict(extra="forbid")

    title: str | None = Field(default=None, min_length=1)
    resume_step: Step | None = None
