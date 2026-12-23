from app.mock.fixtures.loader import load_fixture
from tests.conftest import upload

CAP = ("climate_action_plan_2020.pdf", b"%PDF-1.4", "application/pdf")


def test_terms_map_returns_choose_and_ok(client, crva_id):
    r = client.post("/terms/map", json={"crvaId": crva_id})
    assert r.status_code == 200
    rows = r.json()
    assert {row["status"] for row in rows} == {"ok", "choose"}
    ipcc = {t["id"] for t in load_fixture("taxonomy")["ipccTerms"]}
    for row in rows:
        assert row["where"]["documentId"] is None
        assert (row["ipccTerm"] is None) == (row["status"] == "choose") == bool(row["choices"])
        assert {row["ipccTerm"], *(row["choices"] or [])} - {None} <= ipcc
    url = f"/crva/{crva_id}/terms"
    assert client.get(url).json() == {"mappings": [], "confirmed": False}
    body = {"mappings": rows, "confirmed": True}
    assert client.put(url, json=body).json() == body
    assert client.get(url).json() == body


def test_terms_map_links_uploaded_document(client, crva_id):
    doc = upload(client, crva_id, file=CAP)
    rows = client.post("/terms/map", json={"crvaId": crva_id}).json()
    threat = next(r for r in rows if r["term"] == "Threat level")
    assert threat["where"] == {"documentId": doc["document"]["documentId"], "page": 12}


def test_terms_map_other_city_is_404(raw_client, crva_id):
    r = raw_client.post(
        "/terms/map", json={"crvaId": crva_id}, headers={"Authorization": "Bearer t", "X-City-Id": "city-2"}
    )
    assert r.status_code == 404
    assert raw_client.post("/terms/map", json={"crvaId": crva_id}).status_code == 401
