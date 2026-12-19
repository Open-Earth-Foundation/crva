from typing import Any

from fastapi import HTTPException


def load_fixture(name: str) -> Any:
    raise HTTPException(status_code=503, detail="Demo fixtures are unavailable")
