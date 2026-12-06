# Loreforge VTT
Self-hosted AI-ready virtual tabletop and worldbuilding platform.
Target: https://vtt.localzet.com · MCP /mcp.

**Single-campaign beta candidate (v0.1.0-beta.1).** One shared room, one GM credential, individual player credentials plus a legacy player identity and read-only display. Use test data only until access control, backups, browser and deployment checks are complete.

## Try locally
Requires Docker Engine and Compose v2, Bash and OpenSSL.
```bash
bash scripts/generate-env.sh
docker compose -f compose.local.yaml up -d --build
curl -fsS http://localhost:3000/health
```
Open http://localhost:3000 in two independent browser sessions; use GM_TOKEN and PLAYER_TOKEN from the private .env. Use DISPLAY_TOKEN for a screen. Never share GM/MCP credentials with players.

## Implemented preview
- PixiJS map with multiple scenes, terrain, line walls/doors, fog, lights, undo, token drag/click, server-side path validation.
- D&D 2014/2024 basic sheets, ability/skill/save calculations, point buy, HP, initiative and round tracker.
- Server CSPRNG D4/D6/D8/D10/D12/D20/D100, numbered Babylon meshes; Rapier presentation with deterministic result alignment and fallback.
- World entities, links, Cytoscape graph; optional SurrealDB native edge traversal and transactional approvals, or local SQLite.
- Authenticated Socket.IO state sync with role projections, persistent command receipts, revision checks; reconnect obtains fresh snapshot.
- Local starter SRD, edition-filtered search, GM encounter calculator, Open5e import utility; source/license validation.
- MCP read-only search and GM-reviewed entity/bundle proposals with linked character sheets and relations.
- Docker, Traefik, local setup, secret generation, cold backup/restore scripts and CI.

## Limits
No account registration or multi-campaign isolation; named player credentials may be issued and revoked by the GM or configured by the operator. No full class/spell automation, visual rule builder, sheet templates, full content pack, asset library, dynamic lighting shadows, portable export, OAuth, voice/video, plugins or production security audit. Graph adapter is a preview; it retains a room aggregate. See ROADMAP.md and AGENTS.md.

## Guides
- [Versioned container releases](docs/deployment/RELEASES.md)
- [Docker + Traefik](docs/deployment/TRAEFIK.md)
- [Codex + MCP](docs/guides/CODEX_SETUP.md)
- [Compendium import](docs/guides/COMPENDIUM.md)
- [Session setup](docs/guides/SESSION_SETUP.md)
- [Roadmap](ROADMAP.md)
- [Architecture](docs/architecture/OVERVIEW.md)

Local source development: Node 22.13+, corepack enable, pnpm install --frozen-lockfile, pnpm typecheck, pnpm test, pnpm build. Export the four independent secrets and VTT_PUBLIC_URL=http://localhost:5173 before pnpm dev.

## Session readiness
See [session setup](docs/guides/SESSION_SETUP.md) for per-player credentials, token editing, ready-made image maps, private chat, manual dice and quick D20 checks. Fog-enabled image maps expose only authorized explored cells, never the source image, to non-GM sessions. One shared campaign remains the intended preview scope.

## Licensed content in release images
Starting with v0.2.0-beta.1, published release images build with `INCLUDE_SRD=1` and verify both editions and core categories before publication. Source builds default to the small starter pack; to include licensed content use `docker build --build-arg INCLUDE_SRD=1 -t loreforge-local .`. A valid `/data/compendium.json` or explicitly configured `COMPENDIUM_PATH` takes precedence. No external API is required at runtime. Content is CC BY 4.0 with per-entry source attribution; Russian translations are partial.
