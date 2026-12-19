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

The app needs the CRVA mock running. It lives in CityCatalyst:

```bash
cd ../CityCatalyst/crva
uv sync
uv run uvicorn app.main:app --port 8082
```

`/` opens the hub for `CRVA_DEV_CITY_ID`. Any city id works with the mock, which starts empty and keeps data in memory until it restarts.

## How it talks to the CRVA API

```
browser -> /api/v1/city/{cityId}/crva/{path}   (this app's route handler)
        -> {CRVA_API_URL}/{path}                (the mock today, the real services later)
```

The browser only calls this app. The route handler adds `Authorization: Bearer` and `X-City-Id` and passes `content-type` and `X-Mock-Scenario` through. The path has the same shape as the CityCatalyst proxy, so switching to it later changes the base URL only.

- The frontend uses [generated client types](contracts/crva.ts). To regenerate them, save the API schema as `contracts/crva.openapi.json` and run `npm --prefix frontend run crva:types`.
- `src/lib/auth.ts` is a sign-in stub. It is the one place that changes when sign-in through the identity service / App SDK (CC-1186) is live.
- Mock scenarios (`happy`, `slow`, `failed`, `no_evidence`) are chosen with the `X-Mock-Scenario` request header.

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
