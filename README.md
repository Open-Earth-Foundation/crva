# CRVA

Frontend for the Climate Risk and Vulnerability Assessment (CRVA) in the GCoM Digital Service. It turns the CRVA v1 prototype ([prototype-lab /app/risk](https://prototype-lab.openearth.dev/#/app/risk)) into a production app, built on the [GDS design system](https://github.com/Open-Earth-Foundation/gds-ds) and coded against the CRVA contract ([CC-1381](https://github.com/Open-Earth-Foundation/CityCatalyst/pull/3514)).

Stack: Next.js 16 (App Router), React Query, `@open-earth-foundation/gds-react` (Base UI + CSS Modules), i18next, Vitest.

## Run it locally

Requires Node 22 and a GitHub token with `read:packages`, because gds-ds is on GitHub Packages.

```bash
export GITHUB_TOKEN=$(gh auth token)   # or a personal access token with read:packages
npm install
cp env.example .env.local
npm run dev                            # http://localhost:3000
```

Run the [matching CRVA mock](https://github.com/Open-Earth-Foundation/CityCatalyst/tree/0ac351a1aac5bd3da833bfb1643c42a938cdeac4/crva) from CityCatalyst in a second terminal.

```bash
cd ../CityCatalyst/crva
uv sync
uv run uvicorn app.main:app --port 8082
```

`/` opens the hub for `CRVA_DEV_CITY_ID`. Any city id works with the mock, which starts empty and keeps data in memory until it restarts.

## Walk through the assessment

Open the [selected questions and interactive alternatives](docs/crva-questions.html) in Polish for the latest recordings and decisions. The impact grid displays full service names. In C1.3 or C2.3, try **Upload GeoJSON** with the [six fictional Riverton districts](docs/Riverton-districts.geojson). Select a hazard and click districts or check their names. The map is shared across the assessment. Assignments are separate for today and each 2050 scenario. Manual entry remains available.

Use a WGS84 GeoJSON FeatureCollection up to 2 MB with 1–200 uniquely named Polygon or MultiPolygon features and up to 50,000 positions. Use the property `name` for district names. The browser converts boundaries to drawing paths. The mock saves these paths, names and the file name as assessment metadata, including in its raw version snapshots. The app excludes this metadata from report downloads. Replacing boundaries keeps existing area entries and matches them by name.

Open the [original interactive walkthrough](docs/crva-review.html) in a browser to compare each step with Prototype Lab, watch the recordings and review seven product questions in English or Polish. It loads the screenshots and videos from [PR #2](https://github.com/Open-Earth-Foundation/crva/pull/2). No local services are needed to view it.

Open [Riverton](http://localhost:3000/cities/riverton/crva) and choose **Start a new CRVA**. Use fictional material. The mock stores uploaded files in memory and its suggested answers use sample Riverton evidence. Clima’s help panel uses local explanations. No live model or GIS service is connected.

1. Choose manual entry or select **Work with Clima** to consent. Neither method is preselected. Continue creates the assessment. Only the assisted mode requests suggestions. Upload a test PDF (up to 20 MB) or use the sample documents. Edit the details and declare coverage for each file. In assisted mode, validate coverage before continuing.
2. Follow **Next** through the 13 required steps. The step navigation also opens six optional steps. Try the explicit **Autofill this screen** action for sample data. Confirm the terminology in A1. Sectors, groups and hazards determine the impact grids. In assisted mode the city sets ratings, reviews suggestions and orders its own priorities.
3. **Review** shows missing steps and unconfirmed core answers. You can generate a draft with gaps. After adding, editing or removing source documents, select **Generate new version** before marking the report ready. Earlier downloads keep their original data. The report offers official, reviewer and public previews, downloads and print to PDF.
4. A complete current version can be marked **Ready to report** after confirmation. The mock locks that assessment. The handoff does not submit to GCoM, publish a report, send email or update HIAP.

The detail URL uses `?step=` for navigation, `?impact=` for a linked impact cell and `?version=` for generated results.

## How it talks to the CRVA API

```
browser -> /api/v1/city/{cityId}/crva/{path}   (this app's route handler)
        -> {CRVA_API_URL}/{path}                (the mock today, the real services later)
```

The browser only calls this app. The route handler adds `Authorization: Bearer` and `X-City-Id` and passes `content-type` and `X-Mock-Scenario` through. The path has the same shape as the CityCatalyst proxy, so switching to it later changes the base URL only.

- `src/lib/crva/contract.ts` is generated: `npm run crva:types`. The script pins a CityCatalyst commit (`CRVA_CONTRACT_REF`); bump it on purpose and commit the result.
- `src/lib/auth.ts` is a sign-in stub. It is the one place that changes when sign-in through the identity service / App SDK (CC-1186) is live.
- Mock scenarios (`happy`, `slow`, `failed`, `no_evidence`) are chosen with the `X-Mock-Scenario` request header.

The mock has no delete operation for levels, accepts a priority ranking only once it has five items, and omits the document inventory from version bundles. The client uses step-scoped answers for incomplete values (`.level_draft`, `.priority_draft`), prior judgements when the subject of a risk changes (`.assessment_history`), a hub progress summary (`.part_progress`) and a snapshot of source metadata at generation (`.source_inventory`). Version previews restore partial values, strip these internal records and never mix in later source changes. The server still needs to enforce readiness and publication rules before a production rollout.

| Env var            | What                                              | Default                 |
| ------------------ | ------------------------------------------------- | ----------------------- |
| `CRVA_API_URL`     | The CRVA API                                      | `http://localhost:8082` |
| `CRVA_DEV_CITY_ID` | City the root page opens                          | none                    |
| `CRVA_DEV_TOKEN`   | Token sent to the API (stub; the mock takes any)  | `dev-token`             |

All three are read on the server at request time, so Kubernetes can set them without a rebuild.

## Checks

```bash
npm run verify   # lint, typecheck, test, build: what CI runs
```

## Docker and deploy

```bash
docker build --secret id=github_token,env=GITHUB_TOKEN -t crva .
docker run -p 3000:3000 -e CRVA_API_URL=http://host.docker.internal:8082 -e CRVA_DEV_CITY_ID=riverton crva
```

- CI (`.github/workflows/ci.yml`) runs the checks on pull requests and on `main`, and pushes `ghcr.io/open-earth-foundation/crva` from `main`.
- `.github/workflows/deploy-dev.yml` deploys a tag to the shared dev EKS cluster (namespace `default`). It is manual and uses the org-level EKS dev secrets.
- `k8s/dev/crva.yml` runs `crva-dev` behind `crva-service-dev` (port 80), and points it at the CRVA mock, `crva-mock-service-dev`.
- The host `crva.openearth.dev` is a rule in the cluster's shared ingress (`ingress` in `default`), maintained by DevOps.
- The GHCR package `crva` must be public: the cluster has no pull secret for private images.

## Licence

[AGPL-3.0](./LICENSE), like CityCatalyst.
