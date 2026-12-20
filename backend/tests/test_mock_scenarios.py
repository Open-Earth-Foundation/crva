import asyncio
from unittest.mock import AsyncMock, call

from app.mock import scenarios
from app.mock.scenarios import resolve_scenario, run_status, simulate_latency, step_seconds
from app.mock.store import store


def test_completion_boundary():
    assert run_status(6, 2, "happy") == "completed"
    assert run_status(6, 2, "failed") == "failed"


def test_scenario_precedence_and_defaults(monkeypatch):
    monkeypatch.setenv("CRVA_MOCK_SCENARIO", "slow")
    assert resolve_scenario("failed") == "failed"
    assert resolve_scenario(None) == "slow"
    assert resolve_scenario("bogus") == "happy"
    monkeypatch.delenv("CRVA_MOCK_SCENARIO", raising=False)
    assert resolve_scenario(None) == "happy"


def test_step_duration(monkeypatch):
    monkeypatch.delenv("CRVA_MOCK_STEP_SECONDS", raising=False)
    assert step_seconds("happy") == 2
    monkeypatch.setenv("CRVA_MOCK_STEP_SECONDS", "3")
    assert step_seconds("slow") == 15


def test_latency(monkeypatch):
    sleep = AsyncMock()
    monkeypatch.setattr(scenarios.asyncio, "sleep", sleep)
    asyncio.run(simulate_latency("happy"))
    sleep.assert_not_called()
    monkeypatch.setenv("CRVA_MOCK_LATENCY", "1")
    monkeypatch.setattr(scenarios.random, "uniform", lambda a, b: 0.4)
    for mode in ("slow", "happy"):
        asyncio.run(simulate_latency(mode))
    assert sleep.await_args_list == [call(2.0), call(0.4)]


def test_reset_is_off_by_default(raw_client, monkeypatch):
    monkeypatch.delenv("CRVA_MOCK_ALLOW_RESET", raising=False)
    store.crvas["x"] = {"city_id": "city-1"}
    assert raw_client.post("/mock/reset").status_code == 404
    assert "x" in store.crvas


def test_reset_with_flag_and_hidden_from_openapi(raw_client, monkeypatch):
    monkeypatch.setenv("CRVA_MOCK_ALLOW_RESET", "1")
    store.crvas["x"] = {"city_id": "city-1"}
    assert raw_client.post("/mock/reset").status_code == 204
    assert not store.crvas
    assert "/mock/reset" not in raw_client.get("/openapi.json").json()["paths"]
