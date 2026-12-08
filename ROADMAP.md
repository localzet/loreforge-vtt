# Roadmap

The original product scope is retained. The branch is a foundation preview, not feature parity with existing mature VTTs.

## Phase 0 — foundation
- [x] TypeScript monorepo, typed contracts, domain and storage boundaries.
- [x] SQLite transactional storage and SurrealDB native graph prototype.
- [x] Numbered polyhedral geometry and server-authoritative RNG.
- [x] CI, Docker, Traefik configuration.
- [x] Generated pnpm lockfile.
- [ ] Dependency audit, final database ADR and production storage schema.

## Phase 1 — playable core
- [x] Single GM/player/display bearer identities; separate MCP credential.
- [x] Persistent scenes, movement permissions, reconnect snapshots, duplicate-command receipts.
- [x] Basic sheets and token associations; initiative and rounds.
- [x] MCP world search, graph neighbors, single/bundle proposals with human approval.
- [x] Container smoke check.
- [ ] Individual accounts, invite/revocation, multi-campaign isolation, richer ACL, append-only event replay, reconnection/resend UX, browser coverage and accessibility.

## Phase 2 — Map Studio
- [x] Multiple scenes, terrain editing, walls/doors, path validation, fog/LOS, visual lights, map undo, drag and zoom.
- [ ] Asset uploads, tile/object palette, layers, background cropping and calibration, grid variants, portable map import/export, advanced vision/darkvision, dynamic lighting/shadows, measurement and templates, animated movement.

## Phase 3 — Character / Rules Studio
- [x] Typed D&D 2014/2024 sheets, ability modifiers, skills, saves, point buy, HP, initiative.
- [x] Starter compendium, license-aware Open5e import utility, encounter budget and probability.
- [ ] Full SRD import verification and translations, class/level/spell slots, actions, conditions/effects, attacks and damage automation, rest/resources, inventory equipment, custom sheet templates and rule editor.

## Phase 4 — World Studio
- [x] Typed world nodes incl. pantheon/deity/faction/quest; directed graph and native neighbors.
- [x] MCP bundles with links, optional character sheets and atomic GM approval.
- [ ] Editable/versioned lore, search improvements, journals, timeline, quest flow, document import/export, typed domain-specific MCP tools, scoped tokens and OAuth.

## Phase 5 — expansion and release
- [ ] Multimedia, plugins, PWA/static mode, advanced generators, optional 3D scenes.
- [ ] Security audit, recovery drills, production deployment and monitored release.

## Acceptance
Two independent browsers join the same room; player moves only owned token; both see authorized state and matching dice outcome; reconnect restores state; no hidden GM data in player payloads; Codex can create a reviewed lore bundle; integration and backup/restore are verified. Full production release additionally requires account/campaign isolation, data migration, threat review and operational readiness.

## Session-readiness increment
- [x] Named operator-configured player credentials and individual token/sheet permissions.
- [x] Token edit, reveal/hide, spawn coordinates.
- [x] Advantage/disadvantage, quick skill/save checks, manual physical dice, session chat.
- [x] PNG/JPEG/WebP map background and fog-authorized image cells (preview).
- [ ] Account lifecycle, invitations, separate campaigns, asset library and richer map/character/rules studios.

## v0.1.0-beta.1 release candidate
- [x] GM-managed persistent access issuance, rotation, revocation and active socket disconnection.
- [x] Editable revisioned lore, journal entries, date labels, quest status, relation unlink.
- [x] Retry same command ID once after missing acknowledgement; avoid duplicate dice animations on unchanged state.
- [x] Release workflow, pinned version and GHCR installation guide.
- [ ] Verify actual published release and deployment on the target host.
- [ ] Full production scope remains open; this beta is explicitly single-campaign.

## v0.2 — Character & Rules increment
- [x] Optional backward-compatible vitals, species/subclass/background, configurable hit dice, spell slots and custom resources.
- [x] GM-adjudicated typed damage, temporary HP, death saves, concentration checks, rests, resource expenditure, revisioned commands.
- [ ] Attacks, full class progression, action economy, conditions automation, rule/sheet templates, campaign isolation, and all other original v1.0 requirements.

## Campaign boundaries
- [x] Operator-configured separate campaign stores, credentials, managed player directories, assets, socket broadcasts and MCP scope; root campaign migration is additive.
- [ ] Account lifecycle, UI campaign administration, multi-campaign memberships and OAuth.

## MCP increment
- [x] Campaign summary, full lore reads, paginated character list and single-sheet reads.
- [x] Revision-bound lore update drafts, preview and transactional approval in both storage adapters.
- [ ] Character and scene change proposals, fine-grained scoped MCP credentials and OAuth.

- [x] Configurable saved attack profiles and GM-resolved server attacks with critical damage, partial cover, resistance and revision checks (assisted combat).

