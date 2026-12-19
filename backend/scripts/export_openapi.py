"""Write the mock's OpenAPI document to contracts/crva.openapi.json.

Run from backend/: uv run python scripts/export_openapi.py
"""

import json
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT))

from app.main import create_app  # noqa: E402


def build_openapi() -> dict:
    return create_app().openapi()


def format_schema(value, indent="") -> str:
    """Keep generated fragments together and split large objects by key for diffs."""
    flat = json.dumps(value, sort_keys=True, ensure_ascii=False)
    if not isinstance(value, dict) or len(flat) <= 1024:
        return flat
    pad = indent + "  "
    lines = [f"{json.dumps(key)}: {format_schema(value[key], pad)}" for key in sorted(value)]
    return "{\n" + pad + (",\n" + pad).join(lines) + "\n" + indent + "}"


if __name__ == "__main__":
    out = ROOT.parent / "contracts/crva.openapi.json"
    out.write_text(format_schema(build_openapi()) + "\n", newline="\n")
    print(f"Wrote {out}")
