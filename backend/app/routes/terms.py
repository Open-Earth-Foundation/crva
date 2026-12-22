"""Term routes: map the sources' terms to IPCC terms and save the result."""

from fastapi import APIRouter, Depends

from app.contract.steps import TermMapping, TermsMapRequest, TermsSave
from app.deps import city_id
from app.mock.cities import has_samples
from app.mock.fixtures.loader import load_fixture
from app.mock.store import store
from app.routes.assessment import EditableId, OwnedId, get_owned_crva

router = APIRouter(tags=["terms"])


@router.post("/terms/map", response_model=list[TermMapping])
async def map_terms(body: TermsMapRequest, city: str = Depends(city_id)) -> list[dict]:
    get_owned_crva(body.crva_id, city)
    document_ids = store.document_ids(body.crva_id)
    return [
        {**row, "where": {"documentId": document_ids.get(row["where"]["file"]), "page": row["where"]["page"]}}
        for row in (load_fixture("sources")["terms"] if has_samples(city) else [])
    ]


@router.get("/crva/{crva_id}/terms", response_model=TermsSave)
async def get_terms(crva_id: OwnedId) -> TermsSave:
    return store.terms.get(crva_id, TermsSave(mappings=[], confirmed=False))


@router.put("/crva/{crva_id}/terms", response_model=TermsSave)
async def save_terms(crva_id: EditableId, body: TermsSave) -> TermsSave:
    store.terms[crva_id] = body
    return body