## Dice increment
- [x] Bounded mixed signed dice formula parsing, server evaluation, stored per-principal macros and mixed-polyhedra presentation.
- [x] Bounded keep/drop highest/lowest with deterministic ties, original results and explicit excluded dice in history and preview.
- [x] Bounded single reroll on a specified face and explicit capped exploding dice; complete original draw history.
- [ ] Richer dice themes and chained selection/reroll modifiers.

## Map increment
- [x] Atomic rectangular paint, undo/redo, scene cell scale, deterministic connected dungeon generation.
- [x] Local ruler and circle/rectangle previews for GM and players.
- [ ] Layered objects, hex/gridless, full UVTT and dynamic lighting, synchronized areas.

## Access increment
- [x] Expiring, revocable campaign-scoped MCP keys with public-read, gm-read and worldbuilder profiles.
- [x] Atomic single-use invitations for new named players, GM UI and redemption.
- [ ] Multi-campaign account membership, password/account recovery, OAuth and campaign administration UI.

## Map interchange increment
- [x] Portable scene geometry/background file, validated import with new scene and fog enabled; legacy UVTT 0.2/0.3 subset.
- [x] Fractional walls and separate editable decorative object layer, hidden-object projection and undo/redo.
- [ ] UVTT v2, full asset library and graphical layered editor, lighting/shadows, alternate grids.

## Declarative rule studio increment
- [x] GM-managed revisioned block definitions, saved costs and concentration, fixed/computed save DC, multi-target typed damage/healing/conditions, safe formula evaluation, transactional execution.
- [ ] Graph-based trigger editor, duration/condition automation, player action requests, full class/rules content.

## Portable campaign content archive
- [x] Validated GM-only versioned content archive, maps and image checksum, stable character/lore IDs and graph, rules and macros, import restricted to empty campaign; no credentials or runtime history.
- [ ] Large streamed ZIP, resumable import, full event/session archive and asset garbage collection.

## Account increment
- [x] Password-based accounts, scrypt, multi-campaign memberships, revocable campaign-scoped sessions, password changes and logout, UI campaign creation by main GM, persistent registry.
- [x] Password-confirmed one-time high-entropy recovery sets, transactional reset and all-session/code revocation.
- [ ] MFA, OAuth, account admin and campaign deletion, independent security audit.
- [x] Managed campaign owner can rename campaign without changing ID, storage or active credentials; operator-configured names remain operator-owned.

- [x] Server-operator password recovery, account session invalidation on player revoke/rotation, managed read-only display credentials.

## Character builder and licensed data
- [x] SRD class/multiclass level configuration, proficiency, suggested standard/pact slots and hit dice summary; compendium references attached to saved sheets.
- [x] Dedicated live SRD import verification workflow with downloadable checksummed pack (actual run must succeed).
- [x] Mixed hit dice pools, class-based capacity recommendations, per-size short rest spend and edition-aware recovery, legacy aggregate compatibility.
- [ ] Full class features, complete verified RU content, custom sheet template editor.

## MCP preparation increment
- [x] Typed character create/update, scene import/generation and rule save proposals; GM-only approval/discard, revision validation, scope and projection checks.
- [ ] OAuth, bulk document ingestion, and semantic consistency checks.

## Sheet templates
- [x] Reusable campaign-specific custom text/number/checkbox/calculated fields, GM assignment, typed player values and archive retention. Formulas use bounded linear terms with numeric inputs, no code execution.
- [ ] General system-agnostic sheet layouts and drag/drop widgets.

## v0.2 release checkpoint
- [x] Actual licensed SRD import verified by Actions (1,899 entries at the verification run); release builds require and validate a bundled content pack for both editions.
- [x] Account and campaign lifecycle, scoped credentials, typed preparation, custom fields and map interchange increments are covered by implementation and test gates.
- [ ] v1.0 remains gated by original product scope, full localization, advanced map vision/lighting, media and plugins, security/performance review and production deployment.

## Lighting and shared area increment
- [x] Optional darkness, cell-based shadow-aware lights, token darkvision, server-authorized shared area overlays and portable map metadata.
- [x] Optional individual fog vision and compact per-owner exploration, isolated snapshots and movement, explicit party display, scene history and portable mode metadata.
- [ ] Continuous soft shadow polygons, advanced cones and grid variants.

## Media increment
- [x] Campaign-scoped uploaded audio, shared play/pause/resume/stop, local volume and consent, authorized active-track retrieval.
- [x] Audio library export/import with checksums and stopped playback after restore.
- [x] GM-only audio rename/removal, atomic active playback stop, post-commit file cleanup and idempotent retry; client cannot forge upload metadata.
- [ ] Orphan garbage collection, layered ambience and playlists, browser codec and drift tests.

## Extension packs
- [x] Versioned data-only extension manifest/API, typed rules and custom sheet templates, preview and atomic import, archive retention.
- [ ] Sandboxed executable plugins, third-party game systems, lifecycle/version migration and UI extension hooks.

