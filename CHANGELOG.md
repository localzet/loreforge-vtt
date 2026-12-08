# Changelog

## v1.0.0-rc.4 — Character Studio and operational verification

- Custom sheet sections, responsive half/full-width fields, keyboard reorder and live preview with independent sample values. Old templates remain full-width and assigned templates retain their existing protections.
- Structured inventory and spell rows, Russian skill labels and accessible controls; preserve unsaved edits until a successful command receipt, detect stale revisions and confirm discard.
- Read-only target-host asset projection checks, live session/Codex acceptance protocol and disposable 16-client soak launcher for SQLite and persistent SurrealKV, with resource sampling and cleanup assertions.
- Browser, schema, archive and historical upgrade regressions, including the checksum-pinned published RC.3 with actual raster props, prefabs and custom character fields.

This is a release candidate, not stable v1.0. The short CI soak does not establish 24-hour stability; independent review, actual target-host and Codex session acceptance, full localization and remaining product scope are still outstanding. Preserve backups and use verified release artifacts.

## v1.0.0-rc.3 — Map Studio asset workflow

- GM-only raster asset library with provenance, checksummed JSON/ZIP packs, multi-file upload and curated CC0 source links (third-party binaries not bundled).
- Click/drag stamps, editable decorative layers, selection, atomic group transformations, deterministic scatter and reusable campaign prefabs.
- Optional textured terrain with 16 cardinal-neighbor atlas variants, projected visibility, undo/redo and portable archive remapping.
- Static raster header and dimension checks, bounded incremental asset loading and filesystem batch preflight/cleanup before metadata publication.
- Browser, unit, storage and historical upgrade regressions; add checksum-pinned published RC.2 upgrade coverage on SQLite and SurrealDB.

The published RC.2 tag is unchanged. RC.3 remains a release candidate; native Dungeondraft packs, diagonal/Wang tiles, independent review, production soak, actual remote-player/Codex acceptance and remaining stable gates are not claimed complete.

## v1.0.0-rc.2 — tabletop and login usability repair

- Default to the tabletop workspace instead of a wall of editor panels.
- Fit the board to the available viewport at 100% zoom. Separate compact map tools from collapsible scene settings.
- Give session dice, chat, combat and audio a dedicated rail, with secondary tools switched rather than stretched.
- Rebuild login with visible field labels, consistent spacing, two distinct access paths and responsive sizing.
- Add desktop and mobile layout regression tests and screenshot artifacts for manual visual review.
- Exercise upgrades from the published RC.1 on both storage backends, in addition to the ten historical beta migrations.

No intentional game data schema change. This remains a release candidate: functional CI and screenshot generation are not manual design approval or an independent security audit.

## v1.0.0-rc.1 — first stable-series release candidate

- Includes the complete beta.5 baseline: individual fog, map editing and diagonal movement, private dice, campaign audio, scoped MCP and GM approval, accounts and portable archives.
- Separate hit dice pools for multiclass characters with edition-aware rest recovery.
- Password-confirmed one-time account recovery codes and session revocation.
- Archive import preserves individual vision and movement modes; asset registration is restricted to authenticated upload routes.
- 16-player scale and reconnect matrix on both storage backends, now mandatory for publication.
- Ten historical app migration combinations, including the actual published beta.5 on both backends.
- Exact distribution image smoke test and strict HIGH/CRITICAL CVE scan before publishing.

This is a release candidate, not stable v1.0. Independent security review, full original product scope (including RU/EN localization), target-host soak and live remote-player/Codex acceptance remain open. SQLite is recommended for new trusted-group deployments. Back up before upgrade; never downgrade modified data in place.

## v0.2.0-beta.5 — map and session checkpoint

- Read-only HTTPS, authorization and MCP target-host preflight with loopback CI coverage.
- Difficult terrain, optional individual fog/vision and per-owner exploration, isolated image tile retrieval, shared display union and scene history.
- Orthogonal, equal-cost diagonal and fixed 1.5-cell diagonal square movement with conservative corner blocking and server-authoritative movement budgets.
- GM audio library rename/removal, atomic playback stop, post-commit file cleanup and protection against forged upload registration.
- Release and candidate audit builds use validated licensed SRD content extracted from the checksum-pinned beta.4 archive; live Open5e remains an explicit refresh path.
- Eight historical application upgrade tests (four published versions on two backends); publication additionally requires this matrix on the exact new main commit.

