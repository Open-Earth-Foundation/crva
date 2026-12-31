# syntax=docker/dockerfile:1
FROM node:24-alpine AS deps
WORKDIR /app/frontend
COPY frontend/package.json frontend/package-lock.json frontend/.npmrc ./
# ds-auth is vendored until it is released to GitHub Packages (CC-1473).
COPY frontend/vendor/ ./vendor/
# gds-ds comes from GitHub Packages: pass a token with read:packages as a build secret.
RUN --mount=type=secret,id=github_token \
    GITHUB_TOKEN="$(cat /run/secrets/github_token)" npm ci

FROM node:24-alpine AS build
WORKDIR /app/frontend
COPY --from=deps /app/frontend/node_modules ./node_modules
COPY frontend/ ./
COPY backend/domain/ /app/backend/domain/
COPY fixtures/riverton/ /app/fixtures/riverton/
COPY contracts/crva.ts /app/contracts/crva.ts
ENV NEXT_TELEMETRY_DISABLED=1
RUN npm run build

FROM node:24-alpine AS run
WORKDIR /app
ENV NODE_ENV=production NEXT_TELEMETRY_DISABLED=1 PORT=3000 HOSTNAME=0.0.0.0
RUN addgroup -S -g 1001 app && adduser -S -u 1001 -G app app
COPY --from=build --chown=app:app /app/frontend/.next/standalone ./
COPY --from=build --chown=app:app /app/frontend/.next/static ./frontend/.next/static
USER app
EXPOSE 3000
CMD ["node", "frontend/server.js"]
