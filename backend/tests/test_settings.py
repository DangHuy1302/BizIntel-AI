import pytest
from pydantic import ValidationError

from app.services.settings import SettingsPatch, status_view
from test_api import SAMPLES, live


@pytest.mark.parametrize("invalid", [
    {}, {"default_locale": "fr"}, {"gemini_enabled": "true"}, {"gemini_enabled": 1},
    {"default_locale": None}, {"default_locale": "en", "gemini_enabled": None}, {"api_key": "synthetic"},
])
def test_settings_patch_rejects_invalid_fields(invalid):
    with pytest.raises(ValidationError):
        SettingsPatch.model_validate(invalid)


@pytest.mark.parametrize("enabled,key,model,state", [
    (False, "test-only-key", "configured-model", "disabled"),
    (True, "", "configured-model", "unconfigured"),
    (True, "test-only-key", " ", "unconfigured"),
    (True, "test-only-key", "configured-model", "configured"),
])
def test_gemini_status_serializes_only_public_preferences(monkeypatch, enabled, key, model, state):
    monkeypatch.setenv("GEMINI_API_KEY", key)
    monkeypatch.setenv("GEMINI_MODEL", model)
    values = status_view({"default_locale": "vi", "gemini_enabled": enabled}).model_dump()
    assert values == {"default_locale": "vi", "gemini_enabled": enabled, "gemini_status": state}


@pytest.fixture
def preferences(live):
    baseline = live.get("/settings")
    baseline.raise_for_status()
    saved = {key: baseline.json()[key] for key in ("default_locale", "gemini_enabled")}
    yield saved
    live.patch("/settings", json=saved).raise_for_status()


def test_settings_patch_is_partial_and_persists_between_requests(live, preferences):
    next_locale = "en" if preferences["default_locale"] == "vi" else "vi"
    response = live.patch("/settings", json={"default_locale": next_locale})
    response.raise_for_status()
    assert response.json()["default_locale"] == next_locale
    assert response.json()["gemini_enabled"] == preferences["gemini_enabled"]
    retrieved = live.get("/settings")
    assert retrieved.json() == response.json()
    assert set(retrieved.json()) == {"default_locale", "gemini_enabled", "gemini_status"}


def test_settings_origin_guard_and_copilot_local_fallback(live, preferences):
    denied = live.patch("/settings", headers={"Origin": "https://outside.example"}, json={"gemini_enabled": True})
    assert denied.status_code == 403
    assert live.patch("/settings", json={"gemini_enabled": True, "api_key": "test-only-key"}).status_code == 422
    disabled = live.patch("/settings", json={"default_locale": "en", "gemini_enabled": False})
    disabled.raise_for_status()
    assert disabled.json()["gemini_status"] == "disabled"
    uploaded = live.post("/datasets", files={"file": ("sales-demo.csv", (SAMPLES / "sales-demo.csv").read_bytes())})
    uploaded.raise_for_status()
    path = "/datasets/" + uploaded.json()["dataset"]["id"] + "/copilot"
    response = live.post(path, json={"mode": "gemini", "question": "What is revenue?"})
    response.raise_for_status()
    assert response.json()["fallback_reason"] == "gemini_disabled"
    assert response.json()["mode"] == "local" and response.json()["status"] == "answered"
    typed = live.post(path, json={"query": {"name": "get_overview", "arguments": {}}})
    typed.raise_for_status()
    assert typed.json()["locale"] == "en" and "Revenue" in typed.json()["answer"]
