import pytest

from app.mock.store import store
from tests.conftest import upload


def validate(client, crva_id):
    r = client.post(f"/crva/{crva_id}/source-coverage/validate")
    assert r.status_code == 202, r.text
    return r.json()


def coverage(client, crva_id):
    r = client.get(f"/crva/{crva_id}/source-coverage")
    assert r.status_code == 200, r.text
    return r.json()


def test_coverage_from_upload_through_validation(client, crva_id, monkeypatch):
    file = ("climate_action_plan_2020.pdf", b"%PDF", "application/pdf")
    doc_id = upload(client, crva_id, file=file)["document"]["documentId"]
    before = coverage(client, crva_id)
    assert before["validation"] == "idle" and before["covered"] == 2
    assert before["rows"][0]["status"] == "provided"
    monkeypatch.setenv("CRVA_MOCK_STEP_SECONDS", "10")
    store.now = lambda: 100
    assert validate(client, crva_id) == {"status": "running"}
    running = coverage(client, crva_id)
    assert running["validation"] == "running" and running["rows"][4]["status"] == "pending"
    store.now = lambda: 140
    body = coverage(client, crva_id)
    rows = {r["n"]: r for r in body["rows"]}
    assert body["validation"] == "completed"
    assert body["covered"] == sum(r["status"] in ("covered", "provided") for r in rows.values())
    assert rows[5]["matchedDocs"] == [doc_id]
    assert rows[7]["matchedDocs"] == ["weather_station_records_2024.pdf"]


def request_source(client, crva_id, core_source=4):
    body = dict(
        coreSource=core_source, toName="Ana", toEmail="ana@riverton.example", message="Please share it."
    )
    return client.post(f"/crva/{crva_id}/source-requests", json=body)


@pytest.mark.parametrize("n", [0, 14])
def test_source_request_out_of_range_is_422(client, crva_id, n):
    assert request_source(client, crva_id, n).status_code == 422


def test_a_checked_document_answers_the_request(client, crva_id):
    request_source(client, crva_id, 6)
    file = ("climate_action_plan_2020.pdf", b"%PDF", "application/pdf")
    doc_id = upload(client, crva_id, file=file)["document"]["documentId"]
    assert coverage(client, crva_id)["rows"][5]["status"] == "requested"  # uploaded, not checked yet
    validate(client, crva_id)
    row = coverage(client, crva_id)["rows"][5]
    assert row["matchedDocs"] == [doc_id] and row["status"] in ("covered", "limited")
    client.delete(f"/documents/{doc_id}")
    validate(client, crva_id)
    assert coverage(client, crva_id)["rows"][5]["status"] == "requested"


def test_document_changes_reset_validation_but_keep_requests(client, crva_id):
    request = request_source(client, crva_id)
    assert request.status_code == 201 and request.json()["toEmail"] == "ana@riverton.example"
    assert coverage(client, crva_id)["rows"][3]["status"] == "requested"
    validate(client, crva_id)
    assert coverage(client, crva_id)["rows"][3]["status"] == "requested"
    doc_id = upload(client, crva_id)["document"]["documentId"]
    assert coverage(client, crva_id)["validation"] == "idle"
    validate(client, crva_id)
    assert coverage(client, crva_id)["validation"] == "completed"
    assert client.patch(f"/documents/{doc_id}", json={"title": "New"}).status_code == 200
    assert coverage(client, crva_id)["validation"] == "idle"
    validate(client, crva_id)
    assert client.delete(f"/documents/{doc_id}").status_code == 204
    result = coverage(client, crva_id)
    assert result["validation"] == "idle" and result["rows"][3]["status"] == "requested"
