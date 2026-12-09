# Threat model and release checks
## Scope
Self-hosted, same-origin HTTPS behind Traefik. Browser, Socket.IO and MCP requests are untrusted; server identity derives from credentials. GM can modify their campaign, not other campaign stores. Content packs, uploaded images/audio, Markdown/text and MCP output are data. Operators and host filesystem are trusted; server compromise is outside campaign isolation guarantees.
## Implemented controls
- Separate campaign stores and asset directories, typed commands, role and ownership checks, revision and idempotency receipts, account sessions and scoped MCP access, GM-reviewed proposals.
- Password hashing via scrypt, independent random secrets, revocation of active credentials, origin checking, no-store API responses, frame/base/object/form policy, HSTS for HTTPS configuration. The partial CSP is not a full script policy.
- Upload size/quota and format checks; no remote URL fetch proxy. Browser decoding remains a risk and signature checks are not a full malware/codec audit.
- Native graph projection and fog-authorized map tiles; shared party vision is intentional. Previously revealed content cannot be retroactively erased from client memory.
- Frozen lockfile, dependency audit workflow, cold backup/restore and concurrent six-client local smoke.
## Outstanding before production assurance
Independent code review and threat testing, complete CSP script/style/worker policy, audit all dependency advisories and base-image CVEs, MFA/account recovery hardening, OAuth, bounded durable audit retention, file/asset GC, graph-scale and large-map tests on realistic hardware, 24-hour soak and restore of both DB modes, reverse proxy/TLS checks on the real host, accessibility review. No claims of penetration testing or independent certification. A green local smoke is not a production benchmark.

## Account recovery increment
Optional high-entropy recovery codes require a current account session plus password to rotate. Only SHA-256 digests persist. Password recovery uses a bounded KDF and transactional recheck/consume, revokes all recovery codes and parent/child sessions, and does not issue a login automatically. Rate-limited routes return generic invalid-credential errors. Ordinary password change and operator reset revoke the code set. Raw campaign credentials remain independent; revoke separately if compromised. Restored backups may resurrect old credential digests. Independent review, MFA and recovery abuse testing remain outstanding.

Static UI GET/HEAD requests use a separate bounded 600/minute IP budget; authenticated map-prop GET requests use 300/minute per campaign principal. Authenticated HTTP API and MCP requests are bounded at 180/minute per principal; unauthenticated API requests remain at 120/minute per IP. WebSocket command limits are enforced separately by RealtimeLimits. The static route classification is based on the matched route, not a URL supplied by the caller. Proxy-level rate limiting and real deployment validation remain separate.

Map-prop/atlas images additionally undergo bounded PNG chunk, JPEG frame and WebP canvas/frame header checks (static images up to 4096×4096 and 512 KiB). APNG/WebP animation headers are rejected. This is not a full decoder, checksum of every image chunk or malware audit; background image rules are unchanged.

The board asset URL pool is credential-bound and projection-bound, with four active downloads, abort on removal, stale completion guards and revocation when references disappear or credentials change. Authorization remains server-side; previously downloaded bytes cannot be recalled. No persistent browser cache is introduced.

Map asset batch storage preflights every static image and total count/bytes, then exclusively creates and syncs files. Synchronous write failure before metadata publication triggers best-effort cleanup of only newly created paths. Do not remove files after uncertain database commits; crash recovery and operator orphan review remain necessary. Background/audio import is not made transactional by this change.


## Distroless runtime and security-package overlay

The shipped runtime remains `gcr.io/distroless/nodejs22-debian13:nonroot`, runs as UID 1000, and contains no shell or package manager. Until the published Distroless tag carries the Debian security-fixed `libc6` version, the Dockerfile uses a build-only Debian Node stage to obtain the official `libc6` package from `trixie-security`. It copies the package's regular files into the Distroless filesystem and updates the package record and MD5 manifest under `/var/lib/dpkg/status.d/`; the Node/Debian build stage is not part of the final image. The final image is still scanned by Trivy for HIGH and CRITICAL OS/library findings. No VEX exception is used for this glibc advisory.

Remove the overlay only after the published Distroless base reports `libc6 >= 2.41-12+deb13u6` and the release-equivalent container audit remains clean. Keep `--pull` on CI, upgrade, scale and audit builds so the base is not silently pinned to a stale local layer. This package overlay is an interim maintenance measure, not a substitute for refreshing the upstream base image.
