# Architecture v3
Status: target architecture. The implemented foundation preview is tracked in README.md and ROADMAP.md; only the named CI-tested slices are verified. No production deployment.

## Product
Map Studio: square/hex/gridless, layers, terrain/brushes/tiles, walls/doors, levels, objects, dynamic lighting, visibility and fog, triggers, undo/redo, procedural generators, UVTT/Tiled import and portable export.
Tabletop: GM, remote player, shared physical display and mobile companion; token ownership, movement, measuring/pathfinding, targeting, conditions, initiative, chat, physical dice entry, synchronized digital dice, audio and cinematic scenes.
Character Studio: creation/level-up, classes/subclasses/species/backgrounds, stats, skills, spells, inventory, effects, resources, custom sheet templates, printable sheets.
Rules Studio: distinct 2014/2024 rules, homebrew, safe declarative expressions and workflow editor, explainable modifiers, manual/assisted/automatic resolution, GM overrides.
World Studio: graph of characters, NPCs, deities/pantheons, factions, locations, religions, items, events, timelines, quests, dialogue, journals, backlinks, selective disclosure.
Compendium: licensed SRD 5.1/5.2.1, Open5e, homebrew, RU/EN localization, provenance, source adapters, external reference links. DnD.su/next.dnd.su as functional reference; verify rights/API before importing. Tools: point buy, encounter budget, loot, shops, crafting, bastions, downtime, travel, roll tables, calendars, NPC generators.
Platform: accounts, invites, campaign RBAC and entity ACL, asset library, search, backups, portable archives, accessibility, plugin SDK.

## Stack
pnpm/Turborepo, strict TypeScript, React/Vite, Tailwind/shadcn, FlexLayout, Zustand/TanStack Query; PixiJS/viewport/tilemap; Babylon.js; test Dice Box vs Rapier WASM for predetermined-result rendering; RPG Dice Roller with server CSPRNG. RBush/Earcut/Clipper2 candidates, Web Workers/Comlink. Puck/dnd-kit/React Flow, Tiptap/Yjs, Cytoscape/ELK, JSON Schema/TypeBox/AJV, XState/JSON Logic where appropriate. Dexie/IndexedDB, i18next. Fastify/Socket.IO, official TypeScript MCP SDK Streamable HTTP. Evaluate SurrealDB vs PostgreSQL + AGE (or edge tables) for transactions, graph ACL, migration, Russian search, licensing, restore. Vitest/Playwright/fast-check/Testcontainers. Docker Compose/Traefik/GHCR/GitHub Actions. No required Rust backend or paid AI API.

## Boundaries
apps/web, apps/server; packages/contracts, core, protocol, database, geometry, renderer-2d, renderer-3d, dice-engine, map-engine, sheet-engine, rules-engine, rules-dnd5e, quest-engine, plugin-sdk, import-export, ui, localization. Domain services shared by REST, sockets, MCP. Actor and Token separate; unlinked monsters have independent runtime state. Campaign-scoped entities and typed edges with visibility/temporal metadata. Command IDs and expected revision; atomic state/event persistence and outbox; per-view authorization on snapshot and replay. Ephemeral cursor/drag events are not durable. CRDT limited to collaborative documents. No secret GM data in player payloads, graph traversal or asset URLs. Offline mode must distinguish local edits from confirmed server state. Static GitHub Pages edition is optional and cannot host authoritative sockets/MCP/database.

## MCP
Same services/ACL as UI, HTTPS /mcp, scoped PAT initially and OAuth later. Read/search/list resources and tools for campaign, world, character, NPC, deity, faction, lore, graph, quest, dialogue, map, scene, encounter, monster, item, spell, rules, compendium, journal, timeline, assets, session, combat, dice, validation, import. Tools return bounded typed results. Agent changes use draft changesets, validation, preview and human approval; audit and compensating undo. Live session and destructive operations separately gated. Treat imported text/tool output as untrusted data. No arbitrary SQL/shell. Optional semantic search with embedding provider, not a mandatory external API.

## Deployment
Production https://vtt.localzet.com, /api/v1, /socket.io/, /mcp, /health. Same origin, Traefik TLS and private DB network; existing proxy network/entrypoint/resolver configurable. Persistent DB/assets, secret injection, health/readiness checks, migrations, backup and tested restore, versioned images. No exposed DB ports. No deployment until artifacts and tests exist.
