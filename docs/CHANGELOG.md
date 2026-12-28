# Full changelog

## 1.2.2

- Explicit file-level mixed-license separation: original GASZU native
  configuration companion, Royal card, artwork, brand tokens and specified
  independent tests are MIT; all remaining Community runtime and protocol
  material retain PolyForm Noncommercial 1.0.0. Upstream license, attribution
  and notices preserved. No Premium code or unused legacy graph is present.
- No decoder, transport, configuration, identity or credential behavior change.

## 1.2.1

- Display-only native integration name GASZU – JK-BMS RS485 Bridge. The
  MQTT-publishing app retains its existing name and all identifiers. Minor
  config-entry migration renames an exact previous generated title only;
  custom titles, options and entry/device/entity IDs are retained.
- Dashboard heading clarifies the RS485 receiver. No decoder or config changes.

## 1.1.0

- Native configuration companion for installed HAOS app,
  Supervisor option validation and readback, explicit app restart, redacted
  diagnostics and separate configuration device. Existing MQTT identities remain.
- Source of deployed Royal dashboard v2, sanitized reusable example and shared
  Royal v1.1 visual standard. No active BMS control.

## 1.0.0

### Documentation revision 4

- Embed the exact approved PNG wiring preview on the landing page and retain
  the unchanged SVG source. No changes to the design, product or release.

### Documentation revision 3

- Show the GASZU logo and passive hardware wiring diagram inline on the
  GitHub landing page, with a concise list of the implemented features.
  Product, existing v1.0.0 tag and release unchanged.

### Documentation revision 2

- Verify release documentation links, version markers and unchanged GASZU
  branding/licensing as part of the release gate. No runtime changes.

### Documentation revision 1

- Added hardware installation guide: verified wiring reference, isolated passive
  Waveshare receiver, sanitized ESPHome settings, raw TCP limits and diagram.
- Product version unchanged; documentation revision only.

- Adopt plain semantic version numbers from 1.0.0; preserve previous development
  version labels and unchanged per-file provenance.
- Earlier live HAOS test with four JK-BMS devices succeeded; broader hardware
  qualification is pending. Passive reception only, 308-byte addressed frames,
  same MQTT identities and configuration. 300/310-byte variants are not decoded.
- No change to logic, app slug, options or branding.

## 0.1.6-gaszu.1 — documentation presentation

- Short store intro, HA documentation and update summary.
- Complete technical reference, installation guide and version history preserved
  as dedicated GitHub documentation.
- No change to slug, configuration options, MQTT identity, branding or runtime
  behavior (except version metadata).

## 0.1.5-gaszu.1 — development branding

- GASZU – JK-BMS MQTT Bridge app/repository display name, original 128×128
  universal GASZU victory-laurel icon and 250×100 logo; public repository
  Store-installation documentation.
- Preserve slug, options, MQTT topics, unique IDs and receive-only runtime.

## 0.1.4-gaszu.1 — development communication diagnostics

- Independent HA birth/will, MQTT LWT, gateway state and per-BMS
  diagnostic identities, reason, last valid DATA timestamp and age. Clear
  diagnostic availability on restart; unknown HA status is not offline.
- Preserve all telemetry topics and IDs. Never publish fake zero/stale
  fallback as fresh; invalid frames without proven identity stay unattributed.
- Rate-limit repeated connection error logs and bound TCP retry backoff.
- Loopback tests HA birth/will, invalid frame, four addressed BMS, isolated
  freshness, TCP and broker reconnect and zero transmitted gateway bytes.
- Clarify local app mount variants. No live update automatic.

## 0.1.3-gaszu.1 — development documentation

- Full technical PL/EN architecture, module boundaries, precise protocol,
  hardware scope, MQTT mappings, configuration, migration/rollback and
  verified-source HAOS installation plan.
- Add-on documentation and source comments explain passive limits,
  identity, checksum/field semantics, freshness and lifecycle decisions.
- Development standards enforce docs/code/manifest synchronization;
  regression verifies that all current decoded fields are documented.
- No runtime functionality change except displayed version; no HA deployment.

## 0.1.2-gaszu.1 — development HAOS candidate

- Fully qualified base image accepted by the Supervisor build schema.
- Explicit experimental/manual-start candidate; no ports, host network,
  elevated privileges, mounts or BMS command option.
- Authentic pinned Home Assistant Supervisor schema/default-option tests
  and built container startup/shutdown smoke check, no actual HAOS access.
- Bound MQTT shutdown even if pending acknowledgements stall.

## 0.1.1-gaszu.1 — development integrity

- Exclude private local options, logs, .env and key material from Docker
  context and Git.
- Verify automatically enumerated package and Git tracked files, including
  rejecting accidentally tracked private files. Preserve prior per-file
  version for unchanged files.
- Negative tests cover extra root files, local files and tracked overrides.

## 0.1.0-gaszu.1 — development (2026-12-27)

- Standalone passive TCP reader with strict 308-byte addressed reply gate,
  bounded framing and per-connection context.
- Basic telemetry from the reference community DATA layout and separate
  MQTT Discovery identities. Optional explicit legacy topic migration.
- MQTT availability, automatic reconnect, fresh DATA requirement.
- Minimal HA add-on candidate and standalone Node/Docker configuration;
  no Node-RED runtime or Premium code.
- Synthetic protocol regressions and real loopback CLI/MQTT test.
