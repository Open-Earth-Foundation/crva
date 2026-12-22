from fastapi import Depends, FastAPI

from app.deps import city_id, require_bearer
from app.mock.scenarios import scenario
from app.routes import assessment, coverage, documents, extraction, ops, reference, steps, terms, versions


def create_app() -> FastAPI:
    app = FastAPI(title="CRVA mock", version="0.1.0")

    @app.get("/health")
    def health() -> dict[str, str]:
        return {"status": "ok"}

    app.include_router(ops.router)
    # reference first: /crva/taxonomy, /crva/city and /crva/fields must match before /crva/{crva_id}.
    dependencies = [Depends(require_bearer), Depends(city_id), Depends(scenario)]
    for module in (reference, assessment, versions, documents, extraction, coverage, steps, terms):
        app.include_router(module.router, dependencies=dependencies)

    return app


app = create_app()
