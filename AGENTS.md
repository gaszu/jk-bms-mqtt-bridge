# GASZU – JK-BMS MQTT Bridge – development rules

Independent Community-only bridge, currently 1.2.2.
This repository is the **single authoritative source** of our HAOS add-on
and standalone reader. The original legacy fork is a reference, never a
runtime dependency. Preserve LICENSE, exact licensing notices, upstream
attribution and source history of the fork. Do not copy/modify Premium
assets, paid features, activation, license checks or restricted components.

## License scope

- Only files explicitly enumerated in `license-scope.json` are MIT, with
  per-directory LICENSE or SPDX/sidecar. Preserve exact upstream LICENSE,
  licensing notices, attribution and third-party dependency licenses.
  Remaining Community source, including the decoder, field mapping and
  legacy MQTT compatibility, stays PolyForm Noncommercial. No blanket
  relicensing. Before adding MIT material review provenance and update the
  explicit path list; uncertain/derived material is not relicensed. See
  docs/LICENSE-SCOPE.md.

## Scope and invariants

Until further explicit approval, strictly receive-only: keep the current
RS485/YamBMS master, send no application bytes to the serial gateway,
subscribe to no MQTT command topic and modify no BMS setting. CAN/UDP/BLE
and active poll/write are outside current scope. Validate every frame
before deriving values; never guess an address or convert missing/unknown
values to zero. Use distinct transport sessions and device identities;
dedicated stable MQTT namespace per bridge. Future optional control shall
be a separately configured, default-off, independently validated module
with exclusive ownership (not added implicitly to passive reader).

## Maintainable code and documentation

- Before any change inspect existing source, configuration/firmware,
  actual device profile and topology, current tests and documented interfaces.
  Do not assume installations/models/frames are identical.
- Keep module responsibilities separate: configuration, transport/lifecycle,
  protocol/decoding, MQTT identity/discovery, runtime packaging and tests.
  Minimize runtime and dependencies. No unnecessary UI/dashboard layer.
  Preserve existing functionality and identifiers except deliberate migration.
- Meaningful comments are mandatory **in code** for non-obvious rules:
  framing and CRC coverage, address/ACK integrity, scaling/units and offsets,
  source of fields, timeouts/validity, session lifecycle, MQTT availability,
  and why unsupported data is omitted. Document HA birth/will as a status
  signal, not a heartbeat; unknown differs from offline. Separate gateway,
  broker, HA and per-BMS freshness diagnostics, no silent fallback to zero
  or stale data. Document limits explicitly; avoid
  comments that merely repeat the next instruction.
- Maintain docs/TECHNICAL.md as the authoritative technical description: architecture
  diagram and responsibilities, current frame rules, exact options,
  fields/topics/units and identity, hardware models and evidence (verified
  separately from planned), failure/availability semantics and limits,
  repository install/update path, migration and rollback, licensing and
  roadmap. Include clear Polish documentation and an English shared
  reference/overview where appropriate, no contradictory duplicated tables.
- Use the display name **GASZU – JK-BMS MQTT Bridge** consistently in HA
  app/repository metadata and documentation. Do not change the app slug,
  MQTT identities, package identifier or option keys for branding. Original
  artwork only; keep `icon.png` (128×128) and `logo.png` (250×100), as required
  or recommended by [HA developer docs](https://developers.home-assistant.io/docs/apps/presentation/).
  Preserve the universal original GASZU victory-laurel mark, technical
  EMS green gradient (#206a5a → #12453e), border #69bda6,
  text #e0fff3 and gold laurel across our applications. Retain editable
  SVGs in artwork/ and render PNG exports at the documented dimensions.
- Keep the Store description, README.md, DOCS.md and CHANGELOG.md concise
  and user-facing. Use absolute GitHub documentation links in HA UI, no
  long release lists or duplicated detailed field tables. The public README
  must visibly embed the approved logo and current hardware diagram (at most
  two inline graphics), not merely link to them. Keep the approved hardware
  diagram PNG preview and editable SVG together; render PNG from the same SVG. Full setup and
  migration instructions live in docs/HAOS.md; preserve complete version
  history in docs/CHANGELOG.md. Keep docs, code,
  manifests and CI synchronized in the same commit, never only in chat.

- Native HA integration is a separate configuration companion, displayed
  as **GASZU – JK-BMS RS485 Bridge**. The app publishing MQTT retains its
  established GASZU – JK-BMS MQTT Bridge name. Never change the domain,
  slug, unique IDs, or user-customized entry titles for display renaming.
  Use a title-only minor migration for an exact previously-generated title. Do not claim
  ownership of MQTT devices or duplicate telemetry. Use the supported HA Core
  Supervisor AddonManager, preserve unedited options/secrets, explicit save
  and optional app-only restart. Never probe the single-client gateway.
  Validate the actual pinned Core API and config/OptionsFlow in CI.
- Optional dashboard uses read-only MQTT states and the shared
  docs/brand/GASZU-Royal.md/.css; do not copy private instance identifiers.

## Versions and validation

- Every change: update project version `x.y.z` (plain semantic version, without suffix), CHANGELOG, version
  constants, HA config, package lock and manifest. Changed source/config/test/
  documentation files receive new individual versions and SHA-256; unchanged
  files retain their last version, including old pre-1.0.0 `-gaszu.N`
  history. Never auto-update digest during builds. Explicitly approved
  documentation-only follow-up on an already validated product version
  may keep its product version: record the numbered documentation revision
  in docs/CHANGELOG.md and community-versions.json, and a revision marker
  on every changed documentation/test file. Runtime/config/package stay
  byte-identical; verify all files and local tests before push, then CI
  before deployment.
- Run `npm run verify` and `npm test`; real entrypoint loopback, actual
  pinned Supervisor schema and amd64/arm64 build + container smoke must pass.
  For a new supported frame/hardware profile, add reproducible tests and
  documented reference data before enabling, with no fabricated capture.
  Distinguish automated/synthetic results and successful live hardware test.
- Never commit secrets, local config, logs or private raw packet dumps; never
  log private frames. Preserve .gitignore/.dockerignore and manifest validation.
- Release gate: check current version in HA config, runtime, package/lock,
  manifest, README, technical docs, NOTICE, summary and full changelogs.
  Older versions must appear only in history/evidence. Verify all relative
  and repository documentation links, official references, approved GASZU
  icon/logo, original license and attribution, concise HA display, and
  exact clean commit with successful CI. Release notes must describe only
  tested functionality and known limits; pin the tag to that commit, never
  force a tag or imply unverified hardware certification.
- No release or live changes without Adam's explicit approval. Install/update
  only from the verified commit of this repo; for private sources use local
  addon copy or authorized access, not credentials in URLs. No deleting
  previous add-ons/entities or global MQTT/Recorder purge: separate
  authorized acceptance and cleanup only after independent live validation.
  Always keep working rollback. No changes to existing RS485 master, BMS,
  inverter, HA, broker or other repo without explicit authorization.
