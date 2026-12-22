import pytest

from app.completeness import Assessment, missing_steps, part_progress, unconfirmed_answers
from app.contract.steps import AdaptiveFactor, Answer, KeyRisk, LevelSet, TermsSave
from app.mock.cities import area_id, taxonomy_for
from app.mock.store import store
from tests.completeness import CASES, saved


def assessment(inputs: dict, city: str = "riverton") -> Assessment:
    return Assessment(
        answers={key: Answer.model_validate(value) for key, value in inputs["answers"].items()},
        levels={key: LevelSet.model_validate(value) for key, value in inputs["levels"].items()},
        terms=TermsSave.model_validate(inputs["terms"]),
        adaptive_factors=[AdaptiveFactor.model_validate(item) for item in inputs["adaptiveFactors"]],
        key_risks=[KeyRisk.model_validate(item) for item in inputs["keyRisks"]],
        priority_risk_ids=inputs["priorityRiskIds"],
        taxonomy=taxonomy_for(city),
        area=area_id(city),
        assisted=inputs["assisted"],
    )


@pytest.mark.parametrize("city", ["riverton", "krakow"])
@pytest.mark.parametrize("case", CASES["cases"], ids=lambda case: case["name"])
def test_shared_cases(case, city):
    area = area_id(city)
    crva = assessment(saved(case, area), city)
    assert missing_steps(crva) == case["missingSteps"]
    assert unconfirmed_answers(crva) == sorted(k.replace("{area}", area) for k in case["unconfirmed"])


@pytest.mark.parametrize("value", [None, 7, True, "text", ["text"], [1], {"bands": "x"}, [{"band": []}], {}])
def test_unexpected_answer_values_are_incomplete_not_errors(value):
    inputs = saved(CASES["cases"][0], "riverton_city")
    for answer in inputs["answers"].values():
        answer["value"] = value
    crva = assessment(inputs)
    assert "a22" in missing_steps(crva) and "b12" in missing_steps(crva)
    assert unconfirmed_answers(crva) == []


def test_progress_counts_required_steps():
    crva = assessment(saved({"changes": {"priorityRiskIds": [], "answers": {}}}, "riverton_city"))
    assert part_progress(crva) == {"A": 100, "B": 100, "C": 100, "D": 100, "E": 50}


def ready(client, crva_id):
    return client.post(f"/crva/{crva_id}/ready-to-report")


def test_only_a_complete_generated_version_is_ready_to_report(client, crva_id, fill):
    root = f"/crva/{crva_id}"
    assert ready(client, crva_id).status_code == 409  # nothing generated yet
    client.post(root + "/generate")
    empty = ready(client, crva_id)
    assert empty.status_code == 409 and "'a1'" in empty.json()["detail"]
    fill(crva_id)
    stale = ready(client, crva_id)
    assert stale.status_code == 409 and "answers changed" in stale.json()["detail"]
    client.post(root + "/generate")
    draft = {"value": "Draft", "origin": "aiDraft", "edited": False, "confirmed": False}
    key = "c21.medium.summary"
    client.put(root + "/answers?step=c21", json={key: draft})
    client.post(root + "/generate")
    unconfirmed = ready(client, crva_id)
    assert unconfirmed.status_code == 409 and key in unconfirmed.json()["detail"]
    client.put(root + "/answers?step=c21", json={key: {**draft, "confirmed": True}})
    client.post(root + "/generate")
    assert ready(client, crva_id).status_code == 200


def test_progress_follows_the_saved_answers(client, crva_id, fill):
    url = f"/crva/{crva_id}"
    assert client.get(url).json()["partProgress"] == dict.fromkeys("ABCDE", 0)
    fill(crva_id)
    full = dict.fromkeys("ABCDE", 100)
    assert client.get(url).json()["partProgress"] == full
    assert client.get("/crva").json()[0]["partProgress"] == full
    client.delete(f"{url}/levels/b12.extreme_heat.likelihood")
    assert client.get(url).json()["partProgress"]["B"] == 50


def test_changes_after_a_version_are_reported_until_the_next_one(client, crva_id, fill):
    url = f"/crva/{crva_id}"

    def changed():
        return client.get(url).json()["changedSinceVersion"]

    fill(crva_id)
    assert changed() == []
    client.post(url + "/generate")
    assert changed() == []
    client.patch(url, json={"resumeStep": "e2"})
    assert changed() == []
    levels = f"{url}/levels/b12.extreme_heat.likelihood"
    client.put(levels, json={"value": "low"})
    assert changed() == ["answers"]
    client.put(levels, json={"value": "medium"})
    assert changed() == []
    client.patch(url, json={"title": "Renamed"})
    assert changed() == ["answers"]
    client.post(url + "/generate")
    assert changed() == []
    assert client.get(url + "/versions/1").json()["crva"]["title"] == "Riverton CRVA"


def test_nothing_changes_after_ready_to_report(client, crva_id, fill):
    from tests.conftest import upload

    root = f"/crva/{crva_id}"
    document = upload(client, crva_id)["document"]["documentId"]
    fill(crva_id)
    client.post(root + "/generate")
    assert ready(client, crva_id).status_code == 200
    before = {name: str(getattr(store, name)) for name in ("answers", "levels", "risks", "terms", "coverage")}
    request = {"coreSource": 4, "toName": "A", "toEmail": "a@example.org", "message": "Please"}
    writes = [
        client.patch(root, json={"title": "Changed"}),
        client.put(root + "/answers?step=a1", json={}),
        client.put(root + "/levels/b12.extreme_heat.likelihood", json={"value": "low"}),
        client.delete(root + "/levels/b12.extreme_heat.likelihood"),
        client.put(root + "/key-risks", json=[]),
        client.put(root + "/priority-risks", json={"ids": []}),
        client.put(root + "/adaptive-factors", json=[]),
        client.put(root + "/terms", json={"mappings": [], "confirmed": False}),
        client.post(root + "/documents", files={"file": ("new.pdf", b"%PDF-1.4", "application/pdf")}),
        client.patch(f"/documents/{document}", json={"title": "Changed"}),
        client.delete(f"/documents/{document}"),
        client.post(root + "/source-coverage/validate"),
        client.post(root + "/source-requests", json=request),
        client.post(root + "/generate"),
        client.post(root + "/ready-to-report"),
        client.delete(root),
    ]
    assert [response.status_code for response in writes] == [409] * len(writes)
    assert before == {name: str(getattr(store, name)) for name in before}
    assert client.get(root).json()["title"] == "Riverton CRVA"
    assert client.get(f"/documents/{document}").status_code == 200
