# syntax=docker/dockerfile:1
# Multi-stage build for the Next.js app. Used by `docker compose --profile app up --build`.

# Debian slim, not Alpine: ONNX Runtime (local AI-memory embeddings) ships glibc-only native libraries that fail on musl.
ARG NODE_VERSION=24-bookworm-slim

# Dependencies layer: only re-runs when a workspace manifest or the pnpm lockfile changes.
FROM node:${NODE_VERSION} AS deps
WORKDIR /app
RUN corepack enable
COPY package.json pnpm-lock.yaml pnpm-workspace.yaml ./
COPY scripts/ensure-pnpm-shim.mjs ./scripts/ensure-pnpm-shim.mjs
# pnpm refuses to install without the patches the lockfile names.
COPY patches ./patches
COPY apps/web/package.json ./apps/web/package.json
COPY apps/mobile/package.json ./apps/mobile/package.json
COPY packages/api-client/package.json ./packages/api-client/package.json
COPY packages/logic/package.json ./packages/logic/package.json
COPY packages/types/package.json ./packages/types/package.json
COPY packages/validation/package.json ./packages/validation/package.json
# ONNX Runtime (local AI-memory embeddings) runs on the CPU: skip its optional CUDA download (~100 MB of GPU libraries).
ENV ONNXRUNTIME_NODE_INSTALL=skip
RUN --mount=type=cache,target=/root/.local/share/pnpm/store pnpm install --frozen-lockfile

FROM node:${NODE_VERSION} AS builder
WORKDIR /app
RUN corepack enable
ENV NEXT_TELEMETRY_DISABLED=1
COPY --from=deps /app/node_modules ./node_modules
COPY --from=deps /app/apps/web/node_modules ./apps/web/node_modules
COPY . .
# The build needs no secrets: every server setting is read at runtime. The one value baked in is the site's public address
# (NEXT_PUBLIC_SITE_URL), which link previews and the web manifest need as an absolute URL. The Next.js compiler cache is kept between builds.
# NEXT_PUBLIC_APP_URL is the app's own address when it lives on a different host than the website (empty = one host).
ARG NEXT_PUBLIC_SITE_URL=""
ARG NEXT_PUBLIC_APP_URL=""
# The help center's own host (help.naazhi.app); empty = it is served at /help on the website.
ARG NEXT_PUBLIC_HELP_URL=""
# Firebase Analytics web config: public values, baked into the browser bundle. Empty = analytics stays off.
ARG NEXT_PUBLIC_FIREBASE_API_KEY=""
ARG NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN=""
ARG NEXT_PUBLIC_FIREBASE_PROJECT_ID=""
ARG NEXT_PUBLIC_FIREBASE_STORAGE_BUCKET=""
ARG NEXT_PUBLIC_FIREBASE_MESSAGING_SENDER_ID=""
ARG NEXT_PUBLIC_FIREBASE_APP_ID=""
ARG NEXT_PUBLIC_FIREBASE_MEASUREMENT_ID=""
ARG NEXT_PUBLIC_CLARITY_PROJECT_ID=""
ENV NEXT_PUBLIC_SITE_URL=${NEXT_PUBLIC_SITE_URL}
ENV NEXT_PUBLIC_APP_URL=${NEXT_PUBLIC_APP_URL}
ENV NEXT_PUBLIC_HELP_URL=${NEXT_PUBLIC_HELP_URL}
ENV NEXT_PUBLIC_FIREBASE_API_KEY=${NEXT_PUBLIC_FIREBASE_API_KEY}
ENV NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN=${NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN}
ENV NEXT_PUBLIC_FIREBASE_PROJECT_ID=${NEXT_PUBLIC_FIREBASE_PROJECT_ID}
ENV NEXT_PUBLIC_FIREBASE_STORAGE_BUCKET=${NEXT_PUBLIC_FIREBASE_STORAGE_BUCKET}
ENV NEXT_PUBLIC_FIREBASE_MESSAGING_SENDER_ID=${NEXT_PUBLIC_FIREBASE_MESSAGING_SENDER_ID}
ENV NEXT_PUBLIC_FIREBASE_APP_ID=${NEXT_PUBLIC_FIREBASE_APP_ID}
ENV NEXT_PUBLIC_FIREBASE_MEASUREMENT_ID=${NEXT_PUBLIC_FIREBASE_MEASUREMENT_ID}
ENV NEXT_PUBLIC_CLARITY_PROJECT_ID=${NEXT_PUBLIC_CLARITY_PROJECT_ID}
RUN --mount=type=cache,target=/app/apps/web/.next/cache pnpm build:web
# Transformers.js (AI-memory embeddings) loads ONNX Runtime and sharp in ways output tracing misses; copy them in whole.
RUN node scripts/docker/copy-runtime-deps.mjs apps/web/.next/standalone @huggingface/transformers

FROM node:${NODE_VERSION} AS runner
WORKDIR /app
ENV NODE_ENV=production NEXT_TELEMETRY_DISABLED=1 PORT=3000 HOSTNAME=0.0.0.0
RUN groupadd --system app && useradd --system --gid app --no-create-home app
# Copy order: least to most frequently changing, so a code change only invalidates the last layers.
COPY --from=builder --chown=app:app /app/apps/web/public ./apps/web/public
COPY --from=builder --chown=app:app /app/apps/web/package.json ./apps/web/package.json
COPY --from=builder --chown=app:app /app/apps/web/.next/static ./apps/web/.next/static
COPY --from=builder --chown=app:app /app/apps/web/.next/standalone ./
# The migration runner and the SQL files are tiny; shipping them in this image lets the one-shot `migrate` service reuse it
# (the standalone build already contains `pg`) instead of building and storing a second ~900 MB image.
COPY --chown=app:app scripts/db ./scripts/db
COPY --chown=app:app db ./db
USER app
EXPOSE 3000
HEALTHCHECK --interval=30s --timeout=5s --start-period=20s --retries=3 \
  CMD node -e "fetch('http://127.0.0.1:3000/').then((r)=>process.exit(r.status<500?0:1),()=>process.exit(1))"
CMD ["node", "apps/web/server.js"]
