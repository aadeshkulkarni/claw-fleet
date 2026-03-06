FROM node:20-alpine AS builder
RUN npm install -g pnpm@9

WORKDIR /build
COPY package.json pnpm-workspace.yaml pnpm-lock.yaml tsconfig.base.json .npmrc ./
COPY shared/package.json ./shared/
COPY runtime/package.json ./runtime/

RUN echo "node-linker=hoisted" >> .npmrc && \
    pnpm install --no-frozen-lockfile

COPY shared/tsconfig.json ./shared/
COPY shared/src ./shared/src
COPY runtime/tsconfig.json ./runtime/
COPY runtime/src ./runtime/src

RUN pnpm --filter @clawfleet/shared build && pnpm --filter @clawfleet/runtime build

FROM node:20-alpine
WORKDIR /app

COPY --from=builder /build/node_modules ./node_modules
COPY --from=builder /build/shared/dist ./node_modules/@clawfleet/shared/dist
COPY --from=builder /build/shared/package.json ./node_modules/@clawfleet/shared/package.json
COPY --from=builder /build/runtime/dist ./dist
COPY --from=builder /build/runtime/package.json ./

RUN mkdir -p /workspace

EXPOSE 4000
CMD ["node", "dist/index.js"]
