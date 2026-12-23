import re

import pytest

from app.contract.steps import STEPS
from app.mock.store import store
from tests.completeness import CASES, saved
from tests.conftest import upload

ANSWER = {"value": "high", "origin": "user", "edited": True, "confirmed": True, "sourceLink": None}


@pytest.mark.parametrize("step", STEPS)
def test_suggestions_for_each_step(client, crva_id, step):
    r = client.get(f"/crva/{crva_id}/suggestions", params={"step": step})
    assert r.status_code == 200
    body = r.json()
    assert body["step"] == step and body["items"]
    assert {"key", "kind", "value", "citation", "noEvidence"} <= set(body["items"][0])


def test_unknown_step_is_422(client, crva_id):
    for path in ("suggestions", "answers"):
        r = client.get(f"/crva/{crva_id}/{path}", params={"step": "z9"})
        assert r.status_code == 422


def test_no_evidence_scenario_suggestions(client, crva_id):
    r = client.get(
        f"/crva/{crva_id}/suggestions", params={"step": "b12"}, headers={"X-Mock-Scenario": "no_evidence"}
    )
    items = r.json()["items"]
    assert items
    assert all(i["noEvidence"] and i["value"] is None and i["citation"] is None for i in items)
    normal = client.get(f"/crva/{crva_id}/suggestions", params={"step": "b12"})
    assert any(not i["noEvidence"] for i in normal.json()["items"])


def test_answers_merge_by_step(client, crva_id):
    url = f"/crva/{crva_id}/answers"
    assert client.get(url).json() == {}
    team = {"a1.riverton_city.team": ANSWER}
    heat = {"b12.extreme_heat.likelihood": ANSWER}
    flood = {"b12.river_flood.likelihood": {**ANSWER, "value": "low"}}
    client.put(url + "?step=a1", json=team)
    assert client.put(url + "?step=b12", json=heat).json() == heat
    assert client.put(url + "?step=b12", json=flood).json() == heat | flood
    assert client.get(url + "?step=b12").json() == heat | flood
    assert client.get(url).json() == team | heat | flood


@pytest.mark.parametrize(
    "query,key,answer",
    [
        ("", "a1.x.y", ANSWER),
        ("?step=a1", "b12.extreme_heat.likelihood", ANSWER),
        ("?step=a1", "a1.x.y", {**ANSWER, "origin": "robot"}),
        ("?step=a1", "a1.x.y", {**ANSWER, "edited": False, "confirmed": False}),
        ("?step=a1", "a1.x.y", {**ANSWER, "origin": "aiDraft", "confirmed": False}),
    ],
)
def test_invalid_answers(client, crva_id, query, key, answer):
    r = client.put(f"/crva/{crva_id}/answers{query}", json={key: answer})
    assert r.status_code == 422


def level_url(crva_id, key="b12.extreme_heat.likelihood"):
    return f"/crva/{crva_id}/levels/{key}"


@pytest.mark.parametrize(
    "key,body",
    [
        ("zz.a.b", {"value": "low"}),
        ("b12x.a.b", {"value": "low"}),
        ("b12.x.y", {"value": "huge"}),
        ("b12.x.y", {"value": "low", "confidence": "certain"}),
        ("b12.x.y", {"value": "N/A"}),
        ("b12.x.y", {"value": "N/A", "naReason": ""}),
        ("b12.x.y", {"value": "N/A", "naReason": "   "}),
    ],
)
def test_invalid_levels(client, crva_id, key, body):
    assert client.put(level_url(crva_id, key), json=body).status_code == 422


def risk(i):
    return {
        "id": f"r{i}",
        "name": f"Risk {i}",
        "hazardId": "extreme_heat",
        "sectorIds": [],
        "groupIds": ["older_people"],
        "basisCells": [],
        "expertNote": None,
        "cascading": False,
        "linkedRiskIds": [],
        "previousAssessments": [],
    }


def test_levels_read_back_by_step(client, crva_id):
    url = f"/crva/{crva_id}/levels"
    assert client.get(url).json() == {}
    assert client.get(url, params={"step": "b12"}).json() == {}
    heat = {"value": "high", "naReason": None, "reason": "Hot", "confidence": "low"}
    flood = {"value": "N/A", "naReason": "Not here", "reason": None, "confidence": None}
    a1 = {"value": "low", "naReason": None, "reason": None, "confidence": None}
    assert client.put(level_url(crva_id), json={"value": "dont_know"}).status_code == 200
    assert client.put(level_url(crva_id), json=heat).json() == heat
    client.put(level_url(crva_id, "b12.river_flood.likelihood"), json=flood)
    client.put(level_url(crva_id, "b11.x.y"), json=a1)
    b12 = {"b12.extreme_heat.likelihood": heat, "b12.river_flood.likelihood": flood}
    assert client.get(url, params={"step": "b12"}).json() == b12
    assert client.get(url, params={"step": "b11"}).json() == {"b11.x.y": a1}
    assert client.get(url).json() == {**b12, "b11.x.y": a1}
    assert client.get(url, params={"step": "z9"}).status_code == 422


