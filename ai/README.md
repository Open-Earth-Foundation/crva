# CRVA extraction adapter

The backend imports `crva_ai.adapter.checked_result` after checking the assessment mode and consent. The adapter returns the [ExtractionResult contract](../backend/app/contract/extraction.py) for one document version. The bundled example is synthetic Riverton data. No model, network connection or API credentials are required.

From the repository root, run `uv run --directory ai --locked python -m pytest -q`. This suite runs independently of FastAPI and Next.js.

## Optional offline evaluation

Use `uv run --directory ai --locked python -m crva_ai.convert_eval_run /absolute/path/to/run-1.json seattle` to convert a checked evaluation bundle. The other supported city is `buenos_aires`. With a local editable install, an upload with the matching city name in its filename selects that example. The mock otherwise falls back to Riverton.

Keep local results on a private development machine. Anyone with access to that mock could retrieve a matching fixture by filename. The `crva_ai/local/` directory is excluded from Git, Python packages and Docker builds. Never commit city PDFs or evaluation outputs.
