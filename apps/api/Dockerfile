FROM node:22-alpine AS build
RUN apk add --no-cache libc6-compat python3 make g++ libstdc++
WORKDIR /workspace
RUN corepack enable && corepack prepare pnpm@10.15.0 --activate
COPY . .
RUN pnpm install --no-frozen-lockfile
RUN pnpm --filter @mnm/api build

FROM node:22-alpine AS production-dependencies
RUN apk add --no-cache libc6-compat python3 make g++ libstdc++
WORKDIR /workspace
RUN corepack enable && corepack prepare pnpm@10.15.0 --activate
COPY package.json pnpm-workspace.yaml .npmrc ./
COPY apps/api/package.json apps/api/package.json
COPY apps/web/package.json apps/web/package.json
RUN pnpm install --prod --no-frozen-lockfile --filter @mnm/api...

FROM node:22-alpine AS runtime
RUN apk add --no-cache libc6-compat libstdc++ openssl \
  && addgroup -S mnm \
  && adduser -S -G mnm mnm
WORKDIR /app
ENV NODE_ENV=production PORT=3001
COPY --from=production-dependencies --chown=mnm:mnm /workspace/node_modules ./node_modules
COPY --from=production-dependencies --chown=mnm:mnm /workspace/apps/api/node_modules ./apps/api/node_modules
COPY --from=build --chown=mnm:mnm /workspace/apps/api/dist ./apps/api/dist
WORKDIR /app/apps/api
USER mnm
EXPOSE 3001
HEALTHCHECK --interval=30s --timeout=5s --start-period=30s --retries=3 CMD node -e "fetch('http://127.0.0.1:3001/api/health').then(r=>process.exit(r.ok?0:1)).catch(()=>process.exit(1))"
CMD ["sh", "-c", "node dist/database/run-migrations.js && exec node dist/main.js"]
