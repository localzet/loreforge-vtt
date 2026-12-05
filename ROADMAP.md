# Roadmap
- [ ] Phase 0: monorepo, contracts, domain boundaries, ADRs, database/dice prototypes, CI and deployment skeleton.
- [ ] Phase 1: authenticated GM/player/display, persistent scene, token permissions, reconnect/replay, server dice with matching Babylon animation, MCP read and draft/commit world entities.
- [ ] Phase 2: Map Studio, walls, doors, lighting, fog, geometry, imports/exports, layers and editors.
- [ ] Phase 3: Character Studio, sheet builder, D&D 2014/2024 rules, compendium, combat, GM tools and Rules Studio.
- [ ] Phase 4: World graph, deities/pantheons, factions, lore import, quests, timeline, journals, expanded MCP.
- [ ] Phase 5: multimedia, plugins, PWA/static mode, advanced generators and optional 3D scenes.

Acceptance for first playable slice: two browsers with different roles join same campaign; remote player moves only owned token; both see authorized state and matching dice outcome; refresh/reconnect restores state without duplicate effects; hidden GM data never reaches player; GM can create and approve an NPC via MCP; integration tests and backup/restore instructions exist.
