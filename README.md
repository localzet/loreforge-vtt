# Loreforge VTT
Self-hosted AI-ready virtual tabletop and worldbuilding platform.
Target: https://vtt.localzet.com · MCP /mcp.
**Foundation preview, unverified until CI completes. Not production-ready.**
Implemented in source: single-room GM/player/display roles using separate secrets, Pixi tile board, click movement, server CSPRNG rolls, Babylon shape preview, typed world entities/edges, GM-reviewed MCP drafts, durable SQLite aggregate and command receipts.
Not yet implemented: native graph DB, multi-user/campaign accounts, full map editor/FOV, custom character sheets, SRD/rules/combat, true numbered physics dice, full MCP catalogue, asset storage, portable export, OAuth, release pipeline.
See docs/deployment/TRAEFIK.md for local and reverse-proxy preview setup and docs/guides/CODEX_SETUP.md for MCP. Read AGENTS.md and ROADMAP.md before developing.
Local source development: Node 22.13+, corepack enable, pnpm install --no-frozen-lockfile, pnpm typecheck, pnpm test, pnpm build. Export the four independent secrets and VTT_PUBLIC_URL=http://localhost:5173 before pnpm dev. Lockfile is not generated yet; do not treat builds as reproducible.
