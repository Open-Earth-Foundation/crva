import json

from scripts.export_openapi import export_openapi


def test_health_needs_no_auth(raw_client):
    assert raw_client.get("/health").json() == {"status": "ok"}


def test_export_matches_served_schema(raw_client, tmp_path):
    path = tmp_path / "schema.json"
    export_openapi(path)
    assert json.loads(path.read_text(encoding="utf-8")) == raw_client.get("/openapi.json").json()


def test_contract_has_35_operations_plus_health(raw_client):
    paths = raw_client.get("/openapi.json").json()["paths"]
    operations = [
        (p, m) for p, item in paths.items() for m in item if m in {"get", "post", "put", "patch", "delete"}
    ]
    assert ("/health", "get") in operations
    assert not any(p.startswith("/mock") for p, _ in operations)
    assert len(operations) - 1 == 35
