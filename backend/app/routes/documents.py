"""Document routes: upload a PDF, start its extraction run, edit and delete it."""

from datetime import UTC, datetime
from typing import Annotated
from uuid import uuid4

from fastapi import APIRouter, Depends, File, Form, HTTPException, Response, UploadFile
from pydantic import ValidationError

from app.contract.documents import Document, DocumentDetails, UploadAccepted
from app.deps import city_id
from app.mock.cities import has_samples, taxonomy_for
from app.mock.fixtures.loader import load_fixture
from app.mock.scenarios import Scenario, scenario
from app.mock.store import store
from app.routes.assessment import EditableCrva, OwnedId, allows_ai, require_editable
from app.routes.coverage import reset_validation
from app.routes.extraction import run_summary

ADAPTER = {"id": "crva.risk_fields", "version": "0.1.0"}
CATEGORIES = ["crva_risk_fields"]
MAX_AGE_YEARS = 10
# Confirmed by product (PR #3514, 10 Dec): cities may upload several finished CRVAs; no pagination.
MAX_DOCUMENTS = 50
MAX_FILE_BYTES = 20_000_000  # no limit decided yet; 20 MB in decimal units, as the frontend shows sizes

router = APIRouter(tags=["documents"])


def compute_checks(details: dict, taxonomy: dict) -> list[dict]:
    """Quick checks on the details that were provided; absent details are skipped."""
    checks = []

    def check(kind: str, ok: bool, success: str, failure: str):
        checks.append({"kind": kind, "ok": ok, "message": success if ok else failure})

    year = details.get("year")
    if year is not None:
        check(
            "year",
            year >= datetime.now(UTC).year - MAX_AGE_YEARS,
            "Published recently enough.",
            f"Older than {MAX_AGE_YEARS} years; it may be out of date.",
        )
    if (area := details.get("area")) is not None:
        wider = any(a["id"] == area and a["scope"] == "wider" for a in taxonomy["areas"])
        check(
            "area",
            not wider,
            "Covers the city.",
            "Covers a wider area than the city; evidence may not be local.",
        )
    if (licence := details.get("licence")) is not None:
        private = any(lic["id"] == licence and not lic["shareable"] for lic in taxonomy["licences"])
        check("licence", not private, "Can be shared.", "The licence does not allow sharing this document.")
    return checks


def build_document(doc: dict) -> dict:
    """The document payload with checks and latest run computed now."""
    latest = next((r for r in reversed(store.runs.values()) if r["document_id"] == doc["document_id"]), None)
    return {
        **doc,
        "checks": compute_checks(doc["details"], taxonomy_for(store.crvas[doc["crva_id"]]["city_id"])),
        "latest_run": run_summary(latest) if latest else None,
    }


def documents_of(crva_id: str) -> list[dict]:
    """The CRVA's documents, newest first."""
    docs = [d for d in store.documents.values() if d["crva_id"] == crva_id]
    return [build_document(d) for d in reversed(docs)]


def get_owned_document(document_id: str, city: str) -> dict:
    """Return the stored document, or raise 404 if it is unknown or another city's."""
    doc = store.documents.get(document_id)
    crva = store.crvas.get(doc["crva_id"]) if doc else None
    if crva is None or crva["city_id"] != city:
        raise HTTPException(status_code=404, detail="Document not found")
    return doc


def get_editable_document(document_id: str, city: str = Depends(city_id)) -> dict:
    """The stored document for a write: 409 once its CRVA is Ready to Report."""
    doc = get_owned_document(document_id, city)
    require_editable(store.crvas[doc["crva_id"]])
    return doc


EditableDocument = Annotated[dict, Depends(get_editable_document)]


def sample_details(crva: dict, filename: str | None) -> dict:
    return load_fixture("sources")["uploads"].get(filename, {}) if has_samples(crva["city_id"]) else {}


@router.post("/crva/{crva_id}/documents", response_model=UploadAccepted, status_code=202)
async def upload_document(
    crva: EditableCrva,
    file: UploadFile = File(...),
    details: str | None = Form(None),
    sc: Scenario = Depends(scenario),
) -> dict:
    crva_id = crva["id"]
    if file.content_type != "application/pdf":
        raise HTTPException(status_code=422, detail="Only PDF files are accepted")
    if len(await file.read()) > MAX_FILE_BYTES:
        raise HTTPException(status_code=422, detail="Files are limited to 20 MB")
    if sum(d["crva_id"] == crva_id for d in store.documents.values()) >= MAX_DOCUMENTS:
        raise HTTPException(status_code=422, detail=f"A CRVA holds at most {MAX_DOCUMENTS} documents")
    try:
        parsed = (
            DocumentDetails.model_validate_json(details)
            if details is not None
            else DocumentDetails.model_validate(sample_details(crva, file.filename))
        )
    except ValidationError as exc:
        raise HTTPException(status_code=422, detail=f"Invalid details: {exc}") from exc
    doc = {
        "document_id": str(uuid4()),
        "crva_id": crva_id,
        "version": 1,
        "file": file.filename or "document.pdf",
        "details": parsed.model_dump(),
    }
    store.documents[doc["document_id"]] = doc
    reset_validation(crva_id)
    source = {"document_id": doc["document_id"], "version": doc["version"]}
    if not allows_ai(crva):
        return {"document": build_document(doc), "source": source, "jobs": []}
    run = {
        "run_id": str(uuid4()),
        "document_id": doc["document_id"],
        "version": doc["version"],
        "adapter": ADAPTER,
        "scenario": sc,
        "created_at": store.now(),
    }
    store.runs[run["run_id"]] = run
    return {
        "document": build_document(doc),
        "source": source,
        "jobs": [{"run_id": run["run_id"], "categories": CATEGORIES, "adapter": ADAPTER, "status": "queued"}],
    }


@router.get("/crva/{crva_id}/documents", response_model=list[Document])
async def list_documents(crva_id: OwnedId) -> list[dict]:
    return documents_of(crva_id)


@router.get("/documents/{document_id}", response_model=Document)
async def get_document(document_id: str, city: str = Depends(city_id)) -> dict:
    return build_document(get_owned_document(document_id, city))


@router.patch("/documents/{document_id}", response_model=Document)
async def update_document(doc: EditableDocument, body: DocumentDetails) -> dict:
    doc["details"] = {**doc["details"], **body.model_dump(exclude_unset=True)}
    reset_validation(doc["crva_id"])
    return build_document(doc)


@router.delete("/documents/{document_id}", status_code=204)
async def delete_document(doc: EditableDocument) -> Response:
    store.delete_document(doc["document_id"])
    reset_validation(doc["crva_id"])
    return Response(status_code=204)
