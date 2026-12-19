import pytest

from app.mock.store import store
from tests.conftest import upload


@pytest.mark.parametrize(
    "mode,consent", [("manual", False), ("manual", True), ("clima", False)]
)
def test_no_extraction_or_suggestions_without_assisted_opt_in(client, mode, consent):
    crva = client.post(
        "/crva",
        json={"cityId": "city-1", "title": "Plan", "mode": mode, "aiConsent": consent},
    ).json()
    doc = upload(client, crva["id"])
    assert doc["jobs"] == [] and doc["document"]["latestRun"] is None
    assert not store.runs
    url = f"/crva/{crva['id']}/suggestions?step=a1"
    assert client.get(url).json() == {"step": "a1", "items": []}
    assert client.get(url, headers={"X-City-Id": "other"}).status_code == 404


def test_direct_handoff_checks_frozen_sources(client, crva_id):
    root = f"/crva/{crva_id}"
    document = upload(client, crva_id)["document"]
    assert client.post(root + "/generate").status_code == 200
    assert (
        client.patch(
            "/documents/" + document["documentId"], json={"title": "New title"}
        ).status_code
        == 200
    )
    assert client.post(root + "/ready-to-report").status_code == 409
    assert client.post(root + "/generate").status_code == 200
    assert client.post(root + "/ready-to-report").status_code == 200


def test_verified_draft_links_to_its_document_without_writing_answers(client, crva_id):
    root = f"/crva/{crva_id}"
    doc = upload(
        client,
        crva_id,
        file=("climate_action_plan_2020.pdf", b"%PDF-1.4", "application/pdf"),
    )
    items = client.get(root + "/suggestions?step=a1").json()["items"]
    field = next(i for i in items if i["key"].endswith(".description"))
    assert field["citation"]["documentId"] == doc["document"]["documentId"]
    assert field["citation"]["page"] == 8
    assert field["citation"]["quote"] and field["value"]
    assert client.get(root + "/answers").json() == {}


@pytest.mark.parametrize("reason", ["unverified", "missing_quote", "failed"])
def test_unusable_extraction_does_not_fall_back_to_sample_draft(
    client, crva_id, monkeypatch, reason
):
    from crva_ai import adapter

    result = adapter.extraction_for("plan.pdf")
    if reason == "unverified":
        result["observations"][0]["verification"]["status"] = "needs_review"
    if reason == "missing_quote":
        result["evidence"][0]["quote"] = " "
    monkeypatch.setattr(adapter, "extraction_for", lambda _: result)
    upload(
        client,
        crva_id,
        file=("climate_action_plan_2020.pdf", b"%PDF-1.4", "application/pdf"),
        headers={"X-Mock-Scenario": "failed" if reason == "failed" else "happy"},
    )
    items = client.get(f"/crva/{crva_id}/suggestions?step=a1").json()["items"]
    field = next(i for i in items if i["key"].endswith(".description"))
    assert field["noEvidence"] and field["citation"] is None and field["value"] is None
