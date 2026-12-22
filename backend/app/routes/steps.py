"""Step routes: suggestions, answers, levels and risks."""

import re
from typing import Annotated

from fastapi import APIRouter, Depends, HTTPException, Query, Response

from app.contract.steps import (
    STEPS,
    AdaptiveFactor,
    Answer,
    KeyRisk,
    LevelSet,
    PriorityRisks,
    Step,
    Suggestions,
)
from app.mock.cities import has_samples
from app.mock.fixtures.loader import load_fixture
from app.mock.scenarios import Scenario, scenario
from app.mock.store import store
from app.routes.assessment import EditableId, OwnedCrva, OwnedId, allows_ai
from app.suggestions import suggestions_for

router = APIRouter(tags=["steps"])

StepQuery = Annotated[Step, Query()]


def for_step(stored: dict, step: Step | None) -> dict:
    if step is None:
        return stored
    return {key: value for key, value in stored.items() if key.startswith(f"{step}.")}


def check_key_step(key: str, step: str) -> None:
    """Raise 422 unless the key belongs to the step (`{step}.…`)."""
    if not key.startswith(f"{step}."):
        raise HTTPException(status_code=422, detail=f"Key {key!r} does not belong to step {step!r}")


IMPACT_KEY = re.compile(r"^c[12][12]\.[a-z0-9_]+(\.[a-z0-9_]+)+\.impact$")


def check_known(kind: str, ids, known: set[str]) -> None:
    """Raise 422 listing the ids that are not in `known`."""
    unknown = sorted(set(ids) - known)
    if unknown:
        raise HTTPException(status_code=422, detail=f"Unknown {kind} ids: {unknown}")


def check_hazards(ids) -> None:
    check_known("hazard", ids, {h["id"] for h in load_fixture("taxonomy")["hazards"]})


def check_unique_ids(items: list) -> None:
    """Raise 422 when two list items share an id."""
    ids = [i.id for i in items]
    if len(set(ids)) != len(ids):
        raise HTTPException(status_code=422, detail="List item ids must be unique")


@router.get("/crva/{crva_id}/suggestions", response_model=Suggestions)
async def get_suggestions(crva: OwnedCrva, step: StepQuery, sc: Scenario = Depends(scenario)) -> dict:
    if not allows_ai(crva) or not has_samples(crva["city_id"]):
        return {"step": step, "items": []}
    return {"step": step, "items": suggestions_for(crva["id"], step, sc)}


@router.get("/crva/{crva_id}/answers", response_model=dict[str, Answer])
async def get_answers(crva_id: OwnedId, step: Annotated[Step | None, Query()] = None) -> dict:
    return for_step(store.answers.get(crva_id, {}), step)


@router.put("/crva/{crva_id}/answers", response_model=dict[str, Answer])
async def put_answers(crva_id: EditableId, step: StepQuery, body: dict[str, Answer]) -> dict:
    for key in body:
        check_key_step(key, step)
    stored = store.answers.setdefault(crva_id, {})
    stored.update(body)
    return for_step(stored, step)


@router.get("/crva/{crva_id}/levels", response_model=dict[str, LevelSet])
async def get_levels(crva_id: OwnedId, step: Annotated[Step | None, Query()] = None) -> dict:
    return for_step(store.levels.get(crva_id, {}), step)


def check_level_key(key: str) -> None:
    if key.split(".", 1)[0] not in STEPS or "." not in key:
        raise HTTPException(status_code=422, detail=f"Key {key!r} has no valid step")


@router.put("/crva/{crva_id}/levels/{key}", response_model=LevelSet)
async def put_level(crva_id: EditableId, key: str, body: LevelSet) -> LevelSet:
    check_level_key(key)
    level_ids = {level["id"] for level in load_fixture("taxonomy")["levels"]}
    if body.value != "N/A" and body.value not in level_ids:
        raise HTTPException(status_code=422, detail=f"Unknown level {body.value!r}")
    store.levels.setdefault(crva_id, {})[key] = body
    return body


