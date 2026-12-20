from datetime import UTC, datetime

import pytest

from app.mock.store import store
from tests.conftest import PDF, upload


def test_upload_returns_document_source_and_job(client, crva_id):
    body = upload(client, crva_id)
    doc = body["document"]
    assert doc["version"] == 1 and doc["file"] == "cap-2020.pdf"
    assert body["source"] == {"documentId": doc["documentId"], "version": 1}
    assert body["jobs"][0]["categories"] == ["crva_risk_fields"]
    assert doc["latestRun"]["runId"] == body["jobs"][0]["runId"]
    assert doc["details"]["title"] is None and doc["checks"] == []


@pytest.mark.parametrize(
    "files,details",
    [
        (None, None),
        ({"file": ("notes.txt", b"x", "text/plain")}, None),
        ({"file": PDF}, "{not json"),
        ({"file": PDF}, '{"covers":[0]}'),
        ({"file": PDF}, '{"covers":[14]}'),
    ],
)
def test_invalid_upload(client, crva_id, files, details):
    data = {"details": details} if details is not None else None
    assert client.post(f"/crva/{crva_id}/documents", files=files, data=data).status_code == 422


def test_upload_over_20_mb_is_422(client, crva_id):
    big = b"%PDF" + b"0" * (20 * 1024 * 1024)
    r = client.post(f"/crva/{crva_id}/documents", files={"file": ("big.pdf", big, "application/pdf")})
    assert r.status_code == 422 and "20 MB" in r.json()["detail"]


def test_a_crva_holds_at_most_50_documents(client, crva_id):
    for _ in range(50):
        upload(client, crva_id)
    r = client.post(f"/crva/{crva_id}/documents", files={"file": PDF})
    assert r.status_code == 422 and "50" in r.json()["detail"]


def test_upload_to_unknown_crva_is_404(client):
    r = client.post("/crva/nope/documents", files={"file": PDF})
    assert r.status_code == 404


def test_known_filename_uses_prototype_details(client, crva_id):
    file = ("climate_action_plan_2020.pdf", b"%PDF", "application/pdf")
    doc = upload(client, crva_id, file=file)["document"]
    assert doc["details"]["title"] == "Climate Action Plan 2020"
    assert doc["details"]["covers"] == [4, 5, 6]

    doc = upload(client, crva_id, {"title": "Mine"}, file=file)["document"]
    assert doc["details"]["title"] == "Mine"
    assert doc["details"]["publisher"] is None


def test_newest_first_and_live_status(client, crva_id):
    first, second = [upload(client, crva_id)["document"]["documentId"] for _ in range(2)]
    docs = client.get(f"/crva/{crva_id}/documents").json()
    assert [doc["documentId"] for doc in docs] == [second, first]
    assert client.get(f"/documents/{first}").json() == docs[1]
    assert docs[1]["latestRun"]["status"] == "completed"


def test_checks_flag_old_year_wide_area_and_licence(client, crva_id):
    old = datetime.now(UTC).year - 11
    details = {"year": old, "area": "meridia", "licence": "internal"}
    checks = upload(client, crva_id, details)["document"]["checks"]
    assert {c["kind"]: c["ok"] for c in checks} == {"year": False, "area": False, "licence": False}
    assert all(c["message"] for c in checks)


def test_checks_pass_for_recent_city_shareable(client, crva_id):
    year = datetime.now(UTC).year - 10
    details = {"year": year, "area": "riverton_city", "licence": "public"}
    checks = upload(client, crva_id, details)["document"]["checks"]
    assert [c["ok"] for c in checks] == [True, True, True]


def test_checks_omit_missing_details(client, crva_id):
    checks = upload(client, crva_id, {"year": 2024})["document"]["checks"]
    assert [c["kind"] for c in checks] == ["year"]


def test_patch_merges_details_and_recomputes_checks(client, crva_id):
    doc = upload(client, crva_id, {"title": "T", "year": 2024})["document"]
    r = client.patch(f"/documents/{doc['documentId']}", json={"licence": "internal"})
    assert r.status_code == 200
    body = r.json()
    assert body["details"]["title"] == "T" and body["details"]["year"] == 2024
    assert {c["kind"]: c["ok"] for c in body["checks"]} == {"year": True, "licence": False}


def test_delete_document_removes_its_runs(client, crva_id):
    body = upload(client, crva_id)
    doc_id = body["document"]["documentId"]
    run_id = body["jobs"][0]["runId"]
    assert client.delete(f"/documents/{doc_id}").status_code == 204
    assert client.get(f"/documents/{doc_id}").status_code == 404
    assert client.get(f"/extraction-runs/{run_id}").status_code == 404
    assert store.runs == {}


def test_delete_crva_removes_documents_and_runs(client, crva_id):
    upload(client, crva_id)
    assert client.delete(f"/crva/{crva_id}").status_code == 204
    assert store.documents == {} and store.runs == {}


def test_routes_require_auth_and_city(raw_client, client, crva_id):
    doc_id = upload(client, crva_id)["document"]["documentId"]
    assert raw_client.get(f"/documents/{doc_id}").status_code == 401
    r = raw_client.get(f"/documents/{doc_id}", headers={"Authorization": "Bearer x"})
    assert r.status_code == 422
