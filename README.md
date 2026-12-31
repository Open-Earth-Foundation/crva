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
- [Sign-in](frontend/src/lib/auth.ts) uses the identity service through the ds-auth SDK when `IDENTITY_ISSUER` is set. Then the token is the user's access token. Without it, the development token is sent. See [Sign-in](#sign-in).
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
| `CRVA_DEV_TOKEN`   | Token sent to the API while sign-in is off (the mock takes any) | `dev-token` |
| `CRVA_DEMO`        | `true` shows the sample documents and autofill    | `false`                 |
| `IDENTITY_ISSUER`  | The identity service. Set, it turns sign-in on    | none (sign-in off)      |
| `IDENTITY_CLIENT_ID` | This app's client at the identity service       | `crva-web`              |
| `CRVA_PUBLIC_ORIGIN` | This app's origin, as registered (required with sign-in) | none           |
| `CRVA_SESSION_SECRET` | Encrypts the session cookie, 32+ characters (required with sign-in) | none |

All of them are read on the server at request time, so Kubernetes can set them without a rebuild.

## Sign-in

With `IDENTITY_ISSUER` set, every page needs a signed-in user. The [ds-auth SDK](https://github.com/Open-Earth-Foundation/platform-contracts/tree/main/packages/ds-auth) runs on this app's server:

- `/auth/login` first tries a silent sign-in, so a user already signed in to another platform app comes straight back. With no identity session, it shows the identity sign-in page.
- `/auth/callback` checks the answer and keeps the tokens in an encrypted httpOnly cookie. The browser never sees them.
- The [proxy route](frontend/src/app/api/v1/city/[city]/crva/[...path]/route.ts) sends the user's access token to the API and refreshes it when needed. When the session has ended it answers 401, and the browser goes back to `/auth/login`.
- **Sign out** in the top bar posts to `/auth/logout`. That clears this app's session, revokes its refresh token and ends the identity session. The identity service also revokes the other apps' refresh tokens from that session, so they sign the user out at their next refresh, within 15 minutes.

The SDK is vendored in [frontend/vendor](frontend/vendor) until it is published to GitHub Packages.

To try it locally, run [core-identity-service](https://github.com/Open-Earth-Foundation/core-identity-service) on port 4000 (see its README) and register a public, first-party client `crva-web` with the redirect URIs `http://localhost:3004/auth/callback` and `http://localhost:3004/auth/signed-out`. Then add this to `frontend/.env.local` and start the app on port 3004:

```bash
IDENTITY_ISSUER=http://localhost:4000
CRVA_PUBLIC_ORIGIN=http://localhost:3004
CRVA_SESSION_SECRET=$(openssl rand -base64 32)   # paste the value
```

To try single sign-on between two apps, run a second copy on `http://127.0.0.1:3005` with its own client. Use another host name, not just another port: cookies ignore the port, so two apps on `localhost` would share one session cookie.

## Design system

The screens use [GDS](https://github.com/Open-Earth-Foundation/gds-ds) 1.0 (`@open-earth-foundation/gds-react` and `gds-tokens`). [layout.tsx](frontend/src/app/layout.tsx) loads its three stylesheets and sets `data-gds-tool="risk-assessment"`, which gives every screen the Risk Assessment colour. 1.0 has no dark mode.

Use the GDS component when there is one. `FileUpload`, `Citation`, `EvidenceBox`, `ProgressBar`, `StatusIcon`, `Steps`, `Select`, `IconButton` and `Icon` replaced the app's own versions.

| Still the app's own | Why |
| --- | --- |
| `<textarea>` | 1.0 has no multi-line field. It uses the TextField tokens in [globals.css](frontend/src/app/globals.css). |
| Upload, trash and chart icons | The 1.0 icon set has none of them. |
| District boundary drop area | The whole map panel takes a GeoJSON drop, also to replace a loaded map. `FileUpload.Dropzone` is a single zone. |
| Sub-steps (A1, A2.1…) and the phone step menu | `Steps` covers the parts. It sits on the tool ground, and the current part joins the sub-step pane. |
| Clima and Help panels, the header | Still the 0.1 layout, pending the Figma decision on `Drawer` and `TopBar` (CC-1458). |

A few things to know:

- **Choices.** [choice.tsx](frontend/src/components/choice.tsx) wraps GDS `Select` with the shape of a native select: a string value, and `""` for nothing chosen. A "Choose…" first option is the `placeholder`; where empty is an answer, such as "Not affected", it is an option.
- **Status is a Badge.** GDS `Tag` is for categories and provisional labels. A document's state (valid, details needed, not verified) is a `Badge`, through `StatusBadge` in [sources/shared.tsx](frontend/src/components/sources/shared.tsx).
- **Hidden labels.** A text, number or select field named only for assistive technology takes `hideLabel`. `RadioGroup` has no `hideLabel`, so it uses `FieldLabel` from [gds-helpers.tsx](frontend/src/components/gds-helpers.tsx).
- **Overrides.** [globals.css](frontend/src/app/globals.css) changes GDS in one way only: button and badge labels wrap, because GDS cuts them at about 40 characters and assessment labels and translations are longer. Don't style GDS's inner class names elsewhere; 1.0 moved several of them. A 0.1 override stopped dialogs from scrolling.
- **Tests.** Pick an option with `choose(field, "Label")` from [tests/form.tsx](frontend/tests/form.tsx). Base UI ignores a click on an option the pointer has not moved over, so `fireEvent.click` alone does nothing. A required field's name ends in "required": match it with `/^Hazard/`.
- **Old names.** `npm --prefix frontend run gds:check` runs `gds-migrate`, which fails on 0.1 token names, removed names and dark-mode leftovers. CI runs it.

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
