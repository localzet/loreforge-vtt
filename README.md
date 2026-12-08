# Loreforge VTT
Self-hosted AI-ready virtual tabletop and worldbuilding platform.
Target: https://vtt.localzet.com · MCP /mcp.

**v1.0 release candidate.** Use trusted groups and test data until the stable-release gates are met. See [published releases](https://github.com/localzet/loreforge-vtt/releases) for verified Docker artifacts; the source version alone does not establish publication.

## Try locally
Requires Docker Engine and Compose v2, Bash and OpenSSL.
```bash
bash scripts/generate-env.sh
docker compose -f compose.local.yaml up -d --build
curl -fsS http://localhost:3000/health
```
Open http://localhost:3000 in two independent browser sessions; use GM_TOKEN and PLAYER_TOKEN from the private .env. Use DISPLAY_TOKEN for a screen. Never share GM/MCP credentials with players.

## Implemented
- Multi-scene PixiJS table, token movement and ownership, terrain, walls and doors, server-filtered party or individual fog and image cells, difficult terrain and optional diagonal movement, dungeon generation, undo/redo, layered raster assets and checked JSON/ZIP packs, multi-selection, group transforms, reusable prefabs, scatter, 16-mask terrain atlases, portable map and UVTT 0.2/0.3 subset, cell-based lights and darkvision, shared area templates.
- D&D 2014/2024 sheets, skills, saves, point buy, attack profiles, damage and resistances, concentration, rests, mixed hit dice pools, resources, initiative, class/multiclass recommendations, spell slots, custom templates and declarative rules; optional combat action/movement budgets, Dash and round-based timed conditions.
- Server-authoritative mixed polyhedral dice (including bounded `kh`, `kl`, `dh`, `dl` selection, single reroll `rN` and capped explosion `!N`), private rolls, macros and physical rolls; Babylon.js/Rapier visual presentation.
- World graph, editable lore and journals, quests and date labels; SQLite and SurrealDB native edge traversal.
- Isolated campaigns, password accounts, memberships, player invites, revocable sessions and scoped MCP access; operator recovery and password-confirmed one-time recovery codes.
- Licensed SRD compendium for both editions, Open5e import, source attribution and partial Russian localization.
- Typed MCP read and preparation tools with GM review, revision checks and atomic approvals.
- Campaign archives with maps, audio and extensions; synchronized campaign audio, GM library rename/removal and consent; data-only extension packs.
- Table/character/world/settings workspaces, fullscreen board, mobile navigation, keyboard cell focus and install manifest.
- Docker, Traefik, backups/restoration, frozen dependencies, automated browser tests, 16-player scale and reconnect matrix on both backends, dependency and exact-image audits.

## Limits
Not stable v1.0 or a feature-complete Foundry replacement. Full class/spell automation, advanced continuous shadows, alternative grids, drag-and-drop studios, full RU/EN content, OAuth/MFA, offline synchronization, executable sandboxed plugins and large streamed archives remain incomplete. Strict production image scans gate publication. Independent security review, realistic soak tests and target-host acceptance are outstanding. The graph adapter retains a campaign aggregate. See [stable acceptance](docs/release/V1_ACCEPTANCE.md), [target-host protocol](docs/release/TARGET_HOST_ACCEPTANCE.md) and [roadmap](ROADMAP.md).

## Guides
- [Versioned container releases](docs/deployment/RELEASES.md)
- [Docker + Traefik](docs/deployment/TRAEFIK.md)
- [Accounts](docs/guides/ACCOUNTS.md) · [Campaigns](docs/guides/CAMPAIGNS.md) · [Portable archives](docs/guides/CAMPAIGN_ARCHIVE.md)
- [Map Studio](docs/guides/MAP_STUDIO.md) · [Characters](docs/guides/CHARACTER_RULES.md) · [Character editing](docs/guides/CHARACTER_EDITING.md) · [Rules Studio](docs/guides/RULES_STUDIO.md)
- [Codex + MCP](docs/guides/CODEX_SETUP.md) · [Compendium](docs/guides/COMPENDIUM.md) · [Session setup](docs/guides/SESSION_SETUP.md)
- [Media](docs/guides/MEDIA.md) · [Extensions](docs/guides/EXTENSIONS.md) · [Workspaces](docs/guides/WORKSPACES.md)
- [Architecture](docs/architecture/OVERVIEW.md) · [Threat model](docs/security/THREAT_MODEL.md)

Local source development: Node 22.13+, corepack enable, pnpm install --frozen-lockfile, pnpm typecheck, pnpm test, pnpm build. Export the four independent secrets and VTT_PUBLIC_URL=http://localhost:5173 before pnpm dev.

## Licensed content in release images
From beta.5, release builds use `INCLUDE_SRD=2` and a licensed pack extracted from the checksum-pinned beta.4 archive (`bash scripts/prepare-release-srd.sh`). Both editions and core categories are validated before publication. Live refresh is explicit (`INCLUDE_SRD=1`). Source builds default to the small starter pack; to include licensed content use `docker build --build-arg INCLUDE_SRD=1 -t loreforge-local .`. A valid `/data/compendium.json` or explicitly configured `COMPENDIUM_PATH` takes precedence. No external API is required at runtime. Content is CC BY 4.0 with per-entry source attribution; Russian translations are partial.
