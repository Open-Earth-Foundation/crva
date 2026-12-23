import json

import pytest
from fastapi.testclient import TestClient

from app.main import create_app
from app.mock.store import store
from tests.completeness import CASES, saved


@pytest.fixture(autouse=True)
def _mock_env(monkeypatch):
    monkeypatch.setenv("CRVA_MOCK_LATENCY", "0")
    monkeypatch.setenv("CRVA_MOCK_STEP_SECONDS", "0")
    store.clear()


@pytest.fixture
def raw_client():
    return TestClient(create_app())


@pytest.fixture
def client():
    with TestClient(create_app(), headers={"Authorization": "Bearer test", "X-City-Id": "riverton"}) as c:
        yield c


@pytest.fixture
def crva_id(client):
    """Id of a fresh Riverton CRVA owned by the sample city."""
    created = client.post(
        "/crva", json={"cityId": "riverton", "title": "Riverton CRVA", "mode": "clima", "aiConsent": True}
    )
    return created.json()["id"]


@pytest.fixture
def fill(client):
    """Save the shared complete assessment, so the CRVA can become Ready to Report."""

    def save(crva_id: str) -> None:
        inputs = saved(CASES["cases"][0], "riverton_city")
        root = f"/crva/{crva_id}"
        puts = {
            "terms": inputs["terms"],
            "adaptive-factors": inputs["adaptiveFactors"],
            "key-risks": inputs["keyRisks"],
            "priority-risks": {"ids": inputs["priorityRiskIds"]},
            **{f"levels/{key}": level for key, level in inputs["levels"].items()},
            **{
                f"answers?step={step}": {
                    k: v for k, v in inputs["answers"].items() if k.startswith(f"{step}.")
                }
                for step in {key.split(".")[0] for key in inputs["answers"]}
            },
        }
        for path, body in puts.items():
            response = client.put(f"{root}/{path}", json=body)
            assert response.status_code == 200, (path, response.text)

    return save


PDF = ("cap-2020.pdf", b"%PDF-1.4", "application/pdf")


def upload(client, crva_id, details=None, file=PDF, headers=None):
    data = {"details": json.dumps(details)} if details is not None else None
    r = client.post(f"/crva/{crva_id}/documents", files={"file": file}, data=data, headers=headers)
    assert r.status_code == 202, r.text
    return r.json()
