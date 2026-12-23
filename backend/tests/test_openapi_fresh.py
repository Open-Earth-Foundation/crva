import json

from scripts.export_openapi import export_openapi


def test_health_needs_no_auth(raw_client):
    assert raw_client.get("/health").json() == {"status": "ok"}


def test_export_matches_served_schema(raw_client, tmp_path):
    path = tmp_path / "schema.json"
    export_openapi(path)
    schema = raw_client.get("/openapi.json").json()
    assert json.loads(path.read_text(encoding="utf-8")) == schema
    assert "get" in schema["paths"]["/health"]
    assert not any(path.startswith("/mock") for path in schema["paths"])