def test_key_and_priority_risks_read_back(client, crva_id):
    key_url = f"/crva/{crva_id}/key-risks"
    prio_url = f"/crva/{crva_id}/priority-risks"
    assert client.get(key_url).json() == []
    assert client.get(prio_url).json() == {"ids": []}
    risks = [risk(i) for i in range(6)]
    risks[3]["hazardId"] = "river_flood"
    risks[1].update(
        sectorIds=["energy", "healthcare"],
        basisCells=["c11.extreme_heat.older_people.impact", "c22.medium.extreme_heat.energy.impact"],
        cascading=True,
        linkedRiskIds=["r2"],
    )
    assert client.put(key_url, json=risks).json() == risks
    ids = ["r5", "r0", "r1", "r2", "r3"]
    for invalid in [ids[1:] + ["nope"], ids[1:] + ["r3"]]:
        assert client.put(prio_url, json={"ids": invalid}).status_code == 422
        assert client.get(prio_url).json() == {"ids": []}
    for ranking in (ids[1:], [], ids):  # a ranking can be saved before it is long enough to report
        response = client.put(prio_url, json={"ids": ranking})
        assert response.status_code == 200 and response.json() == {"ids": ranking}
        assert client.get(prio_url).json() == {"ids": ranking}
    assert client.get(key_url).json() == risks
    assert client.get(prio_url).json() == {"ids": ids}
    kept = [risks[i] for i in (0, 1, 2, 5)]
    assert client.put(key_url, json=kept).json() == kept
    assert client.get(key_url).json() == kept
    assert client.get(prio_url).json() == {"ids": ["r5", "r0", "r1", "r2"]}
    client.put(key_url, json=[])
    assert client.get(prio_url).json() == {"ids": []}


def test_a_cleared_level_is_gone(client, crva_id):
    url, levels = level_url(crva_id), f"/crva/{crva_id}/levels"
    client.put(url, json={"value": "high"})
    client.put(level_url(crva_id, "b12.river_flood.likelihood"), json={"value": "low"})
    client.post(f"/crva/{crva_id}/generate")
    assert client.delete(url).status_code == 204
    assert list(client.get(levels).json()) == ["b12.river_flood.likelihood"]
    assert client.delete(url).status_code == 204
    assert client.delete(level_url(crva_id, "zz.a.b")).status_code == 422
    client.post(f"/crva/{crva_id}/generate")
    versions = [client.get(f"/crva/{crva_id}/versions/{n}").json()["levels"] for n in (1, 2)]
    assert ["b12.extreme_heat.likelihood" in frozen for frozen in versions] == [True, False]


@pytest.mark.parametrize(
    "path,item,keys",
    [
        ("key-risks", risk, ["e1.{}.today", "e1.{}.description", "e2.{}.why_it_matters"]),
        ("adaptive-factors", lambda i: factor(i), ["d1.{}.strength", "d1.{}.description"]),
    ],
    ids=["risk", "factor"],
)
def test_a_new_item_never_inherits_the_answers_of_a_removed_one(client, crva_id, path, item, keys):
    root = f"/crva/{crva_id}"
    first, second = item(1), item(11)  # one id is the start of the other
    client.put(f"{root}/{path}", json=[first, second])
    for owner in (first["id"], second["id"]):
        level, *answers = (key.format(owner) for key in keys)
        client.put(f"{root}/levels/{level}", json={"value": "high"})
        for key in answers:
            client.put(f"{root}/answers?step={key[:2]}", json={key: ANSWER})
    client.put(f"{root}/{path}", json=[second])
    client.put(f"{root}/{path}", json=[first, second])
    left = {**client.get(root + "/levels").json(), **client.get(root + "/answers").json()}
    assert sorted(left) == sorted(key.format(second["id"]) for key in keys)


def test_a_risk_keeps_its_previous_assessment(client, crva_id):
    before = {
        "risk": {key: risk(1)[key] for key in ("name", "hazardId", "sectorIds", "groupIds", "basisCells")}
        | {"expertNote": "Local knowledge"},
        "today": {"value": "high", "naReason": None, "reason": "Hot", "confidence": None},
        "in2050": None,
        "answers": {"e1.r1.description": ANSWER},
    }
    changed = {**risk(1), "hazardId": "river_flood", "previousAssessments": [before]}
    url = f"/crva/{crva_id}/key-risks"
    assert client.put(url, json=[changed]).json() == [changed]
    assert client.get(url).json() == [changed]


def test_delete_clears_assessment_data(client, crva_id):
    url = f"/crva/{crva_id}"
    upload(client, crva_id)
    client.post(url + "/source-coverage/validate")
    client.put(url + "/answers?step=a1", json={"a1.x.y": ANSWER})
    client.put(level_url(crva_id), json={"value": "low"})
    client.put(url + "/key-risks", json=[risk(1)])
    client.put(url + "/terms", json={"mappings": [], "confirmed": True})
    resources = [
        store.documents,
        store.runs,
        store.coverage,
        store.answers,
        store.levels,
        store.risks,
        store.terms,
    ]
    assert all(resources)
    assert client.delete(url).status_code == 204
    assert not any(resources)


