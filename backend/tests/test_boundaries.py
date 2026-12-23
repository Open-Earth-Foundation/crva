import pytest

from app.mock.store import store
from tests.conftest import upload


@pytest.mark.parametrize("mode,consent", [("manual", False), ("manual", True), ("clima", False)])
def test_no_extraction_or_suggestions_without_assisted_opt_in(client, mode, consent):
    crva = client.post(
        "/crva", json={"cityId": "riverton", "title": "Plan", "mode": mode, "aiConsent": consent}
    ).json()
    doc = upload(client, crva["id"])
    assert doc["jobs"] == [] and doc["document"]["latestRun"] is None
    assert not store.runs
    url = f"/crva/{crva['id']}/suggestions?step=a1"
    assert client.get(url).json() == {"step": "a1", "items": []}
    assert client.get(url, headers={"X-City-Id": "other"}).status_code == 404


def test_direct_handoff_checks_frozen_sources(client, crva_id, fill):
    fill(crva_id)
    root = f"/crva/{crva_id}"
    document = upload(client, crva_id)["document"]
    assert client.post(root + "/generate").status_code == 200
    assert (
        client.patch("/documents/" + document["documentId"], json={"title": "New title"}).status_code == 200
    )
    assert client.get(root).json()["changedSinceVersion"] == ["sources"]
    stale = client.post(root + "/ready-to-report")
    assert stale.status_code == 409 and "sources changed" in stale.json()["detail"]
    frozen = client.get(root + "/versions/1").json()["sources"]["documents"]
    assert [doc["details"]["title"] for doc in frozen] == [document["details"]["title"]]
    assert client.post(root + "/generate").status_code == 200
    assert client.post(root + "/ready-to-report").status_code == 200


def test_verified_draft_links_to_its_document_without_writing_answers(client, crva_id):
    root = f"/crva/{crva_id}"
    doc = upload(client, crva_id, file=("climate_action_plan_2020.pdf", b"%PDF-1.4", "application/pdf"))
    items = client.get(root + "/suggestions?step=a1").json()["items"]
    field = next(i for i in items if i["key"].endswith(".description"))
    assert field["citation"]["documentId"] == doc["document"]["documentId"]
    assert field["citation"]["page"] == 8
    assert field["citation"]["quote"] and field["value"]
    assert client.get(root + "/answers").json() == {}


@pytest.mark.parametrize("reason", ["unverified", "missing_quote", "failed"])
def test_unusable_extraction_does_not_fall_back_to_sample_draft(client, crva_id, monkeypatch, reason):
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


def test_other_city_cannot_read_or_change_an_assessment(client, raw_client, crva_id):
    root = f"/crva/{crva_id}"
    uploaded = upload(client, crva_id)
    doc = "/documents/" + uploaded["document"]["documentId"]
    run = "/extraction-runs/" + uploaded["jobs"][0]["runId"]
    assert client.post(root + "/generate").json()["version"] == 1
    assert raw_client.get(root + "/answers?step=a1").status_code == 401
    other = {"X-City-Id": "other"}
    assert client.get("/crva", headers=other).json() == []
    reads = [
        "",
        "/suggestions?step=a1",
        "/answers?step=a1",
        "/levels",
        "/adaptive-factors",
        "/key-risks",
        "/priority-risks",
        "/terms",
        "/documents",
        "/source-coverage",
        "/versions",
        "/versions/1",
    ]
    for url in [doc, run, run + "/result", *(root + path for path in reads)]:
        assert client.get(url, headers=other).status_code == 404, url
    for url in (root, doc):
        assert client.delete(url, headers=other).status_code == 404
        assert client.patch(url, headers=other, json={"title": "Changed"}).status_code == 404
    for path in ("generate", "ready-to-report", "source-coverage/validate"):
        assert client.post(f"{root}/{path}", headers=other).status_code == 404
    request = {"coreSource": 1, "toName": "a", "toEmail": "b", "message": "c"}
    assert client.post(root + "/source-requests", headers=other, json=request).status_code == 404
    for path, body in {
        "key-risks": [],
        "adaptive-factors": [],
        "terms": {"mappings": [], "confirmed": True},
        "answers?step=a1": {},
        "levels/b12.heat.likelihood": {"value": "low"},
    }.items():
        assert client.put(f"{root}/{path}", headers=other, json=body).status_code == 404, path
    assert client.delete(root + "/levels/b12.heat.likelihood", headers=other).status_code == 404
