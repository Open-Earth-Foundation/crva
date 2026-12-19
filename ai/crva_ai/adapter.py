"""Read checked PDF Extractor results. The default example is synthetic."""

import copy
import json
import re
from functools import cache
from pathlib import Path

FIELD_IDS = (
    "A1.1",
    "A1.2a",
    "A2.1a",
    "A2.1b",
    "A2.4a",
    "A2.5a",
    "B1.2a",
    "C1.1a",
    "C1.2a",
    "D1.1a",
    "D1.2a",
    "E1.1a",
)

LOCAL = Path(__file__).resolve().parent / "local"

# File name pattern -> local fixture file (gitignored, made by crva_ai/convert_eval_run.py).
LOCAL_CITIES = (
    (re.compile(r"buenos.*aires", re.IGNORECASE), "buenos_aires.json"),
    (re.compile(r"seattle", re.IGNORECASE), "seattle.json"),
)


@cache
def sample() -> dict:
    return json.loads(
        Path(__file__).with_name("riverton.json").read_text(encoding="utf-8")
    )


def extraction_for(filename: str) -> dict:
    """The extraction result for an uploaded file name, as a fresh copy.

    A local Buenos Aires or Seattle result wins when its file exists and the
    name matches; every other upload gets the Riverton result.
    """
    for pattern, local_name in LOCAL_CITIES:
        path = LOCAL / local_name
        if pattern.search(filename) and path.is_file():
            return json.loads(path.read_text(encoding="utf-8"))
    return copy.deepcopy(sample())


def checked_result(
    filename: str, run_id: str, document_id: str, version: int, *, no_evidence: bool
) -> dict:
    result = extraction_for(filename)
    result["runId"] = run_id
    result["source"] = {"documentId": document_id, "version": version}
    if no_evidence:
        result["observations"] = []
        result["evidence"] = []
        result["issues"] = []
        result["coverage"]["pagesRead"] = []
        result["coverage"]["fields"] = [
            {"fieldId": f, "state": "not_found_in_scope"} for f in FIELD_IDS
        ]
        result["qualityStatus"] = "ok"
    return result