def test_key_risk_requires_hazard_and_unique_id(client, crva_id):
    url = f"/crva/{crva_id}/key-risks"
    missing = risk(1)
    del missing["hazardId"]
    assert client.put(url, json=[missing]).status_code == 422
    assert client.put(url, json=[risk(1), risk(1)]).status_code == 422


def test_the_catalog_has_every_key_of_a_complete_assessment(client):
    fields = client.get("/crva/fields").json()
    patterns = [re.sub(r"\\{\w+\\}", r"[a-z0-9_]+", re.escape(field["key"])) for field in fields]
    complete = saved(CASES["cases"][0], "riverton_city")
    for key in [*complete["answers"], *complete["levels"]]:
        assert any(re.fullmatch(pattern, key) for pattern in patterns), key


def factor(i, effect="helps"):
    return dict(id=f"f{i}", name=f"Factor {i}", effect=effect, categoryId="governmental", hazardIds=[])


def test_adaptive_factors_replace_and_read_back(client, crva_id):
    url = f"/crva/{crva_id}/adaptive-factors"
    assert client.get(url).json() == []
    factors = [factor(1), {**factor(2, "holds"), "hazardIds": ["pluvial_flood"]}]
    assert client.put(url, json=factors).json() == factors
    assert client.get(url).json() == factors
    assert client.put(url, json=[factor(3)]).json() == [factor(3)]
    strength = {"value": "high", "naReason": None, "reason": None, "confidence": None}
    assert client.put(level_url(crva_id, "d1.f3.strength"), json=strength).json() == (strength)


@pytest.mark.parametrize(
    "factors",
    [
        [{**factor(1), "categoryId": "weather"}],
        [{**factor(1), "effect": "neutral"}],
        [{**factor(1), "hazardIds": ["meteor"]}],
        [factor(1), factor(1, "holds")],
    ],
    ids=str,
)
def test_bad_adaptive_factors_are_422(client, crva_id, factors):
    r = client.put(f"/crva/{crva_id}/adaptive-factors", json=factors)
    assert r.status_code == 422


def test_fields_list_every_step(client):
    assert len(STEPS) == 19
    fields = client.get("/crva/fields").json()
    assert {f["step"] for f in fields} == set(STEPS)
    assert all(f["kind"] in {"field", "list", "level"} and f["label"] for f in fields)
    keys = {f["key"]: f["kind"] for f in fields}
    assert keys["d1.{factor}.strength"] == "level"
    assert keys["e1.{keyRisk}.today"] == "level"
    assert keys["b22.{scenario}.{hazard}.timescale"] == "field"
    assert keys["c21.{scenario}.{hazard}.{group}.impact"] == "level"
    assert keys["e1.{keyRisk}.cascading_description"] == "field"
    assert not any(k.endswith("_reason") for k in keys)
    assert keys["a1.{area}.team"] == "list" and keys["c11.{area}.summary"] == "field"
    b12 = client.get("/crva/fields", params={"step": "b12"}).json()
    assert b12 and {f["step"] for f in b12} == {"b12"}


@pytest.mark.parametrize("step,endpoint", [("e1", "key-risks"), ("d1", "adaptive-factors")])
def test_proposed_list_items_save_as_they_are(client, crva_id, step, endpoint):
    result = client.get(f"/crva/{crva_id}/suggestions", params={"step": step}).json()
    items = [i["value"] for i in result["items"] if i["kind"] == "listItem"]
    assert items and client.put(f"/crva/{crva_id}/{endpoint}", json=items).status_code == 200


@pytest.mark.parametrize("origin", ["aiDraft", "city"])
def test_kept_drafts_and_city_data_start_unconfirmed(client, crva_id, origin):
    kept = {**ANSWER, "origin": origin, "edited": False, "confirmed": False}
    url = f"/crva/{crva_id}/answers"
    for confirmed in (False, True):
        body = {"a1.x.y": {**kept, "confirmed": confirmed}}
        assert client.put(url, params={"step": "a1"}, json=body).json() == body
        assert client.get(url).json() == body


@pytest.mark.parametrize(
    "change",
    [
        {"hazardId": ""},
        {"hazardId": ["river_flood", "pluvial_flood"]},
        {"hazardId": "meteor"},
        {"sectorIds": [], "groupIds": []},
        {"sectorIds": ["mining"]},
        {"groupIds": ["dragons"]},
        {"cascading": True, "linkedRiskIds": ["nope"]},
        {"cascading": True, "linkedRiskIds": ["r1"]},
        {"cascading": False, "linkedRiskIds": ["r2"]},
        {"basisCells": ["b12.extreme_heat.likelihood"]},
    ],
    ids=str,
)
def test_bad_key_risk_details_are_422(client, crva_id, change):
    r = client.put(f"/crva/{crva_id}/key-risks", json=[{**risk(1), **change}, risk(2)])
    assert r.status_code == 422
