"""Read the committed Riverton fixtures (see fixtures/README.md at the repo root)."""

import json
from functools import cache
from pathlib import Path
from typing import Any

# Shared with the frontend's demo buttons and tests, so they live outside the mock.
FIXTURES = Path(__file__).resolve().parents[4] / "fixtures" / "riverton"


@cache
def load_fixture(name: str) -> Any:
    """The cached data is shared. Copy it before making request-specific changes."""
    data = json.loads((FIXTURES / f"{name}.json").read_text(encoding="utf-8"))
    if name == "suggestions":
        data = {**load_fixture("context"), **data}
        return {step: list(drafts(items)) for step, items in data.items()}
    return data


def drafts(items):
    """Expand a level's evidence and its optional draft reason using the same citation."""
    for row in items:
        item = {"kind": "field", **row, "noEvidence": row["citation"] is None}
        reason = item.pop("reason", None)
        yield item
        if "reason" in row:
            yield {**item, "key": item["key"] + "_reason", "kind": "field", "value": reason}
