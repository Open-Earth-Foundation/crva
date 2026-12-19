"""Map checked text observations to CRVA fields. Other demo fields use sample drafts."""

from copy import deepcopy

from app.contract.extraction import ExtractionResult
from app.mock.fixtures.loader import load_fixture
from app.mock.scenarios import Scenario
from app.mock.store import store
from app.routes.extraction import build_result, current_status

TEXT_FIELDS = {
    "a1.riverton_city.description": "A1.1",
    "a21.riverton_city.location": "A2.1a",
}


def checked_text(result: ExtractionResult, field_id: str) -> dict | None:
    for observation in result.observations:
        if (
            observation.field_id != field_id
            or observation.verification.status != "verified"
        ):
            continue
        value = observation.printed.value
        if not isinstance(value, str) or not value.strip():
            continue
        for evidence in result.evidence:
            if (
                evidence.id == observation.claim_evidence.value
                and evidence.quote.strip()
            ):
                return {
                    "value": value,
                    "citation": {
                        "kind": "document",
                        "documentId": result.source.document_id,
                        "documentVersion": result.source.version,
                        "evidenceId": evidence.id,
                        "page": evidence.page,
                        "quote": evidence.quote,
                        "label": f"Riverton sample · p. {evidence.page}",
                    },
                    "noEvidence": False,
                }
    return None


def suggestions_for(crva_id: str, step: str, scenario: Scenario) -> list[dict]:
    items = deepcopy(load_fixture("suggestions")[step])
    if scenario == "no_evidence":
        for item in items:
            item.update(noEvidence=True, value=None, citation=None)
        return items

    # Only the demo CAP has a matching checked result. Never attribute it to another PDF.
    if step not in ("a1", "a21"):
        return items
    for run in reversed(store.runs.values()):
        doc = store.documents.get(run["document_id"])
        if (
            not doc
            or doc["crva_id"] != crva_id
            or doc["file"] != "climate_action_plan_2020.pdf"
        ):
            continue
        result = (
            ExtractionResult.model_validate(build_result(run))
            if current_status(run) == "completed"
            else None
        )
        for item in items:
            if field_id := TEXT_FIELDS.get(item["key"]):
                draft = checked_text(result, field_id) if result else None
                item.update(
                    draft or {"value": None, "citation": None, "noEvidence": True}
                )
        break
    return items