@router.delete("/crva/{crva_id}/levels/{key}", status_code=204)
async def delete_level(crva_id: EditableId, key: str) -> Response:
    """Clear a level the city no longer stands by. Also `204` when it was not set."""
    check_level_key(key)
    store.levels.get(crva_id, {}).pop(key, None)
    return Response(status_code=204)


def forget(crva_id: str, before: list, after: list, *steps: str) -> None:
    """Drop the answers and levels of list items the city removed."""
    removed = {item.id for item in before} - {item.id for item in after}
    prefixes = tuple(f"{step}.{item}." for step in steps for item in removed)
    for saved in (store.answers.get(crva_id, {}), store.levels.get(crva_id, {})):
        for key in [key for key in saved if key.startswith(prefixes)]:
            del saved[key]


@router.get("/crva/{crva_id}/key-risks", response_model=list[KeyRisk])
async def get_key_risks(crva_id: OwnedId) -> list[KeyRisk]:
    return store.risks.get(crva_id, {}).get("key", [])


@router.put("/crva/{crva_id}/key-risks", response_model=list[KeyRisk])
async def put_key_risks(crva_id: EditableId, body: list[KeyRisk]) -> list[KeyRisk]:
    """Replace the E1 list. A removed risk takes its E1 and E2 answers, levels and rank with it."""
    check_unique_ids(body)
    check_hazards(r.hazard_id for r in body)
    taxonomy = load_fixture("taxonomy")
    check_known(
        "sector",
        (i for r in body for i in r.sector_ids),
        {s["id"] for k in taxonomy["keySectors"] for s in k["subSectors"]},
    )
    check_known("group", (i for r in body for i in r.group_ids), {g["id"] for g in taxonomy["groupOptions"]})
    ids = {r.id for r in body}
    check_known("linked risk", (i for r in body for i in r.linked_risk_ids), ids)
    if any(r.id in r.linked_risk_ids for r in body):
        raise HTTPException(status_code=422, detail="A key risk cannot link to itself")
    bad = [c for r in body for c in r.basis_cells if not IMPACT_KEY.match(c)]
    if bad:
        raise HTTPException(status_code=422, detail=f"basisCells must be C impact level keys: {bad}")
    risks = store.risks.setdefault(crva_id, {})
    forget(crva_id, risks.get("key", []), body, "e1", "e2")
    risks["key"] = body
    risks["priority"] = [i for i in risks.get("priority", []) if i in ids]
    return body


@router.get("/crva/{crva_id}/priority-risks", response_model=PriorityRisks)
async def get_priority_risks(crva_id: OwnedId) -> dict:
    return {"ids": store.risks.get(crva_id, {}).get("priority", [])}


@router.put("/crva/{crva_id}/priority-risks", response_model=PriorityRisks)
async def put_priority_risks(crva_id: EditableId, body: PriorityRisks) -> PriorityRisks:
    risks = store.risks.setdefault(crva_id, {})
    if len(set(body.ids)) != len(body.ids):
        raise HTTPException(status_code=422, detail="Priority risk ids must be unique")
    known = {r.id for r in risks.get("key", [])}
    unknown = [i for i in body.ids if i not in known]
    if unknown:
        raise HTTPException(status_code=422, detail=f"Not key risks of this CRVA: {unknown}")
    risks["priority"] = body.ids
    return body


@router.get("/crva/{crva_id}/adaptive-factors", response_model=list[AdaptiveFactor])
async def get_adaptive_factors(crva_id: OwnedId) -> list[AdaptiveFactor]:
    return store.risks.get(crva_id, {}).get("factors", [])


@router.put("/crva/{crva_id}/adaptive-factors", response_model=list[AdaptiveFactor])
async def put_adaptive_factors(crva_id: EditableId, body: list[AdaptiveFactor]) -> list[AdaptiveFactor]:
    """Replace the D1 list. A removed factor takes its answer and level with it."""
    check_unique_ids(body)
    check_hazards(h for f in body for h in f.hazard_ids)
    categories = {c["id"] for c in load_fixture("taxonomy")["factorCategories"]}
    check_known("factor category", (f.category_id for f in body), categories)
    risks = store.risks.setdefault(crva_id, {})
    forget(crva_id, risks.get("factors", []), body, "d1")
    risks["factors"] = body
    return body
