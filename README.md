# Loreforge VTT

Self-hosted, AI-ready virtual tabletop and worldbuilding platform for hybrid tabletop RPG sessions.

**Status:** architecture and foundation; not yet playable or deployable.

Production target: https://vtt.localzet.com. MCP target: https://vtt.localzet.com/mcp. These endpoints are planned, not confirmed live.

## Product scope

- Map studio and synchronized tabletop (GM, remote player, shared screen, mobile companion).
- Character builder, customizable sheets, D&D 2014/2024 rules, combat, dice rendered with Babylon.js.
- Graph-based worldbuilding, NPCs, deities, factions, quests, timelines and journals.
- Russian/English compendium, licensed SRD content, homebrew and source adapters.
- Secure MCP integration for Codex-powered GM worldbuilding and session preparation.
- Docker Compose deployment behind Traefik, backups and portable campaign archives.

## Development

Read `AGENTS.md`, `docs/architecture/OVERVIEW.md` and `ROADMAP.md` before implementing. Decisions about database and dice physics require measured prototypes. No production secrets belong in Git.

The full feature set is a roadmap, not a claim of implemented features.
