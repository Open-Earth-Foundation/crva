"""Coverage routes: validate uploaded documents against the 13 essential sources."""

from fastapi import APIRouter, Depends

from app.contract.coverage import SourceCoverage, SourceRequest, ValidationAccepted
from app.mock.cities import city_profile, has_samples
from app.mock.fixtures.loader import load_fixture
from app.mock.scenarios import Scenario, run_status, scenario, step_seconds
from app.mock.store import store
from app.routes.assessment import EditableId, OwnedId

router = APIRouter(tags=["coverage"])


def coverage_state(crva_id: str) -> dict:
    """The CRVA's validation state, created idle on first use."""
    return store.coverage.setdefault(crva_id, {"started_at": None, "scenario": "happy", "requested": set()})


def reset_validation(crva_id: str) -> None:
    """Return the CRVA's validation to idle, keeping its source requests."""
    if crva_id in store.coverage:
        store.coverage[crva_id]["started_at"] = None


def validation_status(state: dict) -> str:
    """idle, running or completed, computed once from the validate call's age."""
    if state["started_at"] is None:
        return "idle"
    elapsed = store.now() - state["started_at"]
    status = run_status(elapsed, step_seconds(state["scenario"]), state["scenario"])
    return "completed" if status in ("completed", "failed") else "running"


def check_results(crva_id: str) -> dict[int, dict]:
    """What the check finds per essential source: sample results for Riverton, and
    for any other city what its documents say they cover."""
    if has_samples(store.crvas[crva_id]["city_id"]):
        return {row["n"]: row for row in load_fixture("sources")["coverage"]}
    documents = [doc for doc in store.documents.values() if doc["crva_id"] == crva_id]
    results = {}
    for source in load_fixture("taxonomy")["essentialSources"]:
        matched = [doc["document_id"] for doc in documents if source["n"] in doc["details"]["covers"]]
        status = "covered" if matched else "pending"
        results[source["n"]] = {"status": status, "matchedDocs": matched, "notFoundIn": []}
    return results


def build_coverage(crva_id: str) -> dict:
    """The checklist as it stands now."""
    state = coverage_state(crva_id)
    validation = validation_status(state)
    file_ids = store.document_ids(crva_id)
    provided = {s["n"] for s in city_profile(store.crvas[crva_id]["city_id"])["providedSources"]}
    results = check_results(crva_id)
    rows = []
    for source in load_fixture("taxonomy")["essentialSources"]:
        result = results[source["n"]]
        checked = result["status"] if validation == "completed" else "pending"
        found = checked in ("covered", "limited") and any(
            f in file_ids or f in file_ids.values() for f in result["matchedDocs"]
        )
        if source["n"] in provided:
            status = "provided"
        elif source["n"] in state["requested"] and not found:
            status = "requested"  # until a checked document answers the request
        else:
            status = "pending" if checked == "provided" else checked
        rows.append(
            {
                **source,
                "status": status,
                "matchedDocs": [file_ids.get(f, f) for f in result["matchedDocs"]],
                "notFoundIn": [file_ids.get(f, f) for f in result["notFoundIn"]],
            }
        )
    covered = sum(r["status"] in ("covered", "provided") for r in rows)
    return {"rows": rows, "covered": covered, "total": len(rows), "validation": validation}


@router.post("/crva/{crva_id}/source-coverage/validate", response_model=ValidationAccepted, status_code=202)
async def validate_coverage(crva_id: EditableId, sc: Scenario = Depends(scenario)) -> dict:
    state = coverage_state(crva_id)
    state["started_at"] = store.now()
    state["scenario"] = sc
    return {"status": "running"}


@router.get("/crva/{crva_id}/source-coverage", response_model=SourceCoverage)
async def get_coverage(crva_id: OwnedId) -> dict:
    return build_coverage(crva_id)


@router.post("/crva/{crva_id}/source-requests", response_model=SourceRequest, status_code=201)
async def create_source_request(crva_id: EditableId, body: SourceRequest) -> SourceRequest:
    coverage_state(crva_id)["requested"].add(body.core_source)
    return body
