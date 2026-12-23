FROM ghcr.io/astral-sh/uv:python3.12-bookworm-slim
WORKDIR /app/backend
COPY ai/pyproject.toml /app/ai/
COPY ai/crva_ai/ /app/ai/crva_ai/
COPY backend/pyproject.toml backend/uv.lock ./
RUN uv sync --locked --no-dev --no-editable
COPY backend/app/ ./app/
COPY fixtures/riverton/ /app/fixtures/riverton/
USER 10001
EXPOSE 8082
CMD [".venv/bin/uvicorn", "app.main:app", "--host", "0.0.0.0", "--port", "8082"]
