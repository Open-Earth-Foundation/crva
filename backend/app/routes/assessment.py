"""Assessment routes: create, list, read, update and delete a city's CRVAs."""

from datetime import UTC, datetime
from typing import Annotated
from uuid import uuid4

from fastapi import APIRouter, Depends, HTTPException, Response

from app.completeness import Assessment, part_progress
from app.contract.assessment import Crva, CrvaCreate, CrvaPatch
from app.contract.steps import TermsSave
from app.deps import city_id
from app.mock.cities import area_id, taxonomy_for
from app.mock.store import store

router = APIRouter(tags=["assessment"])


def get_owned_crva(crva_id: str, city: str = Depends(city_id)) -> dict:
    """Return the stored CRVA, or raise 404 if it is unknown or another city's."""
    crva = store.crvas.get(crva_id)
    if crva is None or crva["city_id"] != city:
        raise HTTPException(status_code=404, detail="CRVA not found")
    return crva


def owned_id(crva: dict = Depends(get_owned_crva)) -> str:
    return crva["id"]


def require_editable(crva: dict) -> None:
    if crva["status"] == "ready_to_report":
        raise HTTPException(status_code=409, detail="CRVA is ready to report and can no longer change")


def editable_crva(crva: dict = Depends(get_owned_crva)) -> dict:
    """The stored CRVA for a write: 409 once it is Ready to Report."""
    require_editable(crva)
    return crva


def editable_id(crva: dict = Depends(editable_crva)) -> str:
    return crva["id"]


OwnedId = Annotated[str, Depends(owned_id)]
OwnedCrva = Annotated[dict, Depends(get_owned_crva)]
EditableId = Annotated[str, Depends(editable_id)]
EditableCrva = Annotated[dict, Depends(editable_crva)]


def allows_ai(crva: dict) -> bool:
    return crva["mode"] == "clima" and crva["ai_consent"]


def saved_inputs(crva_id: str) -> dict:
    """Everything the city filled in, under the names a version bundle uses."""
    risks = store.risks.get(crva_id, {})
    return {
        "answers": store.answers.get(crva_id, {}),
        "levels": store.levels.get(crva_id, {}),
        "key_risks": risks.get("key", []),
        "priority_risk_ids": risks.get("priority", []),
        "adaptive_factors": risks.get("factors", []),
        "terms": store.terms.get(crva_id, TermsSave(mappings=[], confirmed=False)),
    }


def assess(crva: dict, inputs: dict) -> Assessment:
    city = crva["city_id"]
    return Assessment(**inputs, taxonomy=taxonomy_for(city), area=area_id(city), assisted=allows_ai(crva))


def source_state(crva_id: str) -> dict:
    """What makes a source the same: its file, version and details, not its extraction progress."""
    return {
        doc["document_id"]: {**doc, "details": {**doc["details"], "covers": sorted(doc["details"]["covers"])}}
        for doc in store.documents.values()
        if doc["crva_id"] == crva_id
    }


def changed_since_version(crva: dict) -> list[str]:
    versions = store.versions.get(crva["id"])
    if not versions:
        return []
    latest, inputs = versions[-1], saved_inputs(crva["id"])
    answers = crva["title"] != latest["crva"]["title"] or any(latest[k] != inputs[k] for k in inputs)
    sources = latest["source_state"] != source_state(crva["id"])
    return ["answers"] * answers + ["sources"] * sources


def present(crva: dict) -> dict:
    """The CRVA as the contract shows it, with what the service works out from the saved data."""
    return {
        **crva,
        "part_progress": part_progress(assess(crva, saved_inputs(crva["id"]))),
        "changed_since_version": changed_since_version(crva),
    }


@router.get("/crva", response_model=list[Crva])
async def list_crvas(city: str = Depends(city_id)) -> list[dict]:
    return [present(c) for c in store.crvas.values() if c["city_id"] == city]


@router.post("/crva", response_model=Crva, status_code=201)
async def create_crva(body: CrvaCreate, city: str = Depends(city_id)) -> dict:
    crva = {
        **body.model_dump(),
        "id": str(uuid4()),
        "city_id": city,
        "status": "draft",
        "resume_step": None,
        "created_at": datetime.now(UTC),
    }
    store.crvas[crva["id"]] = crva
    return present(crva)


@router.get("/crva/{crva_id}", response_model=Crva)
async def get_crva(crva: OwnedCrva) -> dict:
    return present(crva)


@router.patch("/crva/{crva_id}", response_model=Crva)
async def update_crva(crva: EditableCrva, body: CrvaPatch) -> dict:
    changes = body.model_dump(exclude_unset=True)
    if changes.get("title", "") is None:
        del changes["title"]
    crva.update(changes)
    return present(crva)


@router.delete("/crva/{crva_id}", status_code=204)
async def delete_crva(crva: OwnedCrva) -> Response:
    """Delete a CRVA. Only a `draft` can be deleted; any other status is `409`."""
    if crva["status"] != "draft":
        raise HTTPException(
            status_code=409, detail=f"Only a draft CRVA can be deleted (status is {crva['status']!r})"
        )
    store.delete_crva(crva["id"])
    return Response(status_code=204)
