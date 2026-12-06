FROM node:22-bookworm-slim AS build
WORKDIR /app
RUN corepack enable
COPY package.json pnpm-workspace.yaml pnpm-lock.yaml tsconfig.base.json ./
COPY packages ./packages
COPY apps ./apps
RUN pnpm install --frozen-lockfile
RUN pnpm typecheck && pnpm test && pnpm build
ARG INCLUDE_SRD=0
RUN mkdir -p /app/content && if [ "$INCLUDE_SRD" = "1" ]; then pnpm --filter @loreforge/server exec tsx src/import-open5e.ts /app/content/compendium.json; fi

FROM node:22-bookworm-slim AS runtime
WORKDIR /app
ENV NODE_ENV=production PORT=3000 DB_PATH=/data/loreforge.sqlite WEB_ROOT=/app/apps/web/dist
COPY --from=build --chown=node:node /app /app
RUN mkdir /data && chown node:node /data
USER node
EXPOSE 3000
HEALTHCHECK --interval=30s --timeout=5s --start-period=15s CMD node -e "fetch('http://127.0.0.1:3000/health').then(r=>{if(!r.ok)process.exit(1)}).catch(()=>process.exit(1))"
WORKDIR /app/apps/server
CMD ["node","--import","tsx","src/main.ts"]
