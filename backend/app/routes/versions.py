"""Version routes: freeze what the city saved and mark the result Ready to Report."""

from copy import deepcopy
from datetime import UTC, datetime

from fastapi import APIRouter, HTTPException

from app.completeness import missing_steps, unconfirmed_answers
from app.contract.versions import CrvaVersion, CrvaVersionBundle, ReadyToReport
from app.mock.cities import city_profile
from app.mock.store import store
from app.routes.assessment import (
    EditableCrva,
    OwnedId,
    assess,
    changed_since_version,
    present,
    saved_inputs,
    source_state,
)
from app.routes.coverage import build_coverage
from app.routes.documents import documents_of

router = APIRouter(tags=["versions"])


@router.post("/crva/{crva_id}/generate", response_model=CrvaVersion)
async def generate_crva(crva: EditableCrva) -> dict:
    """Freeze the CRVA as a new version; `draft` or `generated` becomes `generated`.

    Synchronous. Allowed with missing or unconfirmed answers: the version lists
    the unconfirmed keys, so Review can show them. `409` once Ready to Report.
    """
    crva_id = crva["id"]
    crva["status"] = "generated"
    versions = store.versions.setdefault(crva_id, [])
    inputs = saved_inputs(crva_id)
    documents = [{**doc, "latest_run": None} for doc in documents_of(crva_id)]
    version = deepcopy(
        {
            "version": len(versions) + 1,
            "created_at": datetime.now(UTC),
            "unconfirmed": sorted(k for k, a in inputs["answers"].items() if not a.confirmed),
            "ready_at": None,
            "crva": {**present(crva), "changed_since_version": []},
            **inputs,
            "city": city_profile(crva["city_id"]),
            "sources": {"documents": documents, "coverage": build_coverage(crva_id)},
            "source_state": source_state(crva_id),
        }
    )
    versions.append(version)
    return version


@router.get("/crva/{crva_id}/versions", response_model=list[CrvaVersion])
async def list_versions(crva_id: OwnedId) -> list[dict]:
    """The CRVA's generated versions, newest first; `[]` before the first Generate."""
    return store.versions.get(crva_id, [])[::-1]


@router.get("/crva/{crva_id}/versions/{version}", response_model=CrvaVersionBundle)
async def get_version(crva_id: OwnedId, version: int) -> dict:
    """One version with its frozen inputs. Unknown version is `404`."""
    versions = store.versions.get(crva_id, [])
    if not 1 <= version <= len(versions):
        raise HTTPException(status_code=404, detail="Version not found")
    return versions[version - 1]


@router.post("/crva/{crva_id}/ready-to-report", response_model=ReadyToReport)
async def mark_ready_to_report(crva: EditableCrva) -> dict:
    """Mark the latest version Ready to Report: only a `generated` CRVA moves on.

    `409` when answers or sources changed after that version was generated, or when it
    is incomplete: a required step is missing or a core answer is not confirmed. The
    CRVA ends here and rejects every later write; the Report module submits to GCoM.
    """
    if crva["status"] != "generated":
        raise HTTPException(
            status_code=409,
            detail=f"Only a generated CRVA can be marked ready to report (status is {crva['status']!r})",
        )
    if changed := changed_since_version(crva):
        raise HTTPException(
            status_code=409, detail=f"The {' and '.join(changed)} changed. Generate a new version."
        )
    latest = store.versions[crva["id"]][-1]
    frozen = assess(crva, {name: latest[name] for name in saved_inputs(crva["id"])})
    missing, unconfirmed = missing_steps(frozen), unconfirmed_answers(frozen)
    if missing or unconfirmed:
        raise HTTPException(
            status_code=409,
            detail=f"The CRVA is incomplete. Missing steps: {missing}. Answers to confirm: {unconfirmed}.",
        )
    crva["status"] = "ready_to_report"
    latest["ready_at"] = datetime.now(UTC)
    return {"version": latest["version"], "ready_at": latest["ready_at"]}
