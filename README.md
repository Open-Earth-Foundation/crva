# CRVA

Climate Risk and Vulnerability Assessment for the GCoM Digital Service. The assessment follows the [CRVA prototype](https://prototype-lab.openearth.dev/#/app/risk) and uses the [GDS design system](https://github.com/Open-Earth-Foundation/gds-ds).

## Repository layout

| Directory | Responsibility |
| --- | --- |
| [frontend](frontend) | Next.js 16, React Query, the typed API client and the manual and assisted screens. Clima chat, citations and draft controls live in [components/clima](frontend/src/components/clima). |
| [backend/app](backend/app) | FastAPI development service, city-scoped assessments, documents, suggestions, answers and frozen report versions. Adapted from the [CityCatalyst mock at 0ac351a1](https://github.com/Open-Earth-Foundation/CityCatalyst/tree/0ac351a1aac5bd3da833bfb1643c42a938cdeac4/crva). |
| [backend/domain](backend/domain) | Shared TypeScript rules for A–E progress, restoring drafts, source changes, risk matrices and report data. Next.js uses these rules for interactive previews and server-side readiness checks. |
| [ai](ai) | Python package for checked extraction results and offline evaluation conversion. FastAPI installs it locally through uv. It has no access to the assessment store. |
| [contracts](contracts) | OpenAPI exported from FastAPI and the generated TypeScript client types, including the extraction result schema. |

Use fictional documents only. The API accepts a development token and keeps state in memory until restart. The adapter returns sample data and never calls a model. The two processes are Next.js and FastAPI.

## Run locally

From the repository root, use Python 3.12+, uv and Node 22+. Start the API in one terminal.

```bash
uv run --directory backend --locked uvicorn app.main:app --host 127.0.0.1 --port 8082
```

In another terminal, set `GITHUB_TOKEN` to a GitHub token with `read:packages` for GDS. For PowerShell, use `$env:GITHUB_TOKEN = gh auth token` and `Copy-Item frontend/env.example frontend/.env.local` for the first two commands.

```bash
export GITHUB_TOKEN=$(gh auth token)
cp frontend/env.example frontend/.env.local
npm --prefix frontend ci
npm --prefix frontend run dev
```

Open [the Riverton hub](http://localhost:3000/cities/riverton/crva). The home page uses `CRVA_DEV_CITY_ID`. A separate CityCatalyst checkout is optional.

## Walk through the assessment

Open the [selected questions and interactive alternatives](docs/crva-questions.html) in Polish for the latest recordings and decisions. The impact grid displays full service names. In C1.3 or C2.3, try **Upload GeoJSON** with the [six fictional Riverton districts](docs/Riverton-districts.geojson). Select a hazard and click districts or check their names. The map is shared across the assessment. Assignments are separate for today and each 2050 scenario. Manual entry remains available.

Use a WGS84 GeoJSON FeatureCollection up to 2 MB with 1–200 uniquely named Polygon or MultiPolygon features and up to 50,000 positions. Use the property `name` for district names. The browser converts boundaries to drawing paths. The mock saves these paths, names and the file name as assessment metadata, including in its raw version snapshots. The app excludes this metadata from report downloads. Replacing boundaries keeps existing area entries and matches them by name.

Open the [original interactive walkthrough](docs/crva-review.html) in a browser to compare each step with Prototype Lab, watch the recordings and review seven product questions in English or Polish. It loads the screenshots and videos from [PR #2](https://github.com/Open-Earth-Foundation/crva/pull/2). No local services are needed to view it.

Open [Riverton](http://localhost:3000/cities/riverton/crva) and choose **Start a new CRVA**. Use fictional material. The mock retains file metadata in memory and uses Riverton examples for suggestions. Clima’s help panel uses local explanations. No live model or GIS service is connected.

1. Choose manual entry or select **Work with Clima** to consent. Neither method is preselected. Continue creates the assessment. Only assisted assessments with consent start extraction jobs and receive suggestions. Manual uploads return an empty jobs list. Upload a test PDF (up to 20 MB) or use the sample documents. Edit the details and declare coverage for each file. In assisted mode, validate coverage before continuing.
2. Follow **Next** through the 13 required steps. The step navigation also opens six optional steps. Try the explicit **Autofill this screen** action for sample data. Confirm the terminology in A1. Sectors, groups and hazards determine the impact grids. In assisted mode the city sets ratings, reviews suggestions and orders its own priorities.
3. **Review** shows missing steps and unconfirmed core answers. You can generate a draft with gaps. After adding, editing or removing source documents, select **Generate new version** before marking the report ready. Earlier downloads keep their original data. The report offers official, reviewer and public previews, downloads and print to PDF.
4. A complete current version can be marked **Ready to report** after confirmation. The mock locks that assessment. The handoff does not submit to GCoM, publish a report, send email or update HIAP.

With the sample Climate Action Plan, the backend maps checked observations A1.1 and A2.1a to the area description and location. The citation links to the document version, page and quote. Missing or unverified evidence leaves the draft empty. Other sample suggestions still come from the Riverton fixtures. The city owns the ratings and ranking. Loading a suggestion never writes an answer.

The detail URL uses `?step=` for navigation, `?impact=` for a linked impact cell and `?version=` for generated results.

## How it talks to the CRVA API

```
browser -> /api/v1/city/{cityId}/crva/{path}   (this app's route handler)
        -> {CRVA_API_URL}/{path}                (the mock today, the real services later)
```

The browser only calls this app. The route handler adds `Authorization: Bearer` and `X-City-Id` and passes `content-type` and `X-Mock-Scenario` through. The path has the same shape as the CityCatalyst proxy, so switching to it later changes the base URL only.

- [The API client](frontend/src/api) consumes [the generated types](contracts/crva.ts). The generator strips proxy-owned headers.
- [Sign-in](frontend/src/lib/auth.ts) is a development stub pending CC-1186.
- Mock scenarios (`happy`, `slow`, `failed`, `no_evidence`) are chosen with the `X-Mock-Scenario` request header.

The mock has no delete operation for levels, accepts a priority ranking only once it has five items, and omits the document inventory from version bundles. The client uses step-scoped answers for incomplete values (`.level_draft`, `.priority_draft`), prior judgements when the subject of a risk changes (`.assessment_history`), a hub progress summary (`.part_progress`) and a snapshot of source metadata at generation (`.source_inventory`). Version previews restore partial values, strip these internal records and never mix in later source changes. The Next.js route checks the latest frozen answers and sources before forwarding readiness. FastAPI also rejects changes to sources since generation. Keep the mock private. Calling FastAPI directly bypasses the Next.js completeness check. Production authentication, durable storage and external submission remain out of scope.

| Env var            | What                                              | Default                 |
| ------------------ | ------------------------------------------------- | ----------------------- |
| `CRVA_API_URL`     | The CRVA API                                      | `http://localhost:8082` |
| `CRVA_DEV_CITY_ID` | City the root page opens                          | none                    |
| `CRVA_DEV_TOKEN`   | Token sent to the API (stub; the mock takes any)  | `dev-token`             |

All three are read on the server at request time, so Kubernetes can set them without a rebuild.

## Checks and contract updates

Run each suite independently from the repository root.

```bash
uv run --directory ai --locked python -m pytest -q
uv run --directory backend --locked pytest -q
uv run --directory backend --locked black --check app scripts tests ../ai/crva_ai ../ai/tests
npm --prefix frontend run verify
```

After a route or schema change, regenerate both artifacts in order and commit them together.

```bash
uv run --directory backend --locked python scripts/export_openapi.py
npm --prefix frontend run crva:types
```

## Docker and deploy

With `GITHUB_TOKEN` set in the environment, run `docker compose up --build` for the local stack. The ports are bound to loopback. The frontend build needs the root context for shared TypeScript rules and contracts.

```bash
docker build -f frontend/Dockerfile --secret id=github_token,env=GITHUB_TOKEN -t crva .
docker build -f backend/Dockerfile -t crva-backend .
```

- [CI](.github/workflows/ci.yml) checks the API, adapter, generated types and frontend. Pushes to `main` publish the frontend image to `ghcr.io/open-earth-foundation/crva`.
- The local backend image includes the AI package. The shared dev deployment still uses the external mock. The new consent and source checks in FastAPI require the bundled backend.
- `.github/workflows/deploy-dev.yml` deploys a tag to the shared dev EKS cluster (namespace `default`). It is manual and uses the org-level EKS dev secrets.
- `k8s/dev/crva.yml` runs `crva-dev` behind `crva-service-dev` (port 80), and points it at the CRVA mock, `crva-mock-service-dev`.
- The host `crva.openearth.dev` is a rule in the cluster's shared ingress (`ingress` in `default`), maintained by DevOps.
- The GHCR package `crva` must be public: the cluster has no pull secret for private images.

## Licence

[AGPL-3.0](./LICENSE), like CityCatalyst.
