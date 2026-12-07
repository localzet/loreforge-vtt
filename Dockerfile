FROM node:22-trixie-slim AS build
WORKDIR /app
RUN corepack enable
COPY package.json pnpm-workspace.yaml pnpm-lock.yaml tsconfig.base.json ./
COPY packages ./packages
COPY apps ./apps
COPY scripts/build-runtime.mjs ./scripts/build-runtime.mjs
RUN pnpm install --frozen-lockfile
RUN pnpm typecheck && pnpm test && pnpm build && node scripts/build-runtime.mjs
ARG INCLUDE_SRD=0
RUN mkdir -p /app/content && if [ "$INCLUDE_SRD" = "1" ]; then pnpm --filter @loreforge/server exec tsx src/import-open5e.ts /app/content/compendium.json; fi

# Install only production workspace dependencies. Compile TypeScript in build;
# tsx/esbuild are not needed by the running application.
FROM node:22-trixie-slim AS runtime-files
WORKDIR /app
RUN corepack enable
COPY package.json pnpm-workspace.yaml pnpm-lock.yaml ./
COPY apps/server/package.json ./apps/server/package.json
COPY apps/web/package.json ./apps/web/package.json
COPY packages/contracts/package.json ./packages/contracts/package.json
COPY packages/geometry/package.json ./packages/geometry/package.json
COPY packages/rules-dnd5e/package.json ./packages/rules-dnd5e/package.json
RUN pnpm --filter @loreforge/server... install --prod --frozen-lockfile
COPY --from=build /app/apps/server/dist ./apps/server/dist
COPY --from=build /app/apps/web/dist ./apps/web/dist
COPY --from=build /app/packages/contracts/dist ./packages/contracts/dist
COPY --from=build /app/packages/geometry/dist ./packages/geometry/dist
COPY --from=build /app/content ./content
RUN node --input-type=module -e 'import {readFileSync,writeFileSync} from "node:fs"; for(const path of ["packages/contracts/package.json","packages/geometry/package.json","apps/server/package.json"]){const p=JSON.parse(readFileSync(path,"utf8"));if(p.exports)p.exports="./dist/index.js";if(p.dependencies)delete p.dependencies.tsx;delete p.devDependencies;delete p.scripts;writeFileSync(path,JSON.stringify(p));}' \
 && rm -rf node_modules/.pnpm/tsx@* node_modules/.pnpm/esbuild@* node_modules/.pnpm/@esbuild+* node_modules/.pnpm/node_modules/tsx node_modules/.pnpm/node_modules/esbuild apps/server/node_modules/tsx apps/server/node_modules/.bin \
 && rm -f pnpm-lock.yaml pnpm-workspace.yaml node_modules/.pnpm/lock.yaml node_modules/.modules.yaml \
 && node --input-type=module -e 'await import("./apps/server/dist/app.js");console.log("Compiled server imports verified")'

# No npm, Corepack, pnpm, TypeScript or Go-based esbuild in the final image.
FROM debian:trixie-slim AS runtime
RUN apt-get update && apt-get upgrade -y && apt-get install -y --no-install-recommends ca-certificates libstdc++6 libatomic1 && rm -rf /var/lib/apt/lists/* \
 && groupadd --gid 1000 node && useradd --uid 1000 --gid 1000 --create-home --shell /usr/sbin/nologin node \
 && mkdir /data && chown node:node /data
COPY --from=build /usr/local/bin/node /usr/local/bin/node
WORKDIR /app
ENV NODE_ENV=production PORT=3000 DB_PATH=/data/loreforge.sqlite WEB_ROOT=/app/apps/web/dist
COPY --from=runtime-files --chown=node:node /app /app
USER node
RUN node --version && node --input-type=module -e 'await import("./apps/server/dist/app.js")'
EXPOSE 3000
HEALTHCHECK --interval=30s --timeout=5s --start-period=15s CMD node -e "fetch('http://127.0.0.1:3000/health').then(r=>{if(!r.ok)process.exit(1)}).catch(()=>process.exit(1))"
WORKDIR /app/apps/server
CMD ["node","dist/main.js"]