This remains a prerelease. It does not claim complete class automation, full RU/EN localization, independent security review or production acceptance. Back up before upgrading; do not downgrade modified data in place.

## v0.2.0-beta.4 — container security and migration checkpoint

- Compiled server runtime on Node 22 distroless, without bundled npm, pnpm, TypeScript, tsx or esbuild; retains UID 1000 and existing application volumes.
- SurrealDB v3.3.5 replaces v3.2.6; synthetic persistent-volume cold recovery and upgrade from v3.2.6 verified by CI.
- Strict Trivy HIGH/CRITICAL scans of the candidate application and graph images; the exact published application image must also pass before publication.
- Six published application upgrade tests: v0.1.0-beta.1, v0.2.0-beta.2 and v0.2.0-beta.3, each with SQLite and SurrealDB.
- Server-authoritative bounded reroll and exploding dice; managed campaign title changes restricted to the owner.

This remains a prerelease. Back up the current version and restore into new volumes before changing the graph database; preserve the original volumes and image for rollback. The audit is a point-in-time vulnerability scan, not an independent security assessment. Target-host acceptance and original v1.0 product gaps remain outstanding.

## v0.2.0-beta.3 — session-readiness increment

- Server-validated action, bonus action and reaction budgets, optional saved attack/rule costs and atomic charge/effect execution.
- Optional combat movement budgets and Dash; turn reset, GM overrides and authorized projection.
- Round-based timed conditions in declarative rules; manual and timed conditions remain separate.
- Mixed dice formulas support bounded keep/drop highest/lowest (`kh`, `kl`, `dh`, `dl`); original rolls and dropped dice remain visible in the authorized history.
- Principal-wide realtime quotas, connection caps and coalesced snapshots.
- Published v0.1.0-beta.1 and v0.2.0-beta.2 upgrade regression matrix for SQLite and SurrealDB.

Use this prerelease for trusted-group session preparation. Prefer the already CI-tested SQLite cold recovery path for a fresh deployment; the persistent graph cold recovery fix is being verified separately. Do not change the backend of an existing campaign without migration. No claim of stable v1.0 acceptance, independent security audit or production deployment is made.

## v0.2.0-beta.2 — tabletop and security checkpoint

- Cell-based light visibility and darkness, token darkvision, shared GM-authorized spell areas.
- Campaign-scoped audio uploads, synchronized playback, local volume and consent; checked audio archive export/import.
- Versioned declarative extension packages for rule definitions and custom sheets; no executable plugin code.
- Table, character, world and settings workspaces, keyboard navigation, fullscreen board and mobile navigation.
- Concurrent session smoke, privacy and duplicate-command checks; browser security headers and release acceptance criteria.
- Upgrade Zod to 4.6.6 and all affected ws dependencies to 8.23.1. Production dependency audit is a release gate.

This remains a prerelease. It has not been independently security-audited, deployed or tested on the target server. See docs/release/V1_ACCEPTANCE.md and ROADMAP.md for remaining stable-release requirements.

## v0.2.0-beta.1 — campaign and rules milestone

- Campaign-isolated accounts with scrypt passwords, invitations, scoped sessions, managed display access and creation of new campaigns from the GM UI.
- Separate revocable MCP scopes; revision-bound world, character, scene and rule preparation proposals with GM review.
- Typed D&D 2014/2024 attacks, saving throws, spell slots, class progression and multiclass recommendations, damage, death saves, resources, rests and concentration.
- Bounded declarative rule definitions with multi-target resolution; reusable custom sheet templates and computed fields.
- Dungeon generation, rectangle tools, undo/redo, map scale, local rulers and area previews, UVTT 0.2/0.3 import, portable maps, object layer.
- Versioned portable campaign archive with scene images and graph links, no credentials; import only into an empty campaign.
- Mixed dice formulas and per-user macros; licensed Open5e SRD data for both editions bundled into the release image. Operator content packs in the data volume take precedence.
- SQLite and native SurrealDB integration, browser smoke tests and cold backup/restore.

This is a prerelease, not v1.0. Shared party fog, advanced dynamic lighting, full multilingual content, complete class automation, arbitrary sheet layouts, media/plugins, OAuth and a production security audit remain incomplete. Back up the entire data volume and database before upgrading; do not switch storage backends without migration.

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