## Workspaces and accessiblity
- [x] Table, character, world and settings workspace navigation; display mode, fullscreen board, mobile navigation, keyboard cell focus and web app manifest.
- [ ] Drag-and-drop panel layout, complete accessibility audit, offline/local-first PWA and comprehensive RU/EN localization.

## Release assurance increment
- [x] Partial browser security policy, no-store/HTTPS and origin regression test.
- [x] Six independent player sockets and 48 idempotent/private commands tested by disposable container load smoke (run must pass).
- [x] Separate production dependency audit workflow and documented v1.0 acceptance gates.
- [ ] Independent security audit, production image CVE scan, realistic scale and soak, actual deployment and session acceptance.

## Combat economy increment
- [x] Server-validated manual action, bonus action and reaction counters, owner/turn checks, GM adjustments, refresh on own turn and duplicate-command safety.
- [ ] Automatic action cost integration, movement budget, class exceptions, duration and condition triggers.

- [x] Optional saved action costs on attacks and declarative rules; atomic charge and effects, token/turn/revision checks, rollback and duplicate-command safety.
- [ ] Automated movement limits and class-specific multiattack/reaction exceptions.

- [x] Optional combat movement budget with saved speed, known-cell constrained path, own-turn reset, atomic Dash, GM reposition override and hidden enemy budget projection.
- [x] Difficult terrain paint and server-authoritative least-cost orthogonal movement, including fog/wall restrictions and budget rollback.
- [x] Optional equal-cost and fixed 1.5-cell diagonal square movement, conservative corner restrictions, weighted budgets and map metadata.
- [ ] Alternating 5/10-foot diagonals, special movement and complete class exceptions.

- [x] Server-managed timed combat conditions counted by round transitions, separate from manual conditions, expiry and scene/combat cleanup, authoritative incapacity checks.
- [ ] Source/target turn timing, concentration-linked effects and recurring save triggers.

## Map Studio object workflow candidate
- [ ] Verify CI: searchable built-in marker palette, repeatable click placement, three decorative layers and within-layer order/opacity, move and duplicate, atomic prefab stamps with undo/redo, map/archive metadata and role/fog regression tests.
- [ ] Campaign asset library with separately authorized raster bytes, provenance and quotas; licensed ZIP pack import, graphical drag/drop and multi-selection, autotiling and scatter.

- [ ] Verify CI: campaign-scoped PNG/JPEG/WebP assets, license/provenance metadata, checksummed JSON pack import/export, authorized raster retrieval, board transforms, portable map and campaign archive remapping. ZIP/Dungeondraft adapters, graphical layers and bulk editing remain open.

- [ ] Verify CI: visual layer list, local layer visibility, board multi-selection, atomic GM-only batch transform, duplicate, delete and style operations.

- [ ] Verify CI: bounded manifest-based ZIP import (stored/deflate, safe paths, CRC and size validation), repeatable seeded scatter stamps. Native Dungeondraft pack adapter and terrain autotile remain open.

- [ ] Verify CI: GM-only campaign prefab capture from selection, cross-scene placement, independent copies, library delete and archive remapping.

- [ ] Verify CI: optional textured terrain, 16 cardinal-neighbor atlas variants, authorized projected material/atlas access, GM-only art changes, undo/redo and portable archive remapping. No diagonal/Wang tiles yet.

- [ ] Verify CI: curated CC0 source catalog and bounded multi-file import with shared explicit provenance; terrain atlas access and archive tests. Third-party binaries are not bundled; native Dungeondraft adapter remains open.

- [ ] Verify CI: incremental projection-bound asset URL pool, cancellation on visibility/credential changes and bounded concurrency; regression tests cover late responses and failed requests.

- [ ] Verify CI: map-prop batch preflight, exclusive synchronized writes, cleanup before metadata publication on synchronous errors. Crash/unknown database outcome orphan maintenance remains open.

### Map Studio verified checkpoint
- [x] PR #44 candidate passed Foundation CI 48037533245, dependency audit 48037533234, both scale backends 48037533443 and twelve historical upgrade jobs 48037533255. Merged at 8c79996dc4618c6c8c14eec0a0e8f127e3445393c5802d5a5b5cf76cff3a3ad2. Prior Map Studio CI verification checklist items refer to this verified candidate; not to a production deployment.
- [ ] Publish RC.3 through the verified release workflow, including fourteen upgrade jobs (new RC.2 archive), exact image scan, and target host acceptance. Stable gates remain open.

- [ ] Verify short repeated soak loop in scale CI; run 24-hour disposable soak on target hardware and inspect resource growth. Operator evidence remains required.

### Character Studio layout increment
- [ ] Verify CI: optional custom-field section and half/full width, keyboard reorder, shared responsive preview/assigned rendering, unchanged value semantics and archive preservation. Full system-agnostic built-in sheet layout and rules automation remain open.

### Rules Studio request increment
- [ ] Verify CI: explicit rule-title publication, own-actor requests, bounded private queue, revision/scene/combat validation, GM-selected targets and atomic approval via existing rules engine, player cancellation, rollback and both backends. Direct execution remains GM-only.
