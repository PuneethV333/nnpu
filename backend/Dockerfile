# syntax=docker/dockerfile:1

# --- Builder ---------------------------------------------------------------
FROM node:22-slim AS builder

WORKDIR /app

# Prisma/openssl certificate support for generate and build.
RUN apt-get update \
  && apt-get install -y --no-install-recommends openssl ca-certificates \
  && rm -rf /var/lib/apt/lists/*

# npm 10 (shipped with node:22-slim) rejects the lockfile; npm 11 accepts it.
RUN npm install -g npm@11

# Copy the Prisma inputs before npm ci: package.json's postinstall runs
# `prisma generate`, which loads prisma.config.ts and prisma/schema.prisma.
COPY package*.json ./
COPY prisma ./prisma
COPY prisma.config.ts ./
RUN npm ci

# Copy the source/build config, then build. nest-cli.json copies
# src/generated/prisma into dist/generated/prisma.
COPY tsconfig.json tsconfig.build.json nest-cli.json ./
COPY src ./src
COPY scripts ./scripts
RUN npm run build && npm prune --omit=dev --ignore-scripts

# --- Runtime ---------------------------------------------------------------
FROM node:22-slim AS runtime

WORKDIR /app

ENV NODE_ENV=production

RUN apt-get update \
  && apt-get install -y --no-install-recommends openssl ca-certificates \
  && rm -rf /var/lib/apt/lists/*

# Production node_modules (pruned in builder, so install scripts already ran)
# and the compiled app (including the generated Prisma client in dist).
COPY --from=builder /app/package*.json ./
COPY --from=builder /app/node_modules ./node_modules
COPY --from=builder /app/dist ./dist
COPY --from=builder /app/prisma ./prisma
COPY --from=builder /app/prisma.config.ts ./

USER node

# Do not hardcode a port: Cloud Run injects PORT, and main.ts binds 0.0.0.0.
CMD ["node", "dist/main"]
