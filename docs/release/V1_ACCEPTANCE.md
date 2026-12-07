# Stable v1.0 acceptance gates
The original product specification remains authoritative. Never release a stable tag solely by changing package.json. Record evidence (commit, CI run, review or measured result) for each gate.
- Functional: playable table, character creation/progression, edition-aware rules, licensed content RU/EN, visual map editor/import/assets/lighting, world and quest editor, scoped GM MCP and draft review, audio, documented extension API, account/campaign administration and portable archive.
- Security: independent review of HTTP/socket/MCP/asset authorization and account recovery; dependency high/critical advisories resolved or documented with approved mitigation; production image scan; secret handling and TLS verification.
- Reliability: migration from published v0.1/v0.2 with copies of representative data; SQLite and SurrealDB backup/restore; multi-browser and reconnect tests; realistic graph/map scale and soak on target hardware.
- UX: mobile and table modes, keyboard and screen-reader testing, Russian and English localization, feature documentation.
- Operations: pinned verified Docker image and archive, rollback guide, deployment on target host, actual remote-player and Codex session acceptance.
- Product gaps are tracked in ROADMAP.md. Local smoke, beta publication and internal tests do not alone meet these gates.

## Upgrade evidence
The Published version upgrade workflow exercises actual checksummed release archives for v0.1.0-beta.1 and v0.2.0-beta.2, each on SQLite and SurrealDB. It seeds a managed player, linked sheet/token, public/secret lore, relation, private dice and image asset, and an account on v0.2, then replaces the application container while retaining its data and verifies authorization and further writes. This is a disposable synthetic migration check, not a migration of production campaign data. Do not mark the gate passed until all four matrix jobs succeed. SurrealDB remains running during app replacement; cold graph-volume recovery is a separate test.

## Realtime resource controls
Commands are bounded per campaign principal across sockets (20/second, four concurrent); idle budgets expire rather than reset at reconnect. Each principal has at most six simultaneous sockets and the app 256. Snapshot broadcasts are coalesced by campaign, with authorization rechecked after asynchronous reads. These limits are single-process protections and do not replace edge proxy limits or an independent security audit.

## Graph cold recovery evidence
Foundation CI includes a disposable persistent SurrealKV recovery exercise using the production graph Compose topology, the actual graph-mode backup script and the restore script. Both app and graph volumes are stopped, archived, verified and restored to new volumes. The test checks public/private graph edges, private roll visibility, managed player credentials, original image bytes and further writes after recovery. Record a successful CI run before claiming recovery is verified; production recovery on the target host remains separate.

SurrealDB 3.x named volumes require initialization for the non-root UID 65532. The graph Compose topology now initializes mount-root permissions and waits for database readiness; cold backup stops the app before the database and starts the database before the app. Existing root-owned database files require a separately backed-up ownership migration. The startup fix must pass the recovery CI before release claims.

## Container vulnerability audit
The separate Container vulnerability audit workflow builds the candidate application image with licensed SRD content, pulls the pinned-version SurrealDB runtime and scans both OS and language packages for HIGH and CRITICAL CVEs, including unfixed findings. Trivy is downloaded at a fixed version and verified against the pinned archive SHA-256. A failure is an unresolved release gate, not a reason to bypass scanning. Record the successful run and image identity; a scan of a candidate build does not attest a separately rebuilt publication artifact. Before stable publication, scan the exact distributed image/digest as well. This workflow does not claim independent security review or target-host verification.
