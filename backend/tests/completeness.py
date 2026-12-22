"""The completeness cases both test suites run, as saved inputs."""

import json
from pathlib import Path

CASES = json.loads(
    (Path(__file__).parents[2] / "contracts" / "completeness-cases.json").read_text(encoding="utf-8")
)


def saved(case: dict, area: str) -> dict:
    """What the city saved in this case: the complete assessment with the case's changes."""

    def keys(entries: dict) -> dict:
        return {key.replace("{area}", area): value for key, value in entries.items()}

    complete, changes = CASES["complete"], case["changes"]
    inputs = {**complete, **changes}
    for name in ("answers", "levels"):
        merged = {**complete[name], **changes.get(name, {})}
        inputs[name] = {key: value for key, value in keys(merged).items() if value is not None}
    drafts = {key.replace("{area}", area) for key in case.get("drafts", [])}
    inputs["answers"] = {
        key: {
            "value": value,
            "origin": "aiDraft" if key in drafts else "user",
            "edited": False,
            "confirmed": key not in drafts,
        }
        for key, value in inputs["answers"].items()
    }
    return inputs
