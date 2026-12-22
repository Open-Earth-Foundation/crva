# CRVA

Climate Risk and Vulnerability Assessment for the GCoM Digital Service. The assessment follows the [CRVA prototype](https://prototype-lab.openearth.dev/#/app/risk) and uses the [GDS design system](https://github.com/Open-Earth-Foundation/gds-ds).

## Repository layout

| Directory | Responsibility |
| --- | --- |
| [frontend](frontend) | Next.js 16, React Query, the typed API client and the manual and assisted screens. Clima chat, citations and draft controls live in [components/clima](frontend/src/components/clima). |
| [backend/app](backend/app) | FastAPI development service, city-scoped assessments, documents, suggestions, answers and frozen report versions. Adapted from the [CityCatalyst mock at 0ac351a1](https://github.com/Open-Earth-Foundation/CityCatalyst/tree/0ac351a1aac5bd3da833bfb1643c42a938cdeac4/crva). |
| [backend/domain](backend/domain) | TypeScript rules for A–E progress, risk matrices and report data, used by the screens. FastAPI decides whether a CRVA is complete; the progress rules here show the same result while the city types. |
| [ai](ai) | Python package for checked extraction results and offline evaluation conversion. FastAPI installs it locally through uv. It has no access to the assessment store. |
| [contracts](contracts) | TypeScript client types generated from the FastAPI schema, including the extraction result, and [the completeness cases](contracts/completeness-cases.json) that both test suites run. |

Use fictional documents only. The API accepts a development token and keeps state in memory until restart. The adapter returns sample data and never calls a model. The two processes are Next.js and FastAPI.

## Run locally

From the repository root, use Python 3.12+, uv and Node 24+. Start the API in one terminal.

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

Open [the Riverton hub](http://localhost:3000/cities/riverton/crva). The home page uses `CRVA_DEV_CITY_ID`. Only Riverton has sample data: any other city id starts empty and shows "Not provided" where the service has no data. Set `CRVA_DEMO=true` to show the sample documents and the autofill buttons. A separate CityCatalyst checkout is optional.

## Walk through the assessment

Use a WGS84 GeoJSON FeatureCollection up to 2 MB with 1–200 uniquely named Polygon or MultiPolygon features and up to 50,000 positions. Use the property `name` for district names. The browser converts boundaries to drawing paths. The mock saves these paths, names and the file name as assessment metadata, including in its raw version snapshots. The app excludes this metadata from report downloads. Replacing boundaries keeps existing area entries and matches them by name.

Open [Riverton](http://localhost:3000/cities/riverton/crva) and choose **Start a new CRVA**. Use fictional material. The mock retains file metadata in memory and uses Riverton examples for suggestions. Clima’s help panel uses local explanations. No live model or GIS service is connected.

1. Choose manual entry or select **Work with Clima** to consent. Neither method is preselected. Continue creates the assessment. Only assisted assessments with consent start extraction jobs and receive suggestions. Manual uploads return an empty jobs list. Upload a test PDF (up to 20 MB) or use the sample documents. Edit the details and declare coverage for each file. In assisted mode, validate coverage before continuing.
2. Follow **Next** through the 13 required steps. The step navigation also opens six optional steps. With `CRVA_DEMO=true`, **Autofill this screen** fills in sample data. Describe the area and confirm the terminology in A1. Sectors, groups and hazards determine the impact grids. In assisted mode the city sets ratings, reviews suggestions and orders its own priorities.
3. **Review** shows missing steps and unconfirmed core answers. You can generate a draft with gaps. After changing answers or source documents, select **Generate new version** before marking the report ready. Earlier downloads keep their original data. The report offers official, reviewer and public previews, downloads and print to PDF.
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

FastAPI owns the rules, and the Next.js route only forwards requests:

- `POST /crva/{id}/ready-to-report` refuses an incomplete CRVA, unconfirmed required answers and a version older than the saved answers or sources. The rules are in [completeness.py](backend/app/completeness.py). The screens follow them through [progress.ts](backend/domain/progress.ts); add a case to [completeness-cases.json](contracts/completeness-cases.json) when a rule changes.
- `partProgress` and `changedSinceVersion` on a CRVA are computed from what is saved.
- `DELETE /crva/{id}/levels/{key}` clears a level, and a priority ranking can have any length. Five are required only to finish E2.
- A version bundle holds the city profile, documents and source coverage as they were when it was generated.
- `previousAssessments` on a key risk keeps the judgement it had before its hazard, groups or sectors changed.

Keep the mock private. Production authentication, durable storage and external submission remain out of scope.

| Env var            | What                                              | Default                 |
| ------------------ | ------------------------------------------------- | ----------------------- |
| `CRVA_API_URL`     | The CRVA API                                      | `http://localhost:8082` |
| `CRVA_DEV_CITY_ID` | City the root page opens                          | none                    |
| `CRVA_DEV_TOKEN`   | Token sent to the API (stub; the mock takes any)  | `dev-token`             |
| `CRVA_DEMO`        | `true` shows the sample documents and autofill    | `false`                 |

All four are read on the server at request time, so Kubernetes can set them without a rebuild.

## Checks and contract updates

Run each suite independently from the repository root.

```bash
uv run --directory ai --locked python -m pytest -q
uv run --directory backend --locked pytest -q
uv run --directory backend --locked --with-requirements tests/contract/requirements.txt python -m pytest -q tests/contract/schema.py
uv run --directory backend --locked black --check app scripts tests ../ai/crva_ai ../ai/tests
npm --prefix frontend run verify
```

The separate schema check runs Schemathesis against the same app. To update its test dependencies, run `uv pip compile --universal --python-version 3.12 --no-annotate --no-header backend/tests/contract/requirements.in -o backend/tests/contract/requirements.txt`.

After a route or schema change, run the command below and commit changes to `contracts/crva.ts`. It uses uv to export the current FastAPI schema to `contracts/crva.openapi.json` before generating types. The JSON file stays local.

```bash
npm --prefix frontend run crva:types
```

## Docker and deploy

With `GITHUB_TOKEN` set in the environment, run `docker compose up --build` for the local stack. The ports are bound to loopback. The frontend build needs the root context for shared TypeScript rules and contracts.

```bash
docker build -f frontend/Dockerfile --secret id=github_token,env=GITHUB_TOKEN -t crva .
docker build -f backend/Dockerfile -t crva-backend .
```

- [CI](.github/workflows/ci.yml) checks the API, adapter, generated types and frontend. Pushes to `main` publish the frontend image to `ghcr.io/open-earth-foundation/crva`.
- The local backend image includes the AI package. The shared dev deployment still uses the external mock, which has none of the endpoints and checks added here, such as `GET /crva/city`. Do not deploy a new frontend tag there until the bundled backend is deployed too (CC-1449).
- `.github/workflows/deploy-dev.yml` deploys a tag to the shared dev EKS cluster (namespace `default`). It is manual and uses the org-level EKS dev secrets.
- `k8s/dev/crva.yml` runs `crva-dev` behind `crva-service-dev` (port 80), and points it at the CRVA mock, `crva-mock-service-dev`.
- The host `crva.openearth.dev` is a rule in the cluster's shared ingress (`ingress` in `default`), maintained by DevOps.
- The GHCR package `crva` must be public: the cluster has no pull secret for private images.

## Licence

[AGPL-3.0](./LICENSE), like CityCatalyst.
