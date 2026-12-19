"""Export the FastAPI schema for local use and TypeScript generation."""

import json
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT))

from app.main import app  # noqa: E402


def export_openapi(path: Path) -> None:
    path.write_text(
        json.dumps(app.openapi(), ensure_ascii=False, sort_keys=True, indent=2) + "\n", encoding="utf-8"
    )


if __name__ == "__main__":
    export_openapi(ROOT.parent / "contracts/crva.openapi.json")
