# Changelog

## v0.1.0-beta.1 — first single-campaign beta

- PixiJS multi-scene tabletop, background maps, server-filtered fog image cells, walls, doors, path validation, GM-controlled token visibility and ownership, map undo.
- D&D 2014/2024 basic sheets, skills, saves, HP, initiative, combat rounds, advantage/disadvantage and manual dice records.
- Babylon.js numbered dice and Rapier presentation, synchronized server RNG.
- Public/private session chat, persistent GM-managed player credentials with rotation/revocation.
- Editable world graph and journals, chronological date labels, quest status, graph relationships, native SurrealDB adapter and SQLite alternative.
- MCP tools for search, compendium and GM-approved single or bundled worldbuilding proposals.
- Dependency security updates: @fastify/static 10.1.12, glob 14.0.7, minimatch 11.0.10 (Dependabot PRs #2, #4, #5).
- Render static map geometry only when state changes; exact Git ref checks and digest verification in the release pipeline.
- Docker Compose / Traefik, local deployment, frozen dependencies, automated browser tests, cold backups and restoration.

This is a prerelease for one trusted gaming group, not a feature-complete Foundry replacement. No multi-campaign account isolation, full rules/sheet design studio, full licensed compendium import verification, plugin marketplace, advanced lighting/audio or independent production security audit. Backup before upgrades. Existing player secrets from environment still work; managed access has separate persistence. Do not mix database backends without migration.

Release distribution: verified Docker archive for linux/amd64 with SHA-256 checksum; GHCR is an optional additional channel when registry permissions permit.
