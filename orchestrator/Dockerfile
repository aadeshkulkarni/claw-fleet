FROM node:20-alpine AS builder
RUN npm install -g pnpm@9

WORKDIR /build
COPY package.json pnpm-workspace.yaml pnpm-lock.yaml tsconfig.base.json .npmrc ./
COPY shared/package.json ./shared/
COPY orchestrator/package.json ./orchestrator/

RUN echo "node-linker=hoisted" >> .npmrc && \
    pnpm install --no-frozen-lockfile

COPY shared/tsconfig.json ./shared/
COPY shared/src ./shared/src
COPY orchestrator/tsconfig.json ./orchestrator/
COPY orchestrator/src ./orchestrator/src

RUN pnpm --filter @clawfleet/shared build && pnpm --filter @clawfleet/orchestrator build

FROM node:20-alpine
WORKDIR /app

COPY --from=builder /build/node_modules ./node_modules
COPY --from=builder /build/shared/dist ./node_modules/@clawfleet/shared/dist
COPY --from=builder /build/shared/package.json ./node_modules/@clawfleet/shared/package.json
COPY --from=builder /build/orchestrator/dist ./dist
COPY --from=builder /build/orchestrator/package.json ./

RUN mkdir -p /data /data/workspaces

EXPOSE 3001
CMD ["node", "dist/index.js"]
