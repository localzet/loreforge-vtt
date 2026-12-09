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
COPY release-content/ /tmp/release-content/
COPY scripts/validate-release-srd.mjs ./scripts/validate-release-srd.mjs
RUN mkdir -p /app/content && case "$INCLUDE_SRD" in \
  0) ;; \
  1) pnpm --filter @loreforge/server exec tsx src/import-open5e.ts /app/content/compendium.json ;; \
  2) cp /tmp/release-content/compendium.json /app/content/compendium.json ;; \
  *) echo "Invalid INCLUDE_SRD" >&2; exit 2 ;; esac \
  && if [ "$INCLUDE_SRD" != "0" ]; then node scripts/validate-release-srd.mjs /app/content/compendium.json; fi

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

# Preserve ownership of existing /data volumes (UID 1000), including fresh ones.
RUN mkdir /runtime-data && chown 1000:1000 /runtime-data

# Shell-less Node runtime. Refresh glibc from Debian security updates before
# removing the package manager and shells; keep dpkg status for image scanners.
FROM node:22-trixie-slim AS runtime
WORKDIR /app
ENV NODE_ENV=production PORT=3000 DB_PATH=/data/loreforge.sqlite WEB_ROOT=/app/apps/web/dist HOME=/data PATH=/usr/local/bin:/usr/bin:/bin
COPY --from=runtime-files --chown=1000:1000 /runtime-data /data
COPY --from=runtime-files --chown=1000:1000 /app /app
RUN set -eu; \
 node --input-type=module -e 'await import("./apps/server/dist/app.js"); const {DatabaseSync}=await import("node:sqlite"); new DatabaseSync(":memory:").close(); console.log(process.version)'; \
 apt-get update; \
 apt-get install -y --no-install-recommends --only-upgrade libc6 libc-bin; \
 for package in libc6 libc-bin; do version="$(dpkg-query -W -f='${Version}' "$package")"; dpkg --compare-versions "$version" ge "2.41-12+deb13u6"; done; \
 apt-get clean; \
 rm -rf /var/lib/apt/lists/* /var/cache/apt/* /usr/lib/apt /usr/lib/dpkg; \
 rm -f /usr/bin/apt* /usr/bin/dpkg* /bin/sh /bin/dash /bin/bash /usr/bin/sh /usr/bin/dash /usr/bin/bash; \
 rm -f /usr/local/bin/npm /usr/local/bin/npx /usr/local/bin/corepack /usr/local/bin/docker-entrypoint.sh; \
 rm -rf /usr/local/lib/node_modules/npm /usr/local/lib/node_modules/corepack; \
 test ! -e /bin/sh && test ! -e /usr/bin/apt-get && test ! -e /usr/bin/dpkg
USER 1000:1000
EXPOSE 3000
HEALTHCHECK --interval=30s --timeout=5s --start-period=15s CMD ["/usr/local/bin/node","-e","fetch('http://127.0.0.1:3000/health').then(r=>{if(!r.ok)process.exit(1)}).catch(()=>process.exit(1))"]
WORKDIR /app/apps/server
ENTRYPOINT []
CMD ["/usr/local/bin/node","dist/main.js"]
