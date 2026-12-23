FROM oven/bun:1.4.4 AS deps
WORKDIR /app
COPY package.json bun.lock ./
RUN bun install --frozen-lockfile

FROM oven/bun:1.4.4 AS runtime-deps
WORKDIR /app
COPY package.json bun.lock ./
RUN bun install --production --frozen-lockfile

FROM node:24-bookworm-slim AS build
WORKDIR /app
COPY --from=deps /app/node_modules ./node_modules
COPY . .
ENV ASTRO_TELEMETRY_DISABLED=1
RUN node node_modules/astro/bin/astro.mjs build

FROM node:24-bookworm-slim
WORKDIR /app
COPY --from=build /app/dist ./dist
COPY --from=runtime-deps /app/node_modules ./node_modules
COPY package.json ./
RUN mkdir .plans && chown node:node .plans
ENV HOST=0.0.0.0 PORT=4110 NODE_ENV=production
USER node
CMD ["node","dist/server/entry.mjs"]
