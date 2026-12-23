"""Extraction routes: poll a run and read its checked result."""

from typing import Any

from crva_ai.adapter import checked_result
from fastapi import APIRouter, Depends, HTTPException

from app.contract.extraction import ExtractionResult, ExtractionRun
from app.deps import city_id
from app.mock.scenarios import run_status, step_seconds
from app.mock.store import store

FAILED_MESSAGE = "Mock extraction failed (scenario: failed)."

router = APIRouter(tags=["extraction"])


def current_status(run: dict) -> str:
    """Status of a run now, from its stored scenario and upload time."""
    sc = run["scenario"]
    return run_status(store.now() - run["created_at"], step_seconds(sc), sc)


def run_summary(run: dict) -> dict:
    status = current_status(run)
    return {
        "run_id": run["run_id"],
        "status": status,
        "error": FAILED_MESSAGE if status == "failed" else None,
    }


def build_result(run: dict) -> dict[str, Any]:
    """The checked result for a run: the fixture for its file name, or an empty one."""
    return checked_result(
        store.documents[run["document_id"]]["file"],
        run["run_id"],
        run["document_id"],
        run["version"],
        no_evidence=run["scenario"] == "no_evidence",
    )


def build_run(run: dict) -> dict[str, Any]:
    """The run payload; counts and coverage appear once the run is completed."""
    payload: dict[str, Any] = {
        **run_summary(run),
        "source": {"document_id": run["document_id"], "version": run["version"]},
        "adapter": run["adapter"],
        "result_ref": None,
        "review_required": False,
        "counts": None,
        "coverage": None,
    }
    if payload["status"] != "completed":
        return payload
    result = build_result(run)
    observations = result["observations"]
    verified = [o for o in observations if o["verification"]["status"] == "verified"]
    verified_evidence = {o["claimEvidence"]["value"] for o in verified}
    payload.update(
        result_ref=f"extraction-result:{run['run_id']}",
        review_required=len(verified) < len(observations),
        counts={
            "candidates": len(observations),
            "verified": len(verified),
            "needs_review": len(observations) - len(verified),
        },
        coverage={
            "requested_scope": result["coverage"]["requestedScope"],
            "document_pages": result["coverage"]["documentPages"],
            "model_reported_reviewed": result["coverage"]["documentPages"],
            "pages_with_verified_evidence": len(
                {e["page"] for e in result["evidence"] if e["id"] in verified_evidence}
            ),
        },
    )
    return payload


def get_owned_run(run_id: str, city: str) -> dict:
    """Return the stored run, or raise 404 if it is unknown or another city's."""
    run = store.runs.get(run_id)
    document = store.documents.get(run["document_id"]) if run else None
    crva = store.crvas.get(document["crva_id"]) if document else None
    if crva is None or crva["city_id"] != city:
        raise HTTPException(status_code=404, detail="Extraction run not found")
    return run


@router.get("/extraction-runs/{run_id}", response_model=ExtractionRun)
async def get_run(run_id: str, city: str = Depends(city_id)) -> dict:
    return build_run(get_owned_run(run_id, city))


@router.get("/extraction-runs/{run_id}/result", response_model=ExtractionResult)
async def get_result(run_id: str, city: str = Depends(city_id)) -> dict:
    run = get_owned_run(run_id, city)
    status = current_status(run)
    if status == "failed":
        raise HTTPException(status_code=409, detail=FAILED_MESSAGE)
    if status != "completed":
        raise HTTPException(status_code=409, detail=f"Extraction run is {status}, not completed")
    return build_result(run)
