import pytest
from crva_ai.adapter import FIELD_IDS, sample
from app.mock.fixtures.loader import load_fixture

NEW_CRVA = {"cityId": "city-1", "title": "Riverton CRVA", "mode": "clima", "aiConsent": True}


def test_draft_lifecycle(client):
    created = client.post("/crva", json={**NEW_CRVA, "cityId": "city-9"})
    assert created.status_code == 201
    body = created.json()
    url = f"/crva/{body['id']}"
    assert body == {
        **NEW_CRVA,
        "id": body["id"],
        "status": "draft",
        "partProgress": dict.fromkeys("ABCDE", 0),
        "resumeStep": None,
        "createdAt": body["createdAt"],
    }
    assert body["createdAt"] and client.get("/crva").json() == [body]
    assert client.get(url).json() == body
    assert client.patch(url, json={"resumeStep": "b12"}).json() == {**body, "resumeStep": "b12"}
    assert client.patch(url, json={"title": "Renamed", "resumeStep": None}).json() == {
        **body,
        "title": "Renamed",
    }
    assert client.delete(url).status_code == 204
    assert client.get(url).status_code == 404


@pytest.mark.parametrize("changes", [{"resumeStep": "z9"}, {"status": "ready_to_report"}])
def test_invalid_patch_leaves_draft_unchanged(client, crva_id, changes):
    url = f"/crva/{crva_id}"
    before = client.get(url).json()
    assert client.patch(url, json=changes).status_code == 422
    assert client.get(url).json() == before


ANSWER = {"value": "x", "origin": "user", "edited": False, "confirmed": True}
DRAFT = {"value": "d", "origin": "aiDraft", "edited": False, "confirmed": False}


def test_generate_then_ready_to_report(client, crva_id):
    assert client.post(f"/crva/{crva_id}/ready-to-report").status_code == 409
    assert client.get(f"/crva/{crva_id}/versions").json() == []
    first = client.post(f"/crva/{crva_id}/generate").json()
    assert first["version"] == 1 and first["readyAt"] is None
    assert "reference" not in first and "submittedAt" not in first
    assert client.post(f"/crva/{crva_id}/generate").json()["version"] == 2
    assert client.get(f"/crva/{crva_id}").json()["status"] == "generated"
    assert client.post(f"/crva/{crva_id}/submit").status_code in (404, 405)
    rejected = client.delete(f"/crva/{crva_id}")
    assert rejected.status_code == 409 and "draft" in rejected.json()["detail"]
    r = client.post(f"/crva/{crva_id}/ready-to-report")
    assert r.status_code == 200
    ready = r.json()
    assert set(ready) == {"version", "readyAt"}
    assert ready["version"] == 2 and ready["readyAt"]
    assert client.get(f"/crva/{crva_id}").json()["status"] == "ready_to_report"
    history = client.get(f"/crva/{crva_id}/versions").json()
    assert [v["version"] for v in history] == [2, 1]
    assert history[0]["readyAt"] == ready["readyAt"]
    assert history[1]["readyAt"] is None
    assert client.post(f"/crva/{crva_id}/generate").status_code == 409
    assert client.post(f"/crva/{crva_id}/ready-to-report").status_code == 409
    assert client.delete(f"/crva/{crva_id}").status_code == 409
    assert client.get(f"/crva/{crva_id}").status_code == 200


def test_generation_freezes_even_incomplete_drafts(client, crva_id):
    key, draft = "a1.riverton_city.description", "a1.riverton_city.boundary"
    client.put(f"/crva/{crva_id}/answers?step=a1", json={key: ANSWER, draft: DRAFT})
    client.post(f"/crva/{crva_id}/generate")
    client.put(f"/crva/{crva_id}/answers?step=a1", json={key: {**ANSWER, "value": "y"}})
    bundle = client.get(f"/crva/{crva_id}/versions/1").json()
    assert bundle["unconfirmed"] == [draft]
    assert bundle["answers"][key]["value"] == "x"
    assert bundle["crva"]["status"] == "generated"
    assert bundle["keyRisks"] == [] and bundle["priorityRiskIds"] == []
    assert bundle["terms"] == {"mappings": [], "confirmed": False}
    assert client.get(f"/crva/{crva_id}/versions/2").status_code == 404
    assert client.get(f"/crva/{crva_id}/versions/0").status_code == 404


def test_create_rejects_unknown_mode(client):
    assert client.post("/crva", json={**NEW_CRVA, "mode": "auto"}).status_code == 422


def test_unknown_crva_is_404(client):
    assert client.get("/crva/nope").status_code == 404
    assert client.patch("/crva/nope", json={"title": "x"}).status_code == 404
    assert client.delete("/crva/nope").status_code == 404


def test_missing_bearer_is_401(raw_client):
    assert raw_client.get("/crva", headers={"X-City-Id": "city-1"}).status_code == 401
    assert raw_client.get("/crva/taxonomy", headers={"X-City-Id": "city-1"}).status_code == 401


def test_missing_city_header_is_422(raw_client):
    assert raw_client.get("/crva", headers={"Authorization": "Bearer x"}).status_code == 422


def test_taxonomy_has_13_essential_sources(client):
    taxonomy = client.get("/crva/taxonomy").json()
    assert len(taxonomy["essentialSources"]) == 13
    assert taxonomy["essentialSources"][0]["n"] == 1
    assert taxonomy["essentialSources"][0]["usualNames"]
    scopes = {a["id"]: a["scope"] for a in taxonomy["areas"]}
    assert scopes["riverton_city"] == "city"
    assert scopes["meridia"] == "wider"
    shareable = {lic["id"]: lic["shareable"] for lic in taxonomy["licences"]}
    assert shareable == {"public": True, "open_cc_by": True, "internal": False}


def test_suggestions_match_taxonomy_and_contract():
    from app.contract.steps import SuggestionItem, STEPS

    suggestions = load_fixture("suggestions")
    assert set(suggestions) == set(STEPS)
    ids = {i["value"]["id"] for i in suggestions["e1"] + suggestions["d1"] if i["kind"] == "listItem"}
    for rows in load_fixture("taxonomy").values():
        for row in rows:
            if "id" in row:
                ids.add(row["id"])
            ids.update(sub["id"] for sub in row.get("subSectors", []))
    for step, items in suggestions.items():
        seen = set()
        for item in items:
            parsed = SuggestionItem.model_validate(item)
            assert parsed.model_dump(by_alias=True, exclude_unset=True) == item
            first, *entities, _ = parsed.key.split(".")
            assert first == step and entities and set(entities) <= ids, parsed.key
            if parsed.kind != "listItem":
                assert (parsed.key, parsed.kind) not in seen
                seen.add((parsed.key, parsed.kind))
            if parsed.no_evidence:
                assert parsed.value is None and parsed.citation is None
            else:
                assert parsed.citation.label and parsed.citation.document_id is None


def test_uploads_coverage_and_terms_fixtures():
    taxonomy = load_fixture("taxonomy")
    sources = load_fixture("sources")
    uploads = sources["uploads"]
    assert len(uploads) == 6
    for details in uploads.values():
        assert details["area"] in {a["id"] for a in taxonomy["areas"]}
        assert details["licence"] in {lic["id"] for lic in taxonomy["licences"]}
    assert [row["n"] for row in sources["coverage"]] == list(range(1, 14))
    for row in sources["coverage"]:
        for filename in row["matchedDocs"] + row["notFoundIn"]:
            assert row["n"] in uploads[filename]["covers"]
    ipcc = {t["id"] for t in taxonomy["ipccTerms"]}
    for row in sources["terms"]:
        assert row["status"] in {"ok", "choose"}
        assert (row["ipccTerm"] is None) == (row["status"] == "choose")
        assert {row["ipccTerm"], *row.get("choices", [])} - {None} <= ipcc


def test_extraction_fixture_is_a_3504_checked_result():
    result = sample()
    assert result["contractVersion"] == "1"
    assert result["adapter"] == {"id": "crva.risk_fields", "version": "0.1.0"}
    observed = {o["fieldId"] for o in result["observations"]}
    states = {f["fieldId"]: f["state"] for f in result["coverage"]["fields"]}
    assert set(states) == set(FIELD_IDS)
    assert {f for f, s in states.items() if s == "found"} == observed
    evidence_ids = {e["id"] for e in result["evidence"]}
    assert {o["claimEvidence"]["value"] for o in result["observations"]} == (evidence_ids)
    statuses = [o["verification"]["status"] for o in result["observations"]]
    assert statuses.count("needs_review") == 1
    assert result["issues"]
